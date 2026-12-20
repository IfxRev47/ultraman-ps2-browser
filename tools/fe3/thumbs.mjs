import {chromium} from 'playwright'
import fs from 'node:fs'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:1150,height:850}})
 page.on('pageerror',e=>console.error(e.message))
 await page.goto('http://127.0.0.1:8330/fe3/')
 await page.waitForFunction(()=>window.preview?.model)
 let db=JSON.parse(fs.readFileSync('web/data/index.json'))
 for(let tab of ['actors','stages','other']){
 for(let a of db[tab]){
 let url=await page.evaluate(async ({a,tab})=>{
 const p=window.preview;p.tab.value=tab;await p.load(a);p.playing.value=false
 p.fit();p.controls.update();p.renderer.render(p.scene,p.camera)
 const c=document.createElement('canvas');c.width=164;c.height=188
 const ctx=c.getContext('2d');ctx.fillStyle='#213448';ctx.fillRect(0,0,164,188);ctx.drawImage(p.renderer.domElement,0,0,164,188)
 return c.toDataURL()
 },{a,tab})
 a.thumb='data/'+a.id+'_thumb.png';fs.writeFileSync('web/'+a.thumb,Buffer.from(url.split(',')[1],'base64'))
 }}
 fs.writeFileSync('web/data/index.json',JSON.stringify(db))
}finally{await browser.close()}
