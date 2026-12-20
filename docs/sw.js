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
   const r=await fetch(new URL(path,file.base),{headers:{Range:'bytes='+(offset+a)+'-'+(offset+b)},credentials:'omit',redirect:'error'})
   if(r.status!==206||!r.headers.get('content-range')?.startsWith('bytes '+(offset+a)+'-'+(offset+b)+'/'))throw Error('range')
   return new Response(r.body,init)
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

