import * as Vue from '../vendor/vue.esm-browser.prod.js'
import * as T from 'three'
import {OrbitControls} from '../vendor/OrbitControls.js'
import {GLTFExporter} from '../vendor/GLTFExporter.js'
import {loadAsset,buildModel,disposeModel,getTexture,exportOBJ} from './engine.js?v=uv4'
const {createApp,ref,reactive,computed,watch,onMounted,nextTick}=Vue
const HERO=new Set(['MAN','ZOFFY','ACE','SEV','JACK','TARO','LEO','FATHER','MEBIUS'])
createApp({
  setup(){
    const tabs=[{id:'actors',label:'角色模型',icon:'◈'},{id:'stages',label:'场景模型',icon:'▦'},{id:'textures',label:'纹理贴图',icon:'▧'},{id:'audio',label:'声音',icon:'♪'},{id:'about',label:'关于与比例',icon:'⌁'}]
    const db=ref({meta:{scaleActor:.9448,scaleStage:2},actors:[],stages:[]}),texMeta=ref([]),audioData=ref({wav:[],vab:[],banks:[]}),tab=ref('actors'),query=ref(''),cat=ref('all'),current=ref(null),data=Vue.shallowRef(null),model=Vue.shallowRef(null),loading=ref(false),error=ref(''),playing=ref(false),frame=ref(0),speed=ref(1),lock=ref(true),wireframe=ref(false),textureOn=ref(true),vertexColorOn=ref(true),skeleton=ref(false),showGrid=ref(true),sky=ref(false),autoRotate=ref(false),exporting=ref(false),clip=ref(-1),clipQuery=ref(''),texByIndex=reactive({})
    const canvas=ref(null),audioEl=ref(null),texQuery=ref(''),texPageNo=ref(1),texPageSize=96,texPreview=ref(null),audioQuery=ref(''),audioKind=ref('all'),track=ref(null),audioPlaying=ref(false)
    let renderer,scene,camera,controls,grid,raf=0,lastT=0,dirty=true,loadToken=0
    const loadingText='加载中…'
    const filteredItems=computed(()=>{
      const arr=tab.value==='actors'?db.value.actors:db.value.stages,q=query.value.trim().toLowerCase()
      return arr.filter(a=>{if(tab.value==='actors'&&cat.value!=='all'&&(cat.value==='hero')!==HERO.has(a.key))return false;return !q||[a.key,a.label,a.code,a.group].some(v=>String(v??'').toLowerCase().includes(q))})
    })
    const duration=computed(()=>clip.value>=0&&data.value?.animations?.[clip.value]?.frames||1)
    const filteredClips=computed(()=>{const q=clipQuery.value.trim().toLowerCase(),a=data.value?.animations||[];return q?a.filter(x=>x.name.toLowerCase().includes(q)||String(x.frames).includes(q)):a})
    const texFiltered=computed(()=>{const q=texQuery.value.trim().toLowerCase();return texMeta.value.filter(t=>!q||[t.palette_name,t.pom,'g'+t.group,'g'+String(t.group).padStart(3,'0'),String(t.index),'p'+t.palette].some(v=>String(v??'').toLowerCase().includes(q)))})
    const texPages=computed(()=>Math.max(1,Math.ceil(texFiltered.value.length/texPageSize)))
    const texPage=computed(()=>{const p=Math.min(texPageNo.value,texPages.value);return texFiltered.value.slice((p-1)*texPageSize,p*texPageSize)})
    const actorByGroup=computed(()=>{const m={};for(const a of db.value.actors)m[a.group]=a;return m})
    const audioList=computed(()=>{
      const list=[],seen=new Set(),gm=actorByGroup.value
      for(const w of audioData.value.wav||[]){if(!w.file||seen.has(w.file))continue;seen.add(w.file);const a=gm[w.group],long=(w.seconds||0)>18;list.push({kind:'wav',file:w.file,title:a?`${a.label} · ${long?'音乐':'语音'}`:`${long?'系统音乐':'系统语音'} · G${String(w.group).padStart(3,'0')}`,sub:`ATRAC3+ 解码 PCM WAV${w.seconds?' · '+Math.floor(w.seconds/60)+':'+String(Math.round(w.seconds%60)).padStart(2,'0'):''} · G${w.group} · #${w.index}`,bytes:w.bytes||0,seconds:w.seconds})}
      for(const v of audioData.value.vab||[]){const a=gm[v.group];list.push({kind:'vab',file:v.file,title:`${a?a.label:'菜单 / 系统'} · 音轨 ${String(v.stream).padStart(2,'0')}`,sub:`VAB ADPCM${v.seconds?' · '+v.seconds.toFixed(1)+'s':''} · 声库 ${String(v.bank).padStart(2,'0')} · G${v.group} · #${v.index}`,bytes:v.bytes||0,seconds:v.seconds})}
      return list
    })
    const audioFiltered=computed(()=>{const q=audioQuery.value.trim().toLowerCase();return audioList.value.filter(s=>(audioKind.value==='all'||s.kind===audioKind.value)&&(!q||[s.title,s.sub,s.file,s.kind].some(x=>x.toLowerCase().includes(q))))})
    const totalClips=computed(()=>db.value.actors.reduce((n,a)=>n+(a.clips||0),0)),audioWavCount=computed(()=>audioList.value.filter(a=>a.kind==='wav').length),audioVabCount=computed(()=>audioList.value.filter(a=>a.kind==='vab').length)
    function setCat(c){cat.value=c}
    function switchTab(id){
      tab.value=id;playing.value=false
      if(id==='actors'||id==='stages'){
        nextTick(()=>{resize();dirty=true
          const list=id==='actors'?db.value.actors:db.value.stages
          if(!current.value||current.value.kind!==(id==='actors'?'actor':'stage')){if(list.length)loadItem(list[0])}
        })
      }
    }
    async function readJSON(url,fallback){try{const r=await fetch(url);if(!r.ok)throw new Error(r.status);return await r.json()}catch(e){console.warn(e);return fallback}}
    function initGL(){
      renderer=new T.WebGLRenderer({canvas:canvas.value,antialias:true,alpha:false,preserveDrawingBuffer:true,powerPreference:'high-performance'})
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.outputColorSpace=T.SRGBColorSpace
      scene=new T.Scene();scene.background=new T.Color(0x0b1524)
      camera=new T.PerspectiveCamera(38,1,.01,100000)
      controls=new OrbitControls(camera,canvas.value);controls.enableDamping=true;controls.dampingFactor=.085;controls.rotateSpeed=.75;controls.panSpeed=.8;controls.zoomSpeed=.9;controls.autoRotateSpeed=.75
      controls.addEventListener('change',()=>{dirty=true})
      grid=new T.GridHelper(200,20,0x2d97a0,0x1a3345);grid.material.transparent=true;grid.material.opacity=.42;grid.position.y=0;scene.add(grid)
      resize();lastT=performance.now();raf=requestAnimationFrame(tick)
    }
    function resize(){if(!renderer||!canvas.value)return;const p=canvas.value.parentElement,w=Math.max(1,p.clientWidth),h=Math.max(1,p.clientHeight);if(canvas.value.width!==Math.round(w*renderer.getPixelRatio())||canvas.value.height!==Math.round(h*renderer.getPixelRatio())){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();dirty=true}}
    function tick(now){
      raf=requestAnimationFrame(tick);const dt=Math.min(.05,(now-lastT)/1000);lastT=now
      if(controls)controls.update()
      if(playing.value&&model.value&&tab.value==='actors'&&clip.value>=0){
        frame.value+=dt*60*speed.value;const max=Math.max(0,duration.value-1)
        if(frame.value>=max){frame.value=0}
        applyPose();dirty=true
      }
      if(autoRotate.value)dirty=true
      if(dirty&&renderer){renderer.render(scene,camera);dirty=false}
    }
    function applyPose(){if(!model.value)return;model.value.pose(frame.value,lock.value,clip.value);dirty=true}
    function refreshMaterials(){if(!model.value)return;for(const e of model.value.entries){const hasCol=!!e.geom.attributes.color;e.mat.map=textureOn.value?e.texObj:null;e.mat.wireframe=wireframe.value;e.mat.vertexColors=vertexColorOn.value&&hasCol&&!model.value.isActor;e.mat.color.set(e.mat.map?0xffffff:(e.fallback||'#c5d2df'));e.mat.alphaTest=e.mat.map?.07:0;e.mat.transparent=e.type===9||e.type===4&&e.col.some(c=>c[3]<255);e.mat.depthWrite=!e.mat.transparent;e.mat.needsUpdate=true}dirty=true}
    function refreshOverlay(){if(!model.value)return;model.value.lines.visible=skeleton.value
      for(const e of model.value.entries){
        const size=e.geom.boundingBox.getSize(new T.Vector3())
        if(!model.value.isActor)e.mesh.visible=sky.value||Math.max(size.x,size.z)<20000&&e.geom.boundingBox.getCenter(new T.Vector3()).length()<18000
      }
      grid.visible=showGrid.value;dirty=true}
    async function loadTextures(m,token){
      await Promise.all(m.entries.map(async e=>{if(!e.texture)return;try{const t=await getTexture('./'+e.texture+'?v=uv4',renderer);if(token!==loadToken)return;e.texObj=t}catch(err){console.warn(err);e.texObj=null}}))
      if(token===loadToken){refreshMaterials()}
    }
    async function loadItem(a,force=false){
      if(!a)return;if(!force&&model.value?.data.key===a.key&&!loading.value)return
      const token=++loadToken;loading.value=true;error.value='';playing.value=false;current.value=a;frame.value=0
      try{
        const d=await loadAsset('./'+a.data+'?v=uv4');if(token!==loadToken)return
        if(model.value){scene.remove(model.value.root);disposeModel(model.value);model.value=null}
        data.value=d;const m=buildModel(d,renderer);model.value=m;scene.add(m.root)
        clipQuery.value="";clip.value=d.animations.length?0:-1
        refreshOverlay();refreshMaterials();applyPose();fitView()
        await loadTextures(m,token)
        if(token!==loadToken)return
        loading.value=false
      }catch(e){console.error(e);if(token===loadToken){loading.value=false;error.value=e.message||String(e)}}
    }
    function meshBounds(m,isStage){
      const items=[];for(const e of m.entries){if(!e.mesh.visible)continue;const p=e.posAttr.array;let x0=1e30,y0=1e30,z0=1e30,x1=-1e30,y1=-1e30,z1=-1e30;for(let i=0;i<p.length;i+=3){if(p[i]<x0)x0=p[i];if(p[i+1]<y0)y0=p[i+1];if(p[i+2]<z0)z0=p[i+2];if(p[i]>x1)x1=p[i];if(p[i+1]>y1)y1=p[i+1];if(p[i+2]>z1)z1=p[i+2]}if(isFinite(x0))items.push({box:new T.Box3(new T.Vector3(x0,y0,z0),new T.Vector3(x1,y1,z1)),ext:Math.max(x1-x0,y1-y0,z1-z0)})}

      const b=new T.Box3();for(const it of items)b.union(it.box);return b
    }
    function fitView(){
      if(!model.value||!camera||!controls)return
      const b=meshBounds(model.value,current.value?.kind==='stage');if(b.isEmpty())return
      const c=b.getCenter(new T.Vector3()),s=b.getSize(new T.Vector3()),radius=Math.max(s.length()/2,.05),stage=current.value?.kind==='stage'
      camera.near=Math.max(radius/1200,.001);camera.far=Math.max(radius*300,5000);const fov=camera.fov*Math.PI/180,dist=radius/Math.sin(fov/2)*(stage?1.05:1.17)
      const dir=(stage?new T.Vector3(.58,.5,1.05):new T.Vector3(.22,.08,1)).normalize()
      controls.target.copy(c);camera.position.copy(c).addScaledVector(dir,dist);camera.updateProjectionMatrix();controls.minDistance=radius*.12;controls.maxDistance=radius*25;controls.update();grid.position.y=stage?b.min.y:0;const gs=radius/20;grid.scale.setScalar(gs);grid.visible=showGrid.value;dirty=true
    }
    function toggleFullscreen(){const el=canvas.value?.parentElement;if(!document.fullscreenElement)el?.requestFullscreen?.();else document.exitFullscreen?.()}
    watch(lock,()=>applyPose());watch(autoRotate,v=>{if(controls)controls.autoRotate=v});watch(tab,()=>{playing.value=false});watch(texQuery,()=>{texPageNo.value=1});watch(texPages,p=>{if(texPageNo.value>p)texPageNo.value=p})
    function togglePlay(){if(clip.value<0&&data.value?.animations.length)selectClip(0);if(clip.value<0)return;playing.value=!playing.value;lastT=performance.now()}
    function onScrub(){playing.value=false;applyPose()}
    function selectClip(i){clip.value=i;playing.value=false;frame.value=0;applyPose();fitView()}
    function clipTitle(a){
      if(a.aux?.length)return a.name+' · 特效'
      return current.value.key==='LEO'&&a.tracks.some(t=>t.channel===77)?a.name+' · 双截棍':a.name
    }
    function clipIndex(a){return data.value.animations.indexOf(a)}
    function palettesFor(idx){return texMeta.value.filter(t=>t.index===idx).sort((a,b)=>a.palette-b.palette)}
    async function changePalette(e,pal){const row=texMeta.value.find(t=>t.index===e.tex.pomIndex&&t.palette===pal);if(!row)return;e.origInfo??=e.tex;e.texture=row.file;e.tex={url:row.file,pom:row.pom,pomIndex:row.index,palette:row.palette,paletteName:row.palette_name,w:row.width,h:row.height};try{e.texObj=await getTexture('./'+row.file,renderer)}catch(err){error.value=err.message}refreshMaterials()}
    async function resetMaterials(){if(!model.value)return;const token=loadToken;for(const e of model.value.entries){e.texture=e.origTex;e.tex=e.origInfo||e.tex;e.origInfo=e.origInfo||e.tex;e.texObj=null}await loadTextures(model.value,token)}
    function download(blob,name){const a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}
    function exportObj(){if(!model.value)return;const t=exportOBJ(model.value);download(new Blob([t],{type:'text/plain'}),`${model.value.data.key}_${clip.value>=0?'A'+String(clip.value).padStart(3,'0'):'rest'}_f${Math.round(frame.value)}.obj`)}
    function exportClip(){if(!model.value)return;const d=model.value.data,out={key:d.key,sourceAnm:d.sourceAnm,sourceMdl:d.sourceMdl,bones:d.bones.map((b,i)=>({id:i,...b})),clip:clip.value>=0?d.animations[clip.value]:null,unitScale:d.unitScale};download(new Blob([JSON.stringify(out)],{type:'application/json'}),`${d.key}_${clip.value>=0?d.animations[clip.value].name:'rest'}_channels.json`)}
    async function exportGLB(){if(!model.value||exporting.value)return;exporting.value=true;const was=playing.value;playing.value=false
      try{await new Promise(r=>requestAnimationFrame(r));const exporter=new GLTFExporter(),buf=await exporter.parseAsync(model.value.root,{binary:true,onlyVisible:true});if(!buf||buf.byteLength<100)throw new Error('导出器返回空数据');download(new Blob([buf],{type:'model/gltf-binary'}),`${model.value.data.key}_${clip.value>=0?'A'+String(clip.value).padStart(3,'0'):'rest'}_f${Math.round(frame.value)}.glb`)}catch(e){console.error(e);error.value='GLB 导出失败：'+(e.message||e)}finally{exporting.value=false;playing.value=was}}
    function playTrack(s){track.value=s;audioPlaying.value=true;nextTick(()=>{if(audioEl.value){audioEl.value.src='./'+s.file;audioEl.value.load();const p=audioEl.value.play();if(p?.catch)p.catch(()=>{audioPlaying.value=false})}})}
    onMounted(async()=>{
      const [idx,tm,au]=await Promise.all([readJSON('data/index.json',{meta:{scaleActor:.9448,scaleStage:2},actors:[],stages:[]}),readJSON('extracted/textures.json',[]),readJSON('extracted/audio.json',{wav:[],vab:[],banks:[]})])
      db.value=idx;texMeta.value=tm;audioData.value=au||{wav:[],vab:[],banks:[]}
      for(const t of tm){if(!texByIndex[t.index])texByIndex[t.index]=t}
      await nextTick();initGL();if(db.value.actors.length)await loadItem(db.value.actors[0])
    })
    return {tabs,tab,db,texMeta,audioData,query,cat,current,data,model,loading,error,playing,frame,speed,lock,wireframe,textureOn,vertexColorOn,skeleton,showGrid,sky,autoRotate,exporting,clip,clipQuery,texByIndex,canvas,audioEl,texQuery,texPageNo,texPageSize,texPreview,audioQuery,audioKind,track,audioPlaying,loadingText,filteredItems,duration,filteredClips,texFiltered,texPages,texPage,audioList,audioFiltered,totalClips,audioWavCount,audioVabCount,setCat,switchTab,loadItem,fitView,toggleFullscreen,togglePlay,onScrub,selectClip,clipTitle,clipIndex,palettesFor,changePalette,resetMaterials,refreshMaterials,refreshOverlay,exportObj,exportClip,exportGLB,playTrack}
  }
}).mount('#app')
