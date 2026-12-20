import {loadMaps,decorate,lights,environment} from './look.js?v=5'
import {createApp,ref,shallowRef,computed,onMounted,watch} from '../vendor/vue.esm-browser.prod.js'
import * as T from 'three'
import {OrbitControls} from '../vendor/OrbitControls.js'
import {decode,build,match,motion} from './engine.js?v=5'
const db=await fetch('data/index.json?v=5').then(r=>r.json())
const tags=await fetch('data/actions.json?v=5').then(r=>r.json())
import {names,stages} from './labels.js'
db.actors.sort((a,b)=>Object.keys(names).indexOf(a.name)-Object.keys(names).indexOf(b.name))
for(const a of db.actors){a.label=names[a.name]||a.name}

for(const a of db.stages)a.label=String(a.stage).padStart(2,'0')+' · '+stages[a.stage-1]
for(const a of db.other)a.label=a.stage?'场景 '+a.stage+' · 零件':a.id.startsWith('player_help')?'援护模型':a.id.startsWith('misn')?'任务模型':'附属模型'
const binary=k=>fetch('data/'+k).then(r=>r.arrayBuffer())
function saveFile(blob,name){let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)}
createApp({setup(){
 const weapon=ref('auto'),gear=ref(''),kind=ref(''),opponent=ref('')
 const actorName=k=>names[{tai:'TYRANT',gudo:'GUDON'}[k]||k.toUpperCase()]||k.toUpperCase()
 const info=computed(()=>tags[current.value?.key]||[])
 const kinds=computed(()=>[...new Set(info.value.map(t=>t[0]))].sort())
 const opponents=computed(()=>[...new Set(info.value.map(t=>t[2]).filter(Boolean))].sort())
 const armed=computed(()=>weapon.value==='show'||(weapon.value==='auto'&&info.value[clip.value]?.[0]==='武器'))
 function equip(){
  if(!obj)return
  let n=0
  for(const g of obj.groups.values()){
   if(g.weapon)g.mesh.visible=armed.value
   if(g.mesh.visible)n+=g.tri.length/3
  }
  tri.value=n
 }
 watch(weapon,equip,{flush:'sync'})
 watch([kind,opponent],()=>document.querySelector('#motions')?.scrollTo(0,0))
 const tabs={actors:'角色',stages:'场景',other:'附属模型'},modes={texture:'贴图',solid:'素模',wire:'线框'}
 const exporting=ref(false),only=ref(true),slots=ref([]),slot=ref(0),choice=ref(0);const tab=ref('actors'),current=shallowRef(null),query=ref(''),filter=ref(''),frame=ref(0),speed=ref(1),clip=ref(-1),playing=ref(false),skeleton=ref(false),grid=ref(false),lock=ref(true),mode=ref('texture'),tri=ref(0),count=ref(0),error=ref('')
 const category=ref('all'),lamp=ref('auto'),world=ref(true),horizon=ref(false),down=ref(false)
 const pairing=ref(false),pairChoice=ref(-1),pairMessage=ref('')
 const sourceKey=computed(()=>info.value[clip.value]?.[0]==='被投'?info.value[clip.value][2]:'')
 const pairs=computed(()=>sourceKey.value?(tags[sourceKey.value]||[]).flatMap((tag,i)=>tag[0]==='投技'&&db.clips[sourceKey.value][i][2]===duration.value?[i]:[]):[])
 let partner=null,pairToken=0
 function removePartner(){
  ++pairToken
  if(partner){scene.remove(partner.root);partner.maps.dispose();partner.root.traverse(n=>{n.geometry?.dispose();n.material?.dispose()});partner=null}
  pairMessage.value='';last=-1
 }
 function pairPose(){
  if(!partner)return
  partner.pose(partner.tracks,partner.binding,frame.value,false)
  const a=obj.bones[0].matrix.elements,b=partner.bones[0].matrix.elements
  const center=new T.Vector3((a[12]+b[12])/2,Math.max(75,(a[13]+b[13])/2-13),(a[14]+b[14])/2)
  const dist=Math.max(510,Math.hypot(a[12]-b[12],a[13]-b[13],a[14]-b[14])*1.9)
  if(!partner.center){
   camera.position.copy(center).add(new T.Vector3(dist,dist*.18,dist*.13));camera.near=.5;camera.far=20000;camera.updateProjectionMatrix()
  }else{
   camera.position.sub(controls.target).multiplyScalar(dist/partner.dist).add(center)
  }
  controls.target.copy(center);partner.center=center;partner.dist=dist
 }
 async function joinPair(){
  removePartner()
  if(!pairing.value||!pairs.value.length){if(obj)fit();return}
  if(!pairs.value.includes(pairChoice.value))pairChoice.value=pairs.value[0]
  const id=pairToken,key=sourceKey.value,a=db.actors.find(x=>x.name===key.toUpperCase())||db.actors.find(x=>x.key===key)
  pairMessage.value='正在加载对手…'
  try{
   const [data,buf,maps]=await Promise.all([binary(a.id+'.mdl'),binary(key+'.anm'),loadMaps(a,renderer)])
   if(id!==pairToken){maps.dispose();return}
   const part=build(decode(data),maps.tex,true,a)
   decorate(part,a,maps);for(const g of part.groups.values())if(g.weapon)g.mesh.visible=false
   part.binding=match(part.bones,motion(buf,db.clips[key][0]));part.tracks=motion(buf,db.clips[key][pairChoice.value])
   scene.add(part.root);partner=part;pairMessage.value='按时长配对，导出仅含当前角色';last=-1
  }catch(e){if(id===pairToken)pairMessage.value='对手载入失败 '+e.message}
 }
 const hasLights=computed(()=>Object.values(current.value?.variants||{}).some(v=>v.lamp))
 const hasTimer=computed(()=>Object.values(current.value?.variants||{}).some(v=>v.lamp==='timer'))
 const lightState=computed(()=>lamp.value==='auto'?(down.value?'dead':'normal'):lamp.value)
 let fallenAt=Infinity
 function updateLights(){
  down.value=frame.value>=fallenAt
  lights(obj,lightState.value,frame.value,mode.value)
 }
 watch(lamp,updateLights)
 watch(horizon,()=>{for(const part of obj?.backdrops||[])part.root.visible=horizon.value})
 watch(world,()=>{if(obj?.env)obj.env.visible=world.value})
 const items=computed(()=>db[tab.value].filter(a=>(tab.value!=='actors'||category.value==='all'||a.kind===category.value)&&(a.label+a.name).toLowerCase().includes(query.value.toLowerCase())))
 const rows=computed(()=>db.clips[current.value?.key]||[])
 const duration=computed(()=>rows.value[clip.value]?.[2]||1)
 const filtered=computed(()=>rows.value.map((r,i)=>({i,name:'A'+String(i).padStart(3,'0'),n:r[3],len:r[2],ok:r[4],tag:info.value[i]})).filter(r=>(!only.value||r.ok)&&(!kind.value||kind.value===r.tag[0])&&(!opponent.value||opponent.value===r.tag[2])&&(r.name+r.tag[1]+actorName(r.tag[2])).includes(filter.value.toUpperCase())))
 let scene,camera,renderer,controls,floor,obj,anim,map,tracks=[],token=0,last=-1
 function display(){
  if(!obj)return
  floor.visible=grid.value;obj.lines.visible=skeleton.value
  for(let g of obj.groups.values()){
   const mat=g.mesh.material
   mat.map=mode.value==='texture'?g.map:null;mat.vertexColors=mode.value==='texture'&&g.mesh.geometry.hasAttribute('color');mat.wireframe=mode.value==='wire'
   mat.color.set(mat.map||mat.vertexColors?0xffffff:mat.wireframe?0x64ead8:0xb4c6d6)
   if(!mat.map&&!mat.wireframe&&!(mat.vertexColors&&mode.value==='texture')){g.mesh.geometry.computeVertexNormals();mat.onBeforeCompile=shader=>{shader.vertexShader='varying vec3 vN;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvN=normalMatrix*normal;');shader.fragmentShader='varying vec3 vN;\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=.38+.62*abs(dot(normalize(vN),normalize(vec3(.35,.7,1.))));')}}
   else mat.onBeforeCompile=()=>{}
   mat.needsUpdate=true
  }
  updateLights()
 }
 watch([skeleton,grid,mode],display)
 function fit(){
  if(!obj)return
  if(partner){partner.center=null;pairPose();return}
  const box=new T.Box3()
  for(const g of obj.groups.values()){if(!g.mesh.visible)continue;g.mesh.geometry.computeBoundingBox();box.union(g.mesh.geometry.boundingBox)}
  if(box.isEmpty())return
  const center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3()),span=Math.max(size.x/camera.aspect,size.y,size.z*.65,.001)
  const stage=tab.value==='stages',low=obj.down?.()||(!current.value?.key&&!stage&&size.y<Math.max(size.x,size.z)*.35)
  controls.target.copy(center)
  if(stage&&[3,8,23].includes(current.value.stage)){controls.target.z={3:0,8:0,23:-580}[current.value.stage];controls.target.x=0}
  if(stage){environment(current.value,obj,span);obj.env.visible=world.value;controls.target.y=current.value.stage===9?65:0}else if(!low)controls.target.y-=span*.055
  camera.position.copy(controls.target).addScaledVector(stage?new T.Vector3(.4,.54,.85):low?new T.Vector3(.35,1.4,.65):new T.Vector3(.23,.04,1),stage?span*({1:.34,2:.6,3:.47,6:.49,8:.58,10:.60,11:.56,17:.6,18:.63,19:.54,20:.58,23:.52}[current.value.stage]||.72):low?Math.max(size.x/camera.aspect,size.z,size.y,.001)*1.55:span*2.35)
  camera.near=span/2000;camera.far=span*100;camera.updateProjectionMatrix();controls.update()
  floor.scale.setScalar(span/200)
 }
 function select(i){
  if(!obj||!anim||exporting.value)return
  removePartner();const wasLow=obj.down?.();clip.value=i;frame.value=0;playing.value=i>=0;tracks=i<0?[]:motion(anim,rows.value[i])
  fallenAt=Infinity;equip()
  if(i>=0&&obj.down){
   const end=duration.value-1
   obj.pose(tracks,map,end,lock.value)
   if(obj.down()){
    const y=obj.bones[0].matrix.elements[13]
    let t=Math.max(0,end-12)
    obj.pose(tracks,map,t,lock.value)
    if(obj.down()&&Math.abs(obj.bones[0].matrix.elements[13]-y)<2){
     while(t>0){obj.pose(tracks,map,t-1,lock.value);if(!obj.down())break;t=Math.max(0,t-3)}
     fallenAt=t
    }
   }
  }
  obj.pose(tracks,map,0,lock.value);updateLights();last=-1;if(wasLow!==obj.down?.())fit();pairChoice.value=pairs.value[0]??-1;if(pairing.value&&pairs.value.length)joinPair()
 }
 function toggle(){if(exporting.value)return;if(clip.value<0)select(0);else playing.value=!playing.value}
 async function load(a){
  if(exporting.value)return;removePartner();pairing.value=false;const id=++token;current.value=a;kind.value='';opponent.value='';gear.value='';weapon.value='auto';error.value='';filter.value='';clip.value=-1;playing.value=false;frame.value=0;tri.value=count.value=0
  if(obj){scene.remove(obj.root);obj.maps.dispose();obj.env?.children.forEach(c=>c.material?.map?.dispose());obj.backdrops?.forEach(c=>c.maps.dispose());obj.root.traverse(c=>{c.geometry?.dispose();c.material?.dispose()});obj=null}
  tracks=[];anim=null;fallenAt=Infinity;down.value=false;if(lamp.value==='critical'&&!hasTimer.value)lamp.value='auto'
  try{
   const extras=Promise.all((a.backdrop||[]).map(async id=>{
    const part=db.other.find(t=>t.id===id),[data,maps]=await Promise.all([binary(id+'.mdl'),loadMaps(part,renderer)])
    const sub=build(decode(data),maps.tex,false,part);decorate(sub,part,maps);return sub
   }))
   const [data,buf,maps,backdrops]=await Promise.all([binary(a.id+'.mdl'),rows.value.length?binary(a.key+'.anm'):null,loadMaps(a,renderer),extras])
   if(id!==token){maps.dispose();backdrops.forEach(x=>x.maps.dispose());return}
   const tex=maps.tex
   anim=buf;obj=build(decode(data),tex,!!a.key||a.atlas,a);tri.value=obj.tri;count.value=obj.bones.length
   decorate(obj,a,maps);gear.value=[...obj.groups.values()].find(g=>g.weapon)?.weapon||'';equip();obj.backdrops=backdrops;for(const part of backdrops)part.root.visible=horizon.value
   if(a.stage){
    for(let [n,g] of obj.groups){
     const choice=localStorage.getItem('v4b_'+a.id+'_'+n)
     if(choice!==null&&tex[choice])g.map=tex[choice]
    }
   }
   slots.value=[...obj.groups.keys()].filter(i=>i>=0).sort((a,b)=>a-b)
   slot.value=slots.value[0]||0;pick()
   scene.add(obj.root);if(!obj.tri)error.value='暂未解析出可显示的三角面'
   if(anim){map=match(obj.bones,motion(anim,rows.value[0]));if(a.name==='LEO'){map.set(77,28);map.set(78,29)}select(0)}
   display();fit();document.querySelector('#motions')?.scrollTo(0,0)
  }catch(e){error.value='读取失败 '+e.message;console.error(e)}
 }
 function change(k){tab.value=k;query.value='';load(items.value[0]||db[k][0]);document.querySelector('#library').scrollTop=0}
 function download(){if(!anim||clip.value<0)return;const r=rows.value[clip.value],len=new DataView(anim).getUint32(r[1]+4,true);saveFile(new Blob([anim.slice(r[1],r[1]+len)]),current.value.name+'_'+clip.value+'.anm')}
 function assign(){
  let g=obj.groups.get(slot.value)
  if(g){g.map=obj.tex[choice.value];localStorage.setItem('v4b_'+current.value.id+'_'+slot.value,choice.value);display()}
 }
 function resetMaps(){
  for(let [n,g] of obj.groups){localStorage.removeItem('v4b_'+current.value.id+'_'+n);if(n>=0)g.map=g.original}
  pick();display()
 }
 function pick(){const i=obj.tex.indexOf(obj.groups.get(slot.value)?.map);choice.value=i<0?(slot.value&255):i}
 async function glb(animated=false){
  if(!obj||exporting.value)return
  playing.value=false;exporting.value=true
  updateLights();const source=obj,name=current.value.name,num=clip.value,active=tracks,binding=map,t=frame.value,stay=!partner&&lock.value
  const model=new T.Group(),animations=[],visible=[...source.groups].filter(([,g])=>g.mesh.visible)
  try{
   const {GLTFExporter}=await import('../vendor/GLTFExporter.js')
   const total=duration.value-1
   if(animated&&total>0)source.pose(active,binding,0,stay)
   for(const [id,g] of visible){
    const geo=g.mesh.geometry.clone()
    geo.computeVertexNormals()
    const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({map:g.map,color:g.variant?.lamp&&mode.value==='texture'?g.mesh.material.color.clone():g.variant?.lamp&&lightState.value==='dead'?new T.Color().setScalar(.32):0xffffff,side:T.DoubleSide,alphaTest:g.mesh.material.alphaTest,vertexColors:geo.hasAttribute('color'),transparent:g.mesh.material.transparent,opacity:g.mesh.material.opacity,depthWrite:g.mesh.material.depthWrite}))
    mesh.name='part_'+(id+1);model.add(mesh)
   }
   if(source.env?.visible){
    for(const sub of source.backdrops||[])if(sub.root.visible)for(const g of sub.groups.values()){
     const extra=new T.Mesh(g.mesh.geometry.clone(),g.mesh.material.clone());extra.name='horizon';model.add(extra)
    }
    for(const water of source.env.children.filter(c=>['water','groundExtension'].includes(c.name)))
    {const w=new T.Mesh(water.geometry.clone(),water.material.clone());w.position.copy(water.position);w.rotation.copy(water.rotation);model.add(w)}
   }
   if(animated&&total>0){
    const samples=Math.min(150,Math.ceil(total/3)),times=[0],values=new Float32Array((samples+1)*samples)
    for(let i=1;i<=samples;i++){
     const f=total*i/samples;times.push(f/60);values[i*samples+i-1]=1
     source.pose(active,binding,f,stay)
     let j=0
     for(const [,g] of visible){
      const geo=model.children[j++].geometry,attr=g.pos.clone()
      for(let k=0;k<attr.array.length;k++)attr.array[k]-=geo.attributes.position.array[k]
      geo.morphTargetsRelative=true
      ;(geo.morphAttributes.position??=[]).push(attr)
     }
    }
    const keys=model.children.map(mesh=>{
     mesh.updateMorphTargets()
     return new T.NumberKeyframeTrack(mesh.name+'.morphTargetInfluences',times,values)
    })
    animations.push(new T.AnimationClip(name+'_A'+num,-1,keys))
    source.pose(active,binding,t,stay)
   }
   const data=await new GLTFExporter().parseAsync(model,{binary:true,animations})
   saveFile(new Blob([data]),name+(animated?'_A'+num:'_pose')+'.glb')
  }catch(e){error.value=e.message;console.error(e)}finally{exporting.value=false;model.children.forEach(m=>{m.geometry.dispose();m.material.dispose()})}
 }
 function save(){
  if(!obj)return
  let lines=[],base=1
  for(let [id,g] of obj.groups){
   if(!g.mesh.visible)continue
   lines.push('g part_'+id)
   const uv=g.mesh.geometry.attributes.uv
   for(let i=0;i<g.pos.count;i++){lines.push('v '+[g.pos.getX(i),g.pos.getY(i),g.pos.getZ(i)].join(' '),'vt '+uv.getX(i)+' '+(1-uv.getY(i)))}
   for(let i=0;i<g.tri.length;i+=3)lines.push('f '+g.tri.slice(i,i+3).map(x=>(x+base)+'/'+(x+base)).join(' '))
   base+=g.pos.count
  }
  saveFile(new Blob([lines.join('\n')]),current.value.name+'.obj')
 }
 onMounted(()=>{
  const canvas=document.querySelector('canvas')
  scene=new T.Scene();camera=new T.PerspectiveCamera(36,1,.1,100000)
  renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio,1.5),2))
  controls=new OrbitControls(camera,canvas);controls.enableDamping=true
  floor=new T.GridHelper(1000,40,0x48787c,0x324659);scene.add(floor);floor.visible=false
  const resize=()=>{let {width,height}=canvas.parentElement.getBoundingClientRect();renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix()}
  new ResizeObserver(resize).observe(canvas.parentElement);resize()
  let then=performance.now()
  renderer.setAnimationLoop(now=>{
   const delta=Math.min(.1,(now-then)/1000);then=now
   if(playing.value&&!exporting.value)frame.value=(frame.value+delta*60*speed.value)%duration.value
   if(obj&&anim&&last!==frame.value){obj.pose(tracks,map,frame.value,!partner&&lock.value);pairPose();last=frame.value;updateLights();if(mode.value==='solid')for(let g of obj.groups.values())g.mesh.geometry.computeVertexNormals()}
   controls.update();renderer.render(scene,camera)
  })
  watch(lock,()=>last=-1)
  window.addEventListener('keydown',e=>{if(e.code==='Space'&&!['INPUT','SELECT'].includes(e.target.tagName)){e.preventDefault();toggle()}})
  window.preview={get partner(){return partner},weapon,armed,kind,opponent,filtered,lamp,lightState,world,load,fit,get model(){return obj},tab,playing,frame,select,renderer,camera,scene,controls};const initial=new URLSearchParams(location.search).get('model');const start=db.stages.find(a=>a.stage===Number(initial))||db.actors.find(a=>a.name===initial)||db.other.find(a=>a.name===initial||a.id===initial)||db.actors.find(a=>a.name==='MAN');tab.value=db.other.includes(start)?'other':start.stage?'stages':'actors';load(start)
 })
 return {pairing,pairs,pairChoice,pairMessage,sourceKey,joinPair,weapon,gear,armed,kind,kinds,actorName,info,opponent,opponents,category,lamp,world,hasLights,hasTimer,lightState,resetMaps,exporting,only,slot,choice,assign,pick,slots,glb,tab,tabs,items,current,query,filter,frame,duration,speed,clip,playing,skeleton,grid,lock,mode,modes,tri,count,error,rows,filtered,change,load,fit,toggle,select,download,save,fullscreen:()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()}
}}).mount('#app')

