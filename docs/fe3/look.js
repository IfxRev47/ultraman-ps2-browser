import * as T from 'three'
export async function loadMaps(a,renderer){
 const store=new Map(),loader=new T.TextureLoader()
 function texture(f){
  if(!f)return null
  if(!store.has(f))store.set(f,loader.loadAsync('data/'+f).then(t=>{
   t.colorSpace=T.SRGBColorSpace;t.flipY=false;t.wrapS=t.wrapT=T.RepeatWrapping
   t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t
  }))
  return store.get(f)
 }
 const entries=Object.entries(a.variants||{}),maps=a.tex.map(texture)
 for(const [,v] of entries){texture(v.normal);texture(v.off);texture(v.red)}
 texture(a.sky);texture(a.water?.[0])
 await Promise.all(store.values())
 const tex=await Promise.all(maps),variants=new Map()
 for(const [key,v] of entries)variants.set(+key,{lamp:v.lamp,normal:await texture(v.normal),off:await texture(v.off),red:await texture(v.red)})
 const sky=await texture(a.sky),sea=await texture(a.water?.[0])
 return {tex,variants,sky,sea,dispose(){for(const t of store.values())t.then(x=>x.dispose())}}
}
export function decorate(obj,a,maps){
 obj.maps=maps
 obj.tex=maps.tex
 for(const [key,g] of obj.groups){
  const v=maps.variants.get(g.weapon?key-65536:key)
  g.original=v?.normal||g.map
  g.map=g.original;g.variant=v
  g.mesh.material.map=g.map
 }
 if(!a.key)return
 const box=new T.Box3();for(const g of obj.groups.values())if(!g.weapon)box.expandByObject(g.mesh,true)
 obj.restHeight=box.max.y
 obj.down=function(){
  let top=-Infinity
  for(const g of obj.groups.values()){
   if(g.weapon)continue
   const arr=g.pos.array
   for(let i=1;i<arr.length;i+=3)if(arr[i]>top)top=arr[i]
  }
  return top<obj.restHeight*.43
 }
}
export function environment(a,obj,span){
 if(obj.env)return
 const env=new T.Group();obj.root.add(env);obj.env=env
 const {sky,sea}=obj.maps
 for(const extra of obj.backdrops||[]){
  extra.root.name='horizon'
  for(const g of extra.groups.values()){g.mesh.material.alphaTest=.24;g.mesh.material.side=T.DoubleSide}
  env.add(extra.root)
 }
 if(sky){
  const s=sky.clone();s.wrapT=T.ClampToEdgeWrapping;s.repeat.set(4,-2);s.offset.set(0,1.68)
  const dome=new T.Mesh(new T.SphereGeometry(span*5,64,32),new T.MeshBasicMaterial({map:s,side:T.BackSide,depthWrite:false}))
  dome.renderOrder=-10;env.add(dome)
 }
 // The orbit camera can look under the original ground at the edge of the arena.
 // A recessed tile of the same terrain closes gaps without changing any MDL triangles.
 if([3,14,23].includes(a.stage)){
  const land=obj.tex[a.texnames.indexOf(a.stage===3?'zimen2':'zimen')].clone()
  land.repeat.set(10,10)
  const patch=new T.Mesh(new T.PlaneGeometry(a.stage===14?4550:6600,a.stage===14?4550:4300),new T.MeshBasicMaterial({map:land,side:T.DoubleSide}))
  patch.rotation.x=-Math.PI/2;patch.position.y=a.stage===14?-32:-105
  patch.position.z=a.stage===23?-1450:a.stage===3?310:0
  patch.name='groundExtension';env.add(patch)
 }
 if(sea){
  const tex=sea.clone();tex.repeat.set(32,32)
  const water=new T.Mesh(new T.PlaneGeometry(span*3,span*3),new T.MeshBasicMaterial({map:tex,side:T.DoubleSide,color:0x91c7dd}))
  water.rotation.x=-Math.PI/2;water.position.y=a.water[1];water.name='water';env.add(water)
 }
}
export function lights(obj,status,frame,mode){
 if(!obj)return
 for(const g of obj.groups.values()){
  const v=g.variant
  if(!v?.lamp)continue
  const dead=status==='dead',red=status==='critical'&&v.lamp==='timer'
  const blink=red&&Math.floor(frame/16)%2===1
  g.map=dead||blink?v.off||v.normal:red?v.red||v.normal:v.normal
  const mat=g.mesh.material
  if(mode==='texture'){
   mat.map=g.map
   mat.color.setScalar(dead?.32:blink?.14:1.12)
   if(red&&!blink&&!v.red)mat.color.setRGB(2.7,.03,.03)
  }
 }
}
