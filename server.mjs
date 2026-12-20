import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('./docs/',import.meta.url))
http.createServer((req,res)=>{
 let name
 try{name=decodeURIComponent(new URL(req.url,'http://localhost').pathname)}catch{res.writeHead(400);res.end();return}
 const mounts={
  '/nexus/data/':process.env.NEXUS||'../library/nexus',
  '/fe3/data/':(process.env.FE3||'../web')+'/data',
  '/fe3/audio/':(process.env.FE3||'../web')+'/audio',
  '/fe0/data/':(process.env.FE0||'../../psp')+'/web/data',
  '/fe0/extracted/':(process.env.FE0||'../../psp')+'/extracted'
 }
 const key=Object.keys(mounts).find(k=>name.startsWith(k))
 const base=key?path.resolve(root,'..',mounts[key]):path.resolve(root)
 if(key)name=name.slice(key.length-1)
 if(name.endsWith('/'))name+='index.html'
 const file=path.resolve(base,'.'+(name==='/'?'/index.html':name))
 if(name.includes(":")||!file.startsWith(base+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile()){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',({'.bmp':'image/bmp','.js':'text/javascript','.html':'text/html; charset=utf-8','.json':'application/json','.css':'text/css','.png':'image/png','.wav':'audio/wav','.csv':'text/csv; charset=utf-8','.jpg':'image/jpeg'})[path.extname(file)]||'application/octet-stream')
 const n=fs.statSync(file).size,range=req.headers.range
 let start=0,end=n-1
 res.setHeader('Accept-Ranges','bytes')
 res.setHeader('Cache-Control','no-cache')
 if(range){
  const m=/^bytes=(\d*)-(\d*)$/.exec(range)
  if(!m||(!m[1]&&!m[2])){res.writeHead(416);res.end();return}
  start=m[1]?Number(m[1]):Math.max(0,n-Number(m[2]))
  if(m[1]&&m[2])end=Math.min(end,Number(m[2]))
  if(start>end){res.writeHead(416,{'Content-Range':'bytes */'+n});res.end();return}
  res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+n)
 }
 res.writeHead(range?206:200,{'Content-Length':end-start+1})
 if(req.method==='HEAD'||!n)return res.end()
 const stream=fs.createReadStream(file,{start,end});stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res)
}).listen(8330,'127.0.0.1',()=>console.log('http://127.0.0.1:8330'))
