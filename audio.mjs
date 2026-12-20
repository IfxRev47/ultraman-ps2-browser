import fs from 'node:fs'
const C=[[0,0],[60,0],[115,-52],[98,-55],[122,-60]]
for(const {url,rate,ch,block,pcm} of JSON.parse(fs.readFileSync('audio.json'))){
 const src=url.replace('.wav','.bin'),b=fs.readFileSync(src),step=block||b.length
 const n=Math.floor(b.length/(ch*(pcm?2:16)))*(pcm?1:28),w=Buffer.alloc(44+n*ch*2)
 w.write('RIFF'); w.writeUInt32LE(w.length-8,4); w.write('WAVEfmt ',8); w.writeUInt32LE(16,16); w.writeUInt16LE(1,20); w.writeUInt16LE(ch,22); w.writeUInt32LE(rate,24); w.writeUInt32LE(rate*ch*2,28);w.writeUInt16LE(ch*2,32);w.writeUInt16LE(16,34);w.write('data',36);w.writeUInt32LE(w.length-44,40)
 for(let c=0;c<ch;c++){
  let a=0,d=0,q=44+c*2
  for(let p=c*step;p<b.length;p+=ch*step)for(let j=p;j+ (pcm?2:16)<=Math.min(p+step,b.length)&&q<w.length;j+=pcm?2:16){
   if(pcm){w.writeInt16LE(b.readInt16LE(j),q);q+=ch*2;continue}
   const [x,y]=C[b[j]>>4]||C[0]
   for(let k=0;k<28;k++){
    let v=(b[j+2+(k>>1)]>>(k%2*4))&15
    v=b[j+1]===7?0:Math.max(-32768,Math.min(32767,(((v-((v&8)<<1))<<12)>>(b[j]&15))+((a*x+d*y+32)>>6)))
    w.writeInt16LE(v,q);q+=ch*2;d=a;a=v
   }
  }
 }
 fs.writeFileSync(url,w);fs.unlinkSync(src)
}
