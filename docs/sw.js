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

