import fs from 'node:fs'
import {decode,build,motion,match} from '../../docs/fe3/engine.js'
const read=k=>new Uint8Array(fs.readFileSync('web/data/'+k)).buffer
const db=JSON.parse(fs.readFileSync('web/data/index.json'))
let total=0,ok=0
for(let [key,rows] of Object.entries(db.clips)){
 const a=db.actors.find(a=>a.key===key)
 const data=decode(read(a.id+'.mdl')),buf=read(key+'.anm'),map=match(data.bones,motion(buf,rows[0]))
 let n=0,bad=0
 for(let r of rows){
 try{
 const t=motion(buf,r)
 const hits=t.filter(x=>map.has(x.id)).length
 let good=hits>=map.size*.72&&t.some(x=>x.id===0)&&t.every(x=>[...x.pos,...x.scale].every(k=>k.every(v=>Number.isFinite(v)&&Math.abs(v)<100000)))
 if(good){n++;ok++}
 r[4]=good?1:0
 }catch{bad++;r[4]=0}
 total++
 }
 console.log(key,map.size,rows[0][3],n,rows.length,bad)
}
console.log(total,ok)
fs.writeFileSync('web/data/index.json',JSON.stringify(db))
