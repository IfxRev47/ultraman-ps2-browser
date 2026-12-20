import * as T from 'three'

export async function loadAsset(url){
  const r=await fetch(url); if(!r.ok) throw new Error('数据加载失败 '+url+' HTTP '+r.status)
  return r.json()
}
const texCache=new Map()
export function getTexture(url,renderer){
  if(!url)return null
  const key=url
  if(!texCache.has(key)){
    texCache.set(key,new Promise((resolve,reject)=>{
      const loader=new T.TextureLoader()
      loader.load(url,t=>{t.colorSpace=T.SRGBColorSpace;t.flipY=true;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());t.needsUpdate=true;resolve(t)},undefined,e=>{reject(new Error('贴图加载失败 '+url))})
    }))
  }
  return texCache.get(key)
}
function alignShow(n){return n}
export function buildModel(data,renderer,opts={}){
  const isActor=data.kind==='actor', nb=data.bones.length
  const root=new T.Group(); root.name=data.key
  const restPos=[],restQuat=[],restScale=[],restLocal=[]
  for(let i=0;i<nb;i++){
    const b=data.bones[i];restPos.push(new T.Vector3(...b.pos));restQuat.push(new T.Quaternion(...b.rot));restScale.push(new T.Vector3(...b.scale));restLocal.push(new T.Matrix4())
  }
  const restWorld=[],invBind=[]
  for(let i=0;i<nb;i++){
    restLocal[i].compose(restPos[i],restQuat[i],restScale[i]);const w=new T.Matrix4()
    if(data.bones[i].parent>=0)w.multiplyMatrices(restWorld[data.bones[i].parent],restLocal[i]);else w.copy(restLocal[i])
    restWorld.push(w);invBind.push(w.clone().invert())
  }
  const world=restWorld.map(m=>m.clone()), local=restLocal.map(m=>m.clone()), skin=restWorld.map((m,i)=>new T.Matrix4().multiplyMatrices(m,invBind[i]))
  const meshes=[],materials=[],entries=[]
  for(const g of data.materials){
    const n=g.pos.length/3;if(!n||!g.tri.length)continue
    const geom=new T.BufferGeometry()
    const pos=new Float32Array(n*3), uv=new Float32Array(n*2)
    pos.set(g.pos);const posAttr=new T.BufferAttribute(pos,3);geom.setAttribute('position',posAttr)
    uv.set(g.uv);const uvAttr=new T.BufferAttribute(uv,2);geom.setAttribute('uv',uvAttr)
    if(g.col&&g.col.length===n){const c=new Uint8Array(n*4);for(let i=0;i<n;i++){c[i*4]=g.col[i][0];c[i*4+1]=g.col[i][1];c[i*4+2]=g.col[i][2];c[i*4+3]=g.col[i][3]}geom.setAttribute('color',new T.BufferAttribute(c,4,true))}
    geom.setIndex(g.tri);geom.computeBoundingSphere();geom.computeBoundingBox()
    const mat=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide,transparent:!g.texture,alphaTest:0,depthWrite:true})
    const mesh=new T.Mesh(geom,mat);mesh.frustumCulled=false;mesh.userData.materialId=g.materialId;root.add(mesh)
    const entry={...g,mesh,geom,mat,posAttr,uvAttr,bindPos:new Float32Array(pos),triangles:g.tri.length/3,texObj:null,origTex:g.texture}
    meshes.push(mesh);entries.push(entry);materials.push(entry)
  }
  // Skeleton overlay
  const rigRoot=data.animations?.[0]?.tracks.find(t=>t.channel===0)?.id??0
  const active=new Set()
  for(const e of entries)for(const ids of e.ib)for(let id of ids)while(id>=0&&!active.has(id)){active.add(id);id=data.bones[id].parent}
  const links=[];for(let i=0;i<nb;i++){const p=data.bones[i].parent;if(p>=0&&active.has(i))links.push(i,p)}
  const lineGeom=new T.BufferGeometry();lineGeom.setAttribute('position',new T.BufferAttribute(new Float32Array(links.length*3),3))
  const lines=new T.LineSegments(lineGeom,new T.LineBasicMaterial({color:0x55ffe6,depthTest:false,transparent:true,opacity:.9}));lines.frustumCulled=false;lines.visible=false;lines.renderOrder=20;root.add(lines)
  // world grid helper not in root; app manages
  const trackCache=new Map()
  function tracksOf(clipIndex){
    if(clipIndex<0||!data.animations[clipIndex])return null
    if(trackCache.has(clipIndex))return trackCache.get(clipIndex)
    const map=new Map()
    for(const t of data.animations[clipIndex].tracks)map.set(t.id,t)
    trackCache.set(clipIndex,map);return map
  }
  function sampleVec(keys,time,out){
    if(!keys||!keys.length)return null
    if(keys.length===1||time<=keys[0][0]){out.set(keys[0][1],keys[0][2],keys[0][3]);return out}
    const last=keys[keys.length-1];if(time>=last[0]){out.set(last[1],last[2],last[3]);return out}
    let lo=0,hi=keys.length-1
    while(hi-lo>1){const m=(lo+hi)>>1;if(keys[m][0]<=time)lo=m;else hi=m}
    const a=keys[lo],b=keys[hi],f=(time-a[0])/((b[0]-a[0])||1);out.set(a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f,a[3]+(b[3]-a[3])*f);return out
  }
  const qa=new T.Quaternion(),qb=new T.Quaternion()
  function sampleQuat(keys,time,out){
    if(!keys||!keys.length)return null
    if(keys.length===1||time<=keys[0][0]){out.set(keys[0][1],keys[0][2],keys[0][3],keys[0][4]);return out}
    const last=keys[keys.length-1];if(time>=last[0]){out.set(last[1],last[2],last[3],last[4]);return out}
    let lo=0,hi=keys.length-1
    while(hi-lo>1){const m=(lo+hi)>>1;if(keys[m][0]<=time)lo=m;else hi=m}
    const a=keys[lo],b=keys[hi],f=(time-a[0])/((b[0]-a[0])||1);qa.set(a[1],a[2],a[3],a[4]);qb.set(b[1],b[2],b[3],b[4]);out.copy(qa).slerp(qb,f);return out
  }
  const tmpV=new T.Vector3(),tmpQ=new T.Quaternion(),tmpS=new T.Vector3(),tmpM=new T.Matrix4()
  const useSkin=[]
  for(const e of entries){const n=e.posAttr.count,ib=new Uint8Array(n*4),wt=new Float32Array(n*4);for(let i=0;i<n;i++){for(let k=0;k<4;k++){ib[i*4+k]=e.ib[i][k];wt[i*4+k]=e.wt[i][k]}}e.ibArr=ib;e.wtArr=wt}
  function pose(time=0,lock=false,clipIndex=-1){
    const tr=clipIndex>=0?tracksOf(clipIndex):null
    const armed=data.key==='LEO'&&tr?.has(60)&&tr?.has(61)
    if(data.key==='LEO')for(const e of entries)if(e.materialId===8)e.mesh.visible=!!armed
    for(let i=0;i<nb;i++){
      let p=restPos[i],q=restQuat[i],s=restScale[i]
      const t=tr&&tr.get(i)
      if(t){
        const a=sampleVec(t.pos,time,tmpV);if(a){p=a;p.x=lock&&i===rigRoot?restPos[i].x:p.x;p.z=lock&&i===rigRoot?restPos[i].z:p.z}
        const bq=sampleQuat(t.rot,time,tmpQ);if(bq)q=bq
        const cs=sampleVec(t.scl,time,tmpS);if(cs)s=cs
      }
      local[i].compose(p,q,s)
      if(data.bones[i].parent>=0)world[i].multiplyMatrices(world[data.bones[i].parent],local[i]);else world[i].copy(local[i])
      skin[i].multiplyMatrices(world[i],invBind[i])
    }
    // overlay bones
    const lp=lineGeom.attributes.position
    for(let k=0;k<links.length;k+=2){const a=links[k],b=links[k+1];tmpV.setFromMatrixPosition(world[a]);lp.setXYZ(k,tmpV.x,tmpV.y,tmpV.z);tmpV.setFromMatrixPosition(world[b]);lp.setXYZ(k+1,tmpV.x,tmpV.y,tmpV.z)}
    lp.needsUpdate=true
    // skin vertices
    for(const e of entries){
      const n=e.posAttr.count,bp=e.bindPos,out=e.posAttr.array,ib=e.ibArr,wt=e.wtArr
      for(let i=0;i<n;i++){
        let x=0,y=0,z=0;const bx=bp[i*3],by=bp[i*3+1],bz=bp[i*3+2]
        for(let k=0;k<4;k++){
          const w=wt[i*4+k];if(w===0)continue;const bi=ib[i*4+k];if(bi>=nb)continue;const m=skin[bi].elements
          x+=w*(m[0]*bx+m[4]*by+m[8]*bz+m[12]);y+=w*(m[1]*bx+m[5]*by+m[9]*bz+m[13]);z+=w*(m[2]*bx+m[6]*by+m[10]*bz+m[14])
        }
        out[i*3]=x;out[i*3+1]=y;out[i*3+2]=z
      }
      e.posAttr.needsUpdate=true
    }
    root.updateMatrixWorld(true)
  }
  pose(0,false,-1)
  return {data,root,meshes,entries,materials,bones:data.bones,links,lines,pose,world,restWorld,invBind,nb,isActor}
}
export function disposeModel(model){
  for(const e of model.entries){e.geom.dispose();e.mat.dispose()}
  if(model.lines){model.lines.geometry.dispose();model.lines.material.dispose()}
}
export function exportOBJ(model){
  let out='# Ultra Fighting Evolution 0 posed export\n',off=1
  for(const e of model.entries){
    if(!e.mesh.visible)continue
    out+='o '+model.data.key+'_mat'+e.materialId+'\n'
    const p=e.posAttr.array,uv=e.uvAttr.array,n=e.posAttr.count
    for(let i=0;i<n;i++)out+='v '+p[i*3].toFixed(5)+' '+p[i*3+1].toFixed(5)+' '+p[i*3+2].toFixed(5)+'\n'
    for(let i=0;i<n;i++)out+='vt '+uv[i*2].toFixed(6)+' '+uv[i*2+1].toFixed(6)+'\n'
    const ix=e.geom.index.array
    for(let i=0;i<ix.length;i+=3){const a=ix[i]+off,b=ix[i+1]+off,c=ix[i+2]+off;out+='f '+a+'./'+a+' '+b+'./'+b+' '+c+'./'+c+'\n'}
    off+=n
  }
  return out
}






