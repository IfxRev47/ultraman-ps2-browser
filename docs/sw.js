const SEGMENT_SIZE=2*1024*1024,SEGMENT_MIN_FILE=4*1024*1024,CACHE_LIMIT=64*1024*1024
const segmentCache=new Map()
let cachedBytes=0
const REMOTE_LIMIT=4
let remoteActive=0
const remoteWaiting=[]
const latestEpoch=new Map(),activeJobs=new Set()
const isStale=(owner,epoch)=>owner&&Number.isInteger(epoch)&&(latestEpoch.get(owner)??-1)>epoch
function supersede(owner,epoch){
 if(!owner||!Number.isInteger(epoch)||epoch<(latestEpoch.get(owner)??-1))return
 latestEpoch.set(owner,epoch)
 for(let index=remoteWaiting.length-1;index>=0;index--){
  const waiter=remoteWaiting[index]
  if(waiter.owner===owner&&waiter.epoch<epoch){
   remoteWaiting.splice(index,1);if(waiter.signal)waiter.signal.removeEventListener('abort',waiter.abort);waiter.reject(Error('superseded'))
  }
 }
 for(const job of Array.from(activeJobs))if(job.owner===owner&&job.epoch<epoch){job.controller.abort();activeJobs.delete(job)}
}
async function remoteFetch(url,init,signal,owner,epoch){
 if(signal?.aborted||isStale(owner,epoch))throw Error('aborted')
 if(remoteActive>=REMOTE_LIMIT){
  await new Promise((resolve,reject)=>{
   const waiter={resolve,reject,signal,owner,epoch}
   if(signal){
    waiter.abort=()=>{const index=remoteWaiting.indexOf(waiter);if(index>=0)remoteWaiting.splice(index,1);reject(Error('aborted'))}
    signal.addEventListener('abort',waiter.abort,{once:true})
   }
   remoteWaiting.push(waiter)
  })
 }else remoteActive++
 try{
  if(signal?.aborted||isStale(owner,epoch))throw Error('aborted')
  const bytes=/bytes=(\d+)-(\d+)/.exec(init?.headers?.Range||'')
  const limit=bytes?Math.max(8000,Math.ceil((Number(bytes[2])-Number(bytes[1])+1)/524288)*1000+2000):15000
  let failure
  for(let attempt=0;attempt<3;attempt++){
   if(signal?.aborted||isStale(owner,epoch)){failure=Error('aborted');break}
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),limit)
   const cancel=()=>controller.abort()
   const job={controller,owner,epoch};activeJobs.add(job)
   signal?.addEventListener('abort',cancel,{once:true})
   try{
    const response=await fetch(url,{...init,signal:controller.signal})
    const body=await response.arrayBuffer()
    clearTimeout(timer);signal?.removeEventListener('abort',cancel);activeJobs.delete(job)
    if(response.status===429||response.status>=500){failure=Error('remote '+response.status);continue}
    return {status:response.status,headers:response.headers,body}
   }catch(error){clearTimeout(timer);signal?.removeEventListener('abort',cancel);activeJobs.delete(job);failure=error;if(signal?.aborted||isStale(owner,epoch))break}
  }
  throw failure
 }finally{
  let handed=false
  while(remoteWaiting.length){
   const next=remoteWaiting.shift()
   if(next.signal)next.signal.removeEventListener('abort',next.abort)
   if(next.signal?.aborted||isStale(next.owner,next.epoch)){next.reject(Error('aborted'));continue}
   next.resolve();handed=true;break
  }
  if(!handed)remoteActive--
 }
}
function cacheBuffer(id,data){
 if(segmentCache.has(id))segmentCache.delete(id)
 segmentCache.set(id,data);cachedBytes+=data.byteLength
 while(cachedBytes>CACHE_LIMIT&&segmentCache.size>1){
  const oldest=segmentCache.keys().next().value
  cachedBytes-=segmentCache.get(oldest).byteLength;segmentCache.delete(oldest)
 }
}
function getSegment(path,start,end,base,signal,owner,epoch){
 const id=path+'@'+start+'-'+end
 const hit=segmentCache.get(id)
 if(hit){segmentCache.delete(id);segmentCache.set(id,hit);return Promise.resolve(hit)}
 return (async()=>{
  const response=await remoteFetch(new URL(path,base),{headers:{Range:'bytes='+start+'-'+end},credentials:'omit',redirect:'error'},signal,owner,epoch)
  if(response.status!==206||!response.headers.get('content-range')?.startsWith('bytes '+start+'-'+end+'/'))throw Error('range')
  cacheBuffer(id,response.body)
  return response.body
 })()
}
self.oninstall=()=>self.skipWaiting()
self.onactivate=e=>e.waitUntil(self.clients.claim())
self.onfetch=e=>{
 const url=new URL(e.request.url),scope=self.registration.scope
 if(!url.href.startsWith(scope))return
 const key=decodeURIComponent(url.href.slice(scope.length).split('?')[0])
 if(!/^(nexus|fe0|fe3)\/(data|audio|extracted)\//.test(key))return
 e.respondWith((async()=>{
 const c=await self.clients.get(e.clientId)
 if(!c||c.frameType!=='nested'||!c.url.startsWith(scope))return new Response(null,{status:404})
 const pipe=new MessageChannel()
 const file=await new Promise(resolve=>{pipe.port1.onmessage=m=>resolve(m.data);c.postMessage(key,[pipe.port2]);setTimeout(()=>resolve(null),5000)})
 if(file?.base&&file.packed){
  if(!Array.isArray(file.part))return new Response(null,{status:404})
  const [path,offset,length]=file.part
  if(!/^(nexus|fe3|fe0)\/[0-9a-f]{24}\.pack$/.test(path)||!path.startsWith(key.split('/')[0]+'/')||!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(length)||length<1)return new Response(null,{status:400})
  const type=({json:'application/json',csv:'text/csv;charset=utf-8',wav:'audio/wav',png:'image/png',bmp:'image/bmp',jpg:'image/jpeg'})[key.split('.').pop().toLowerCase()]||'application/octet-stream'
  const range=/^bytes=(\d*)-(\d*)$/.exec(e.request.headers.get('range')||'')
  const a=!range?0:range[1]?Number(range[1]):Math.max(0,length-Number(range[2]))
  const b=range?.[1]&&range[2]?Math.min(length-1,Number(range[2])):length-1
  if(a>b)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+length}})
  const headers={'Content-Type':type,'Content-Length':String(b-a+1),'Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"}
  if(range)headers['Content-Range']='bytes '+a+'-'+b+'/'+length
  const init={status:range?206:200,headers}
  if(e.request.method==='HEAD')return new Response(null,init)
  try{
   supersede(file.owner,file.epoch)
   const start=offset+a,end=offset+b
   if(file.chunks&&length>=SEGMENT_MIN_FILE&&end-start+1>SEGMENT_SIZE){
    const jobs=[]
    for(let position=start;position<=end;position+=SEGMENT_SIZE)jobs.push(getSegment(path,position,Math.min(end,position+SEGMENT_SIZE-1),file.base,e.request.signal,file.owner,file.epoch))
    const parts=await Promise.all(jobs)
    return new Response(new Blob(parts),init)
   }
   const part=await getSegment(path,start,end,file.base,e.request.signal,file.owner,file.epoch)
   return new Response(part,init)
  }catch{return new Response(null,{status:502})}
 }
 if(file?.base){
  const dest=new URL(key.split('/').map(encodeURIComponent).join('/'),file.base)
  if(!dest.href.startsWith(file.base)||!/^\w+\/(data|audio|extracted)\/.+\.(json|png|bmp|jpg|csv|mdl|anm|wav)$/i.test(key))return new Response(null,{status:403})
  const headers=new Headers()
  if(e.request.headers.has('range'))headers.set('Range',e.request.headers.get('range'))
  try{
   const r=await fetch(dest,{headers,method:e.request.method,credentials:'omit',redirect:'error'})
   const h=new Headers(r.headers);h.set('X-Content-Type-Options','nosniff')
   h.set('Content-Security-Policy',"default-src 'none'; sandbox")
   return new Response(r.body,{status:r.status,headers:h})
  }catch{return new Response(null,{status:502})}
 }
 if(!file)return new Response(null,{status:404})
 const range=/^bytes=(\d+)-(\d*)$/.exec(e.request.headers.get('range')||'')
 const headers={'Content-Type':file.type||'application/octet-stream','Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff'}
 if(!range)return new Response(file,{headers})
 const a=+range[1],b=Math.min(file.size-1,range[2]?+range[2]:file.size-1)
 if(a>b)return new Response(null,{status:416})
 headers['Content-Range']='bytes '+a+'-'+b+'/'+file.size
 return new Response(file.slice(a,b+1),{status:206,headers})
 })())
}
