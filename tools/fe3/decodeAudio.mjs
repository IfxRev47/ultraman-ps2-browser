import fs from 'node:fs'
import path from 'node:path'
const f1=fs.openSync('f1.bin','r'),f3=fs.openSync('work/f3.bin','r'),events=JSON.parse(fs.readFileSync('work/audio4.json','utf8'))
const a=[0,60,115,98,122],b=[0,0,-52,-55,-60]
for(const e of events){
 if(!e.path)continue
 const channels=e.stream?2:1,bytes=e.stream?Math.ceil(e.bytes/4096)*8192:e.bytes
 const src=Buffer.alloc(bytes);if(fs.readSync(e.stream?f3:f1,src,0,bytes,e.offset)!==bytes)throw Error(e.name)
 const frames=e.bytes/16,n=frames*28,pcm=Buffer.alloc(44+n*channels*2),samples=new Int16Array(pcm.buffer,pcm.byteOffset+44,n*channels)
 let peak=0,bad=0
 for(let ch=0;ch<channels;ch++){
  let prev=0,old=0,out=ch
  for(let frame=0;frame<frames;frame++){
   const j=e.stream?((frame>>8)*2+ch)*4096+(frame&255)*16:frame*16
   const f=src[j]>>4,shift=src[j]&15
   if(f>4||shift>12){bad++;out+=28*channels;continue}
   if(src[j+1]===7){out+=28*channels;continue}
   for(let k=0;k<28;k++){
    const v=src[j+2+(k>>1)]>>((k&1)*4)&15
    const decoded=((v>=8?v-16:v)<<12>>shift)+((prev*a[f]+old*b[f]+32)>>6)
    old=prev;prev=Math.min(32767,Math.max(-32768,decoded));peak=Math.max(peak,Math.abs(prev))
    samples[out]=prev;out+=channels
   }
  }
 }
 pcm.write('RIFF',0);pcm.writeUInt32LE(pcm.length-8,4);pcm.write('WAVEfmt ',8);pcm.writeUInt32LE(16,16);pcm.writeUInt16LE(1,20);pcm.writeUInt16LE(channels,22);pcm.writeUInt32LE(e.rate,24);pcm.writeUInt32LE(e.rate*channels*2,28);pcm.writeUInt16LE(channels*2,32);pcm.writeUInt16LE(16,34);pcm.write('data',36);pcm.writeUInt32LE(pcm.length-44,40)
 const file=path.join('web/audio',e.path);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,pcm)
 Object.assign(e,{duration:Math.round(n/e.rate*1000)/1000,channels,peak,bad})
 if(!peak||bad)console.log(e.name,'peak',peak,'bad',bad,frames)
}
fs.writeFileSync('web/audio/index.json',JSON.stringify(events));console.log(events.length,'done')
