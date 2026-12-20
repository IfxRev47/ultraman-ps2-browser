import * as T from 'three'
import {OrbitControls} from '../vendor/OrbitControls.js'
import {GLTFExporter} from '../vendor/GLTFExporter.js'
const $=s=>document.querySelector(s), canvas=$('canvas'),stage=$('article'),list=$('#list'),motions=$('#motions'),seek=$('#seek'),status=$('#status')
const json=async url=>{let r=await fetch('data/'+url);if(!r.ok)throw Error(url+' '+r.status);return r.json()}
const db=await json('index.json'),scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.05,100000)
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true}),controls=new OrbitControls(camera,canvas)
renderer.setPixelRatio(Math.min(devicePixelRatio,2))
new ResizeObserver(()=>{let w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();draw()}).observe(stage)
const draw=()=>renderer.render(scene,camera)
controls.addEventListener('change',draw)
let origin,follow,root,rig,mixer,action,playing=false,version=0,motionId=0,category,model,available,box,previous=0
function clear(){
 follow=null;playing=false;action=mixer=rig=null;motionId++;$('#clip').hidden=true
 $('audio').pause();$('audio').removeAttribute('src');$('audio').load()
 if(root){scene.remove(root);root.traverse(o=>{o.geometry?.dispose();o.skeleton?.dispose();if(o.material)for(let m of [].concat(o.material)){m.map?.dispose();m.dispose()}});root=null}
}
function fit(){
 if(!root||box.isEmpty())return
 const c=box.getCenter(new T.Vector3()),s=box.getSize(new T.Vector3()),stage=model.name.startsWith('stage/')
 const radius=Math.max(.1,s.length()/2),d=stage?radius*2.8:Math.max(s.y,s.x/camera.aspect)*1.95+s.z*.5
 camera.near=radius/1500;camera.far=radius*200;camera.updateProjectionMatrix()
 controls.target.copy(c);camera.position.copy(c).addScaledVector((stage?new T.Vector3(.6,.7,1):new T.Vector3(.12,.05,1)).normalize(),d)
 controls.update();draw()
}
$('#reset').onclick=()=>{if(root){root.updateMatrixWorld(true);box=new T.Box3();for(const h of root.children)if(h.visible)box.expandByObject(h,true);fit()}}
function assemble(part,maps){
 const extra=part.meshes.some(m=>m.groups.some(([name])=>name.includes('_sky')))||(/^chara\/(ren|hmy)\//.test(model.name)&&root.children.length>0)
 const holder=new T.Group();root.add(holder);holder.userData.extra=extra;holder.visible=!extra
 const bones=part.frames.map((f,i)=>{
  let b=new T.Bone();b.name='b'+root.children.length+'_'+i
  new T.Matrix4().fromArray([...f.slice(0,3),0,...f.slice(3,6),0,...f.slice(6,9),0,...f.slice(9,12),1]).decompose(b.position,b.quaternion,b.scale)
  return b
 })
 part.frames.forEach((f,i)=>(bones[f[12]]||holder).add(bones[i]))
 const joints=part.joints.map(i=>bones[i])
 if(!rig||joints.length>rig.length)rig=joints
 for(const m of part.meshes){
  const geo=new T.BufferGeometry(),attr=(name,a,n)=>geo.setAttribute(name,new T.Float32BufferAttribute(a,n))
  attr('position',m.v,3);if(m.uv.length)attr('uv',m.uv,2)
  const idx=[],materials=[]
  for(const [tex,indices] of m.groups){
   geo.addGroup(idx.length,indices.length,materials.length)
   for(const i of indices)idx.push(i)
   materials.push(new T.MeshBasicMaterial({name:tex,map:tex.includes("atari")?null:maps.get(tex)||null,wireframe:tex.includes("atari"),side:T.DoubleSide,alphaTest:.08}))
  }
  geo.setIndex(idx)
  if(m.inv){
   geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(m.ids,4));attr('skinWeight',m.wt,4)
   const mesh=new T.SkinnedMesh(geo,materials);mesh.frustumCulled=false
   mesh.normalizeSkinWeights();holder.add(mesh)
   mesh.bind(new T.Skeleton(joints.slice(0,m.inv.length),m.inv.map(a=>new T.Matrix4().fromArray(a))),new T.Matrix4())
  }else (bones[m.frame]||holder).add(new T.Mesh(geo,materials))
 }
}
function recenter(){
 if(!follow)return
 root.updateMatrixWorld(true)
 const pos=follow.getWorldPosition(new T.Vector3()),delta=pos.clone().sub(origin)
 camera.position.add(delta);controls.target.add(delta);origin=pos;controls.update()
}
$('#extra').onclick=()=>{
 const active=$('#extra').classList.toggle('on')
 for(const h of root.children)if(h.userData.extra)h.visible=active
 draw()
}
function clock(){
 seek.value=action?.time||0
 $('#time').textContent=action?Number(seek.value).toFixed(2)+' / '+Number(seek.max).toFixed(2)+' s':''
 $('#play').textContent=playing?'暂停':'播放'
}
function tick(now){
 if(playing&&mixer){mixer.update(Math.min(.08,(now-previous)/1000));recenter();clock();draw()}
 previous=now;requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
async function animate(c){
 const token=++motionId
 mixer?.stopAllAction();recenter();playing=false;action=null;$('#clip').hidden=!c;clock()
 if(!c){draw();return}
 const clip=await json(c.url);if(token!==motionId)return
 const tracks=[]
 clip.tracks.forEach((a,i)=>{
  const times=[],q=[],p=[]
  for(let j=0;j<a.length;j+=8){times.push(a[j]);q.push(...a.slice(j+1,j+5));p.push(...a.slice(j+5,j+8))}
  tracks.push(new T.QuaternionKeyframeTrack(rig[i].name+'.quaternion',times,q),new T.VectorKeyframeTrack(rig[i].name+'.position',times,p))
 })
 mixer=new T.AnimationMixer(root);action=mixer.clipAction(new T.AnimationClip(c.name,clip.duration,tracks));action.play()
 seek.max=clip.duration;playing=true;$('#clip').href='data/'+c.url;$('#clip').download=c.url.split('/').pop()
 mixer.update(0);recenter();clock();draw()
}
motions.onchange=()=>animate(available[motions.value]).catch(fail)
$('#play').onclick=()=>{if(!action&&available.length){motions.value=0;motions.onchange()}else if(action){playing=!playing;clock()}}
seek.oninput=()=>{if(!action)return;playing=false;mixer.setTime(Math.min(+seek.value,+seek.max-.000001));recenter();clock();draw()}
function fail(e){status.textContent='无法显示 · '+e.message;console.error(e)}
const dir=n=>n.split('/').slice(0,-1).join('/')
async function trajectory(item,token){
 const a=await json(item.url)
 if(token!==version)return
 root=new T.Group();scene.add(root);rig=[];model=item
 box=new T.Box3()
 const lines=a.tracks.map((values,i)=>{
  const pts=[]
  for(let j=0;j<values.length;j+=8){
   const v=new T.Vector3().fromArray(values,j+5)
   pts.push(v);box.expandByPoint(v)
  }
  const color=new T.Color().setHSL(i*.618%1,.74,.65)
  root.add(new T.Line(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color})))
  const b=new T.Bone();b.name='track'+i;b.position.copy(pts[0]);root.add(b);rig.push(b)
  return color
 })
 const size=Math.max(.5,box.getSize(new T.Vector3()).length())
 box.expandByScalar(size*.1)
 rig.forEach((b,i)=>{
  b.add(new T.Mesh(new T.BoxGeometry(size*.025,size*.025,size*.045),new T.MeshBasicMaterial({color:lines[i]})))
 })
 canvas.hidden=$('#reset').hidden=$('footer').hidden=false
 available=[item];motions.replaceChildren(new Option('独立轨迹 · '+item.bones+' 条通道','0'))
 status.textContent='未匹配角色骨架 · 显示各通道的局部位移和朝向'
 fit();await animate(item)
}
async function show(item){
 const token=++version;clear();status.textContent='';$('#title').textContent=item.name;$('#save').href='data/'+item.url;$('#save').download=item.url.split('/').pop();$('#extra').hidden=true
 const audio=category==='audio',img=category==='textures',clip=category==='clips'?item:null
 model=clip?db.models.find(m=>dir(m.name)===dir(item.path)&&m.bones===item.bones&&m.name.split('/').pop().split('.')[0]===item.path.split('/').pop().split('.')[0].replace(/anm$/,''))||db.models.find(m=>dir(m.name)===dir(item.path)&&m.bones===item.bones):item
 $('audio').hidden=!audio;$('img').hidden=!img
 canvas.hidden=$('#glb').hidden=$('#reset').hidden=audio||img||!model
 $('footer').hidden=true
 if(audio){$('audio').src='data/'+item.url;status.textContent=item.group+' · '+item.rate+' Hz · '+item.ch+' 声道';return}
 if(img){$('img').src='data/'+item.url;return}
 if(!model)return trajectory(item,token)
 status.textContent='加载中…'
 const data=await json(model.url);if(token!==version)return
 const maps=new Map(),loader=new T.TextureLoader()
 await Promise.all(Object.entries(data.tex).map(async([name,path])=>{
  const t=await loader.loadAsync('data/'+path);t.colorSpace=T.SRGBColorSpace;t.flipY=false;t.wrapS=t.wrapT=T.RepeatWrapping;maps.set(name,t)
 }))
 if(token!==version){for(let t of maps.values())t.dispose();return}
 root=new T.Group();scene.add(root)
 for(const p of data.parts)assemble(p,maps)
 root.updateMatrixWorld(true);box=new T.Box3()
 for(const h of root.children)if(h.visible)box.expandByObject(h,true)
 $('#extra').hidden=!root.children.some(h=>h.userData.extra)
 $('#extra').classList.remove('on')
 follow=rig?.[0];if(follow)origin=follow.getWorldPosition(new T.Vector3())
 available=db.clips.filter(c=>dir(c.path)===dir(model.name)&&c.bones===rig?.length)
 motions.replaceChildren(new Option('原始姿势','-1'),...available.map((c,i)=>new Option(c.name.split('/').pop(),i)))
 $('footer').hidden=!available.length;clock();fit();status.textContent=available.length?rig.length+' 根骨骼 · '+available.length+' 段同目录动作':''
 if(clip){motions.value=available.indexOf(clip);await animate(clip)}
 canvas.dataset.ready=item.url
}
$('#glb').onclick=async()=>{
 if(!root)return
 playing=false;clock()
 try{
 const data=await new GLTFExporter().parseAsync(root,{binary:true,animations:action?[action.getClip()]:[]})
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data]));a.download=model.name.split('/').pop()+'.glb';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }catch(e){fail(e)}
}
const groups={actors:db.models.filter(m=>!m.name.startsWith('stage/')&&!m.name.startsWith('demo/')),stage:db.models.filter(m=>m.name.startsWith('stage/')),demo:db.models.filter(m=>m.name.startsWith('demo/')),clips:db.clips,textures:db.textures,audio:db.audio}
const label=g=>({BGM01:'背景音乐',VOICE01:'语音',CARD00:'卡片 00',CARD01:'卡片 01',se_common:'通用音效',se_select:'选择音效',nr_select:'选择播报'}[g]||g)
function populate(){
 const q=$('#search').value.toLowerCase(),g=$('#group').value
 const items=groups[category].filter(m=>(!g||m.group===g)&&(m.name+' '+(m.group||'')).toLowerCase().includes(q))
 $('#count').textContent=items.length+' / '+groups[category].length
 list.replaceChildren();list.scrollTop=0
 for(let item of items){
  let b=document.createElement('button'),small=document.createElement('small')
  b.textContent=item.name.split('/').pop();small.textContent=item.group?label(item.group):dir(item.name)
  b.append(small);b.onclick=()=>{list.querySelector('.on')?.classList.remove('on');b.classList.add('on');show(item).catch(fail)}
  list.append(b)
 }
 list.firstChild?.click()
}
$('#search').oninput=populate;$('#group').onchange=populate
for(let b of document.querySelectorAll('[data-k]'))b.onclick=()=>{
 $('nav .on')?.classList.remove('on');b.classList.add('on');category=b.dataset.k;$('#search').value=''
 $('#group').hidden=category!=='audio';$('#group').replaceChildren(new Option('全部声音',''),...Array.from(new Set(db.audio.map(a=>a.group)),g=>new Option(label(g),g)))
 populate()
}
$('[data-k]').click()
