import * as T from 'three'
const V=T.Vector3, M=T.Matrix4, Q=T.Quaternion
function reader(buf){
 const d=new DataView(buf)
 return {u:i=>d.getUint32(i,true),h:i=>d.getUint16(i,true),s:i=>d.getInt16(i,true),f:i=>d.getFloat32(i,true),vec:i=>new V(...new Float32Array(buf,i,3))}
}
export function decode(buf){
 const {u,h,s,f,vec}=reader(buf), bones=[],parts=[]
 for(let i=0;i<u(32);i++){
  let p=u(16)+i*112
  bones.push({parent:s(p),type:h(p+8),pos:vec(p+64),rot:vec(p+32),scale:vec(p+48),matrix:new M()})
 }
 const refs=[]
 let skipped=0
 for(let j=0,p=u(24);j<u(40)&&p<u(28);j++,p+=u(p)){
  const q=p+u(p+8),end=p+u(p),nb=h(p+20),ids=Array.from({length:nb},(_,i)=>h(p+22+2*i))
  if(!u(p))break
  if(s(p+16)>=0){let ref=refs[u(p+16)];if(ref)parts.push({...ref,ids});continue}
  const a=new Int32Array(buf,q,44),off=k=>q+16*a[k],base=off(4),pts=[],calc=[],strips=[]
  function rgba(k){
   if(k>=a[31]&&k<a[30])k=u(off(6)+16*(k+1)+4)
   if(k>=a[31])return [.12,.12,.12,.5]
   const t=off(6)+16*k
   return [...new T.Color().setRGB(u(t)/255,u(t+4)/255,u(t+8)/255,T.SRGBColorSpace).toArray(),Math.min(1,u(t+12)/127)]
  }
  const part={ids,pts,calc,strips};refs.push(part)
  let bi=off(2)
  for(let [group,col] of [[0,8],[1,12],[0,12]]){
   for(let i=0;i<nb;i++){
    const t=bi+16*(group*(nb+1)+i)
    for(let l=0;l<u(t+col);l++)pts.push([i,vec(base+16*pts.length)])
   }
  }
  if(pts.length!==a[20]+a[21]+a[22]){skipped++;continue}
  let r=base+16*pts.length
  for(let i=0;i<a[24];i++,r+=16)calc.push([[u(r),.375],[u(r+4),.375],[u(r+8),.125],[u(r+12),.125]])
  for(let i=0;i<a[25]+a[26];i++,r+=16)calc.push([[u(r),.125],[u(r+4),.125],[u(r+8),.75]])
  for(let i=0;i<a[27];i++,r+=16)calc.push([[u(r),.5],[u(r+4),.5]])
  for(let i=0;i<a[28]&&r<off(5);i++){
   let n=u(r)-1;if(n<1||n>100)break
   const beta=(5/8-(3/8+Math.cos(2*Math.PI/n)/4)**2)/n,list=[[u(r+4),1-beta*n]]
   for(let k=0;k<n;k++)list.push([u(r+8+k*4),beta])
   calc.push(list);r+=16*Math.ceil((n+2)/4)
  }
  if(a[8]<a[9]){
   r=off(8)
   for(let i=0;i<a[35]&&r+8<=off(9);i++){
    const n=u(r);r+=8
    if(n<3||r+8*n>off(9))break
    const list=[]
    for(let j=0;j<n;j++,r+=8)list.push([u(r),0,0,rgba(u(r+4))])
    strips.push({tex:-1,list})
   }
  }
  if(a[9]<a[10]){
   r=off(9)
   for(let mat=0;r+64<=off(10);mat++){
    const tex=u(r+12);r+=64
    while(r+16<=off(10)){
     let n=u(r+8)
     if(n<3||n>1000||r+16*(1+n)>off(10))break
     const palette=h(r+14);r+=16;let list=[]
     for(let i=0;i<n;i++,r+=16)list.push([u(r+8),f(r),f(r+4)])
     strips.push({tex:tex+256*palette,list})
    }
   }
  }
  if(a[11]<a[12]){
   // The packet has an eight-byte entry per strip, then the material descriptor.
   r=off(11)+8*a[38];const tex=h(r+2);r+=40
   for(let packet=0;packet<a[38]&&r+8<=off(12);packet++){
    let n=h(r);if(n<3||n>1000||r+8+16*n>off(12))break
    r+=8;let list=[]
    for(let i=0;i<n;i++,r+=16)list.push([h(r),f(r+8),f(r+12)])
    strips.push({tex,list})
   }
  }
  
  if(!strips.length&&a[10]<a[11]&&bones[ids[0]]?.type!==2){
   r=off(10)
   for(let i=0;i<a[37]&&r+2<=off(11);i++){
    const n=h(r)&255;r+=2
    if(n<3||r+4*n>off(11))break
    let list=[]
    for(let j=0;j<n;j++,r+=4)list.push([h(r)&32767,0,0,rgba(h(r+2))])
    strips.push({tex:-1,list})
   }
  }
  if(strips.length)parts.push(part);else skipped++
 }
 return {bones,parts,skipped}
}
export function motion(buf,row){
 const {h,s,f}=reader(buf),p=row[1]+32, tracks=[]
 for(let i=0;i<row[3];i++){
  const r=p+8+i*14
  function channel(k){
   const keys=[]
   for(let j=p+h(r+k)*8;j<p+h(r+k+2)*8;j+=k?16:8){
    if(j+8>buf.byteLength||keys.length>10000)break
    keys.push(k?[f(j+12),f(j),f(j+4),f(j+8)]:[h(j+6),(h(j)-32768)*Math.PI/32768,(h(j+2)-32768)*Math.PI/32768,(h(j+4)-32768)*Math.PI/32768])
   }
   return keys
  }
  tracks.push({id:h(r+12),rot:channel(0),pos:channel(4),scale:channel(8)})
 }
 return tracks
}
export function match(bones,tracks){
 const pairs=[],map=new Map(),used=new Set()
 const ref=new Map(tracks.filter(t=>t.pos.length).map(t=>[t.id,new V(...t.pos[0].slice(1))]))
 // Arm tracks have repeated zero offsets. Resolve them down each shoulder chain
 // before matching independent bones, including the intermediate pivot nodes.
 for(const chain of [[11,15,16,17,18],[12,19,20,21,22]]){
  let parent=-1
  for(const id of chain){
   const target=ref.get(id);if(!target)break
   let best=-1,d=id===11||id===12?1.8:4
   for(let i=1;i<bones.length&&bones[i].type!==2;i++){
    if(used.has(i)||(parent>=0&&bones[i].parent!==parent))continue
    const err=target.distanceTo(bones[i].pos)
    if(err<d){best=i;d=err}
   }
   if(best<0)break
   map.set(id,best);used.add(best);parent=best
  }
 }
 // Select the spine and neck through their actual parent, including fixed pivots.
 for(const chain of [[1,10,13,14],[3,4,5,6],[2,7,8,9]]){
  let parent=0
  for(const id of chain){
   const target=ref.get(id);if(!target)break
   let best=-1,d=3.6
   for(let i=1;i<bones.length&&bones[i].type!==2;i++){
    if(used.has(i)||bones[i].parent!==parent)continue
    const err=target.distanceTo(bones[i].pos)+(bones[i].type===0?.01:0)
    if(err<d){best=i;d=err}
   }
   if(best<0)break
   map.set(id,best);used.add(best);parent=best
  }
 }
 // Silver Bloome has five ten-joint tentacles of identical length.
 if(ref.has(155)&&ref.has(134)&&bones[66]?.parent===65&&ref.get(77)?.y<-80){
  const ids=[...ref.keys()].sort((a,b)=>a-b)
  for(const [head,base] of [[77,3],[88,4],[101,6],[112,8],[123,10]]){
   const row=ids.indexOf(head)
   let joint=base
   for(let i=0;i<=10&&joint>=0;i++){
    map.set(ids[row+i],joint);used.add(joint)
    joint=bones.findIndex(b=>b.parent===joint&&b.type===1)
   }
  }
  for(const id of ids.filter(x=>x>=134)){
   const target=ref.get(id).clone().multiplyScalar(.77)
   let best=-1,d=4
   for(let i=1;i<16;i++){const err=bones[i].pos.distanceTo(target);if(!used.has(i)&&err<d){best=i;d=err}}
   if(best>0){map.set(id,best);used.add(best)}
  }
 }
 for(const t of tracks){
  if(!t.pos.length)continue
  const p=new V(...t.pos[0].slice(1))
  for(let i=0;i<bones.length;i++){
   const b=bones[i];if(b.type===2)break
   if(b.type===0&&i!==0)continue
   pairs.push([t.id===0&&i===0?-1:p.distanceTo(b.pos),t.id,i])
  }
 }
 for(const [d,id,i] of pairs.sort((a,b)=>a[0]-b[0]))if(!map.has(id)&&!used.has(i)&&d<10){map.set(id,i);used.add(i)}
 return map
}
function sample(keys,t,rotation=false){
 if(!keys.length)return null
 let i=0;while(i<keys.length-1&&keys[i+1][0]<=t)i++
 const a=keys[i],b=keys[i+1]||a,w=T.MathUtils.clamp((t-a[0])/(b[0]-a[0]||1),0,1)
 const val=k=>rotation?new Q().setFromEuler(new T.Euler(k[1],k[2],k[3],'ZYX')):new V(k[1],k[2],k[3])
 return rotation?val(a).slerp(val(b),w):val(a).lerp(val(b),w)
}
export function build(data,textures,actor,meta={}){
 const {bones,parts}=data,root=new T.Group(),groups=new Map(),global=[],links=[]
 const gear={LEO:['双截棍',28,29],AGUL:['光剑',26],AGUL2:['光剑',26],DADA:['缩小枪',24,25],MAG:['佩剑',25]}[meta.name]
 for(const part of parts){
  const weapon=gear&&part.ids.length===1&&gear.includes(part.ids[0])?gear[0]:''
  const offset=global.length
  part.start=offset
  for(let i=0;i<part.pts.length+part.calc.length;i++)global.push(new V())
  for(const {tex,list} of part.strips){
   const key=weapon?65536+tex:tex
   if(!groups.has(key))groups.set(key,{ix:[],uv:[],tri:[],colors:[],weapon})
   const g=groups.get(key),start=g.ix.length
   for(let i=0;i<list.length;i++){
    let [idx,x,y,color]=list[i];if(color)g.colors.push(...color)
    g.ix.push(idx<global.length-offset?idx+offset:-1)
    const slot=tex&255,atlas=(actor&&slot===(meta.body??0))||textures[slot]?.image?.height===384
    g.uv.push(x,atlas?y*4/3:y)
    if(i>=2&&g.ix[start+i]>=0&&g.ix[start+i-1]>=0&&g.ix[start+i-2]>=0)g.tri.push(start+i-2,start+i-1+(i%2),start+i-(i%2))
   }
  }
 }
 for(let [id,g] of groups){
  const geom=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(g.ix.length*3),3)
  geom.setAttribute('position',pos);geom.setAttribute('uv',new T.Float32BufferAttribute(g.uv,2));geom.setIndex(g.tri)
  const map=id<0?null:textures[id&255]||null
  const mat=new T.MeshBasicMaterial({map,side:T.DoubleSide,color:map?0xffffff:0xabc3d2,alphaTest:actor?.075:.12})
  if(id===-1&&g.colors.length===4*g.ix.length){
   geom.setAttribute('color',new T.Float32BufferAttribute(g.colors,4));mat.vertexColors=true
   mat.color.set(0xffffff);mat.transparent=true;mat.depthWrite=false;mat.alphaTest=.005
  }
  if(meta.name?.startsWith('SB')&&id===1){mat.transparent=true;mat.depthWrite=false}
  if(meta.texnames?.[id]==='shadow'||meta.texnames?.[id]==='sun'||meta.texnames?.[id]==='kemuri2'){
   mat.transparent=true;mat.depthWrite=false;mat.alphaTest=.01
   if(meta.texnames[id]==='shadow')mat.opacity=.38
  }
  const mesh=new T.Mesh(geom,mat);mesh.frustumCulled=false;root.add(mesh);g.pos=pos;g.mesh=mesh;g.map=map
 }
 for(let i=0;i<bones.length;i++){if(actor&&bones[i].type===2)break;if(bones[i].parent>=0)links.push(i,bones[i].parent)}
 const lines=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({color:0x39ffde,depthTest:false}))
 lines.geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(links.length*3),3))
 lines.renderOrder=5;lines.frustumCulled=false;lines.visible=false;root.add(lines)
 // Weld strip duplicates for the correction pass only. Keep UV seams and designed spikes.
 const constraints=[],delta=new V()
 function repair(){
  for(let pass=0;pass<10;pass++){
   let changed=false
   for(const {a,b,limit,squared} of constraints){
    const x=a[0],y=b[0],d=x.distanceToSquared(y)
    if(d<=squared*1.00001)continue
    changed=true
    delta.subVectors(y,x).multiplyScalar(.5*(1-limit/Math.sqrt(d)))
    for(const v of a)v.add(delta)
    for(const v of b)v.sub(delta)
   }
   if(!changed)break
  }
 }
 function pose(tracks=[],map=new Map(),time=0,lock=false){
  const byBone=new Map(tracks.map(t=>[map.get(t.id),t]))
  for(let i=0;i<bones.length;i++){
   const b=bones[i],track=byBone.get(i)
   let pos=track&&sample(track.pos,time)||b.pos
   // Paired clips can carry another fighter's translations. Retain local rest offsets for incompatible limbs.
   if(i&&track&&b.type===1&&pos.distanceTo(b.pos)>Math.max(2,b.pos.length()*.22))pos=b.pos
   if(lock&&i===0)pos=new V(0,pos.y,0)
   const rot=track&&sample(track.rot,time,true)||new Q().setFromEuler(new T.Euler(...b.rot.toArray(),'ZYX'))
   b.matrix.compose(pos,rot,track&&sample(track.scale,time)||b.scale)
   if(b.parent>=0)b.matrix.premultiply(bones[b.parent].matrix)
  }
  let tmp=new V(),lp=lines.geometry.attributes.position
  links.forEach((i,j)=>{tmp.setFromMatrixPosition(bones[i].matrix);lp.setXYZ(j,tmp.x,tmp.y,tmp.z)});lp.needsUpdate=true
  for(let {start,pts,calc,ids} of parts){
   let j=start
   for(let [i,v] of pts)global[j++].copy(v).applyMatrix4(bones[ids[i]].matrix)
   for(let list of calc){
    const v=global[j++].set(0,0,0)
    for(let [i,w] of list)if(i<pts.length)v.addScaledVector(global[start+i],w)
   }
  }
  if(tracks.length&&constraints.length)repair()
  for(let g of groups.values()){
   g.ix.forEach((i,j)=>{let v=global[i]||global[0];g.pos.setXYZ(j,v.x,v.y,v.z)});g.pos.needsUpdate=true
  }
 }
 pose()
 if(actor){
  const buckets=new Map(),byIndex=[],pairs=new Set(),influences=[]
  for(const {start,pts,calc,ids} of parts){
   for(let i=0;i<pts.length;i++)influences[start+i]=String(ids[pts[i][0]])
   calc.forEach((row,i)=>{
    const weights=new Map()
    for(const [j,w] of row){const id=ids[pts[j]?.[0]];weights.set(id,(weights.get(id)||0)+w)}
    influences[start+pts.length+i]=[...weights].map(([id,w])=>id+'@'+w.toFixed(5)).sort().join('/')
   })
  }
  for(const g of groups.values()){
   for(const i of g.ix){
    if(i<0||byIndex[i])continue
    const v=global[i],key=influences[i]+':'+[v.x,v.y,v.z].map(x=>Math.round(x*1000)).join(',')
    if(!buckets.has(key)){const list=[];list.id=i;buckets.set(key,list)}
    byIndex[i]=buckets.get(key);byIndex[i].push(v)
   }
   for(let k=0;k<g.tri.length;k++){
    const a=byIndex[g.ix[g.tri[k]]],b=byIndex[g.ix[g.tri[k%3===2?k-2:k+1]]]
    if(!a||!b||a===b)continue
    const key=Math.min(a.id,b.id)*global.length+Math.max(a.id,b.id)
    if(pairs.has(key))continue
    pairs.add(key)
    const limit=Math.max(4,a[0].distanceTo(b[0])*1.55+1.5)
    constraints.push({a,b,limit,squared:limit*limit})
   }
  }
 }
 return {root,pose,lines,groups,bones,tri:[...groups.values()].reduce((n,g)=>n+g.tri.length/3,0)}
}
