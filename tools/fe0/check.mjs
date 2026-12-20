import {buildModel} from '../../docs/fe0/engine.js'
import fs from 'node:fs'
const read=f=>JSON.parse(fs.readFileSync('web/'+f))
let checks={},count=0,poses=0
for(const a of read('data/index.json').actors){
 const d=read(a.data),m=buildModel(d)
 m.pose(0,false,0)
 checks[a.key]=m.world.map(w=>w.elements.slice(12,15))
 for(let [i,c] of d.animations.entries()){
 count++
 for(let k of [0,.25,.5,.75,1]){
 m.pose(Math.round((c.frames-1)*k),true,i);poses++
 if(m.world.some(w=>!w.elements.every(Number.isFinite)))throw Error(a.key+' '+i)
 if(a.key==='LEO'&&m.entries.find(e=>e.materialId===8).mesh.visible!==[7,188,189,190].includes(i))throw Error('weapon '+i)
 }
 }
}
console.log(count,poses)
fs.writeFileSync('work/pose-reference.json',JSON.stringify(checks))
