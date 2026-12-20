"""Read SLPS-20420 ISO9660 (2048 or Mode 2 raw). Output is local only."""
import struct as s,sys,mmap,re,json,zlib,subprocess,os
from pathlib import Path as P
import numpy as np
from PIL import Image
sys.path.insert(0,os.environ.get('DRAGONFF',str(P(__file__).parent/'DragonFF')))
from gtaLib.native_ps2 import NativePS2Texture
out=P(sys.argv[2]).resolve()
out.mkdir(parents=True,exist_ok=True)
f=open(sys.argv[1],'rb')
d=mmap.mmap(f.fileno(),0,access=mmap.ACCESS_READ)
stride,skip=(2048,0) if d[32769:32774]==b'CD001' else (2352,24)
def read(p,n):
 if stride==2048:return d[p:p+n]
 return np.ndarray((d.size()//stride,2048),'u1',d,skip,(stride,1))[p//2048:(p+n+2047)//2048].tobytes()[p%2048:][:n]
files={}
def walk(rec,path):
 p,n=s.unpack_from('<I4xI',rec,2)
 if rec[25]&2:
  if len(path)>256:raise ValueError(path)
  b=read(p*2048,n);i=0
  while i<n:
   if not b[i]:i+=2048-i%2048;continue
   r=b[i:i+b[i]];i+=len(r)
   if r[33]>1:walk(r,path+'/'+r[33:33+r[32]].decode().split(';')[0])
 else:files[path]=(p*2048,n)
walk(read(32768,2048)[156:],'')
z=read(*files['/NEXUS.BIN'])
assert z[:4]==b'PACK'
u=lambda b,i:s.unpack_from('<I',b,i)[0]
def unpack(v):
 if len(v)>8 and int.from_bytes(v[4:8],'big')==len(v):
  try:return zlib.decompress(v[8:],-15)
  except zlib.error:pass
 return v
def save(k,v):
 p=(out/k).resolve()
 if out not in p.parents:raise ValueError(k)
 p.parent.mkdir(exist_ok=True,parents=True)
 if isinstance(v,bytes):p.write_bytes(v)
 else:p.write_text(json.dumps(v,ensure_ascii=False,separators=(',',':'),allow_nan=False),encoding='utf8')
 return k
F={}
for j in range(len(z)-64*u(z,8),len(z),64):
 k=z[j:j+56].split(b'\0')[0].decode('cp932')
 if not k or k.endswith('/'):continue
 F[k]=unpack(z[u(z,j+56):u(z,j+56)+u(z,j+60)])
 if 'fast' not in sys.argv:save('raw/'+k,F[k])
audio=[];textures=[];models=[];clips=[];issues=[]
def sound(label,group,b,rate,ch=1,block=0,pcm=False):
 i=len(audio)
 src='audio/'+str(i)
 audio.append(dict(name=label,group=group,rate=rate,ch=ch,block=block,pcm=pcm,url=src+'.wav'))
 save(src+'.bin',b)
if 'fast' not in sys.argv:
 for k,v in F.items():
  if not k.endswith('.hd'):continue
  h=v[v.index(b'IECSigaV'):]
  bd=F[k[:-2]+'bd']
  entries=[s.unpack_from('<IHH',h,t) for t in s.unpack_from('<%dI'%(1+u(h,12)),h,16) if t!=0xffffffff]
  for j,(start,rate,flags) in enumerate(entries):
   end=entries[j+1][0] if j+1<len(entries) else len(bd)
   if end>start:sound(P(k).stem+' · '+str(j),P(k).stem,bd[start:end],rate)
 headers={P(k).stem.lower():v for k,v in F.items() if k.endswith('.mih')}
 for k,p in files.items():
  if k.endswith('.MIB'):
   h=headers.get(P(k).stem.lower())
   ch,rate,block=s.unpack_from('<III',h,8) if h else (2,48000,8192)
   sound(P(k).stem+('' if h else ' (推定)'),P(k).parent.name,read(*p),rate,ch,block)
  if k.endswith('.PSS'):
   b=read(*p);parts=[];i=0
   while (i:=b.find(b'\0\0\1\xbd',i))>=0:
    end=i+6+int.from_bytes(b[i+4:i+6],'big')
    parts.append(b[i+13+b[i+8]:end]);i=end
   stream=b''.join(parts);h=stream.index(b'SShd')
   sound(P(k).stem,'过场',stream[h+40:h+40+u(stream,h+36)],u(stream,h+12),u(stream,h+16),u(stream,h+20),True)
 save('audio.json',audio)
 subprocess.run(['node',str(P(__file__).with_name('audio.mjs').resolve())],cwd=out,check=True)
else:audio=json.loads((out/'audio.json').read_text('utf8'))
print('audio',len(audio))
def chunks(b):
 i=0
 while i+12<=len(b):
  k,n,v=s.unpack_from('<III',b,i);yield k,b[i+12:i+12+n];i+=12+n
def node(b,k):return next(v for t,v in chunks(b)if t==k)




def sub(b,k):return [v for t,v in chunks(b)if t==k]
def arr(b,n,p,ty='f'):
 return np.frombuffer(b,'<'+ty,n,p)
def vals(a):return a.astype(float).round(6).tolist()
def materials(b):
 result=[]
 for m in sub(node(b,8),7):
  t=sub(m,6)
  result.append(node(t[0],2).split(b'\0')[0].decode('cp932','replace').lower() if t else '')
 return result
def geometry(b,world=None):
 h=node(b,1)
 if world:
  base,nt,n=s.unpack_from('<3I',h)
  if not n:return
  flags,mats=world
  v=arr(h,3*n,44);p=44+n*12+(4*n if flags&16 else 0)
 else:
  flags,nt,n,_=s.unpack_from('<4I',h);mats=materials(b);p=16
  if not n:return
 nuv=flags>>16&255 or (2 if flags&128 else int(bool(flags&4)))
 colors=arr(h,4*n,p,'B').tolist() if flags&8 else []
 p+=len(colors)
 uv=vals(arr(h,n*2,p)) if nuv else []
 p+=8*n*nuv
 tri=arr(h,nt*4,p,'H').reshape(-1,4)
 if not world:v=arr(h,3*n,p+nt*8+24)
 groups=[]
 mat=tri[:,3 if world else 2]
 for i in np.unique(mat):
  idx=tri[mat==i][:,[0,1,2] if world else [1,0,3]]
  if idx.max()>=n:raise ValueError('vertex index')
  groups.append([mats[int(i)+(base if world else 0)],idx.flatten().tolist()])
 mesh=dict(v=vals(v),uv=uv,colors=colors,groups=groups)
 if not world:
  for sk in sub(node(b,3),278):
   nb,used=sk[:2];p=4+used
   ids=arr(sk,n*4,p,'B');wt=arr(sk,n*4,p+n*4)
   inv=arr(sk,nb*16,p+n*20).reshape(nb,16).copy()
   inv[:,[3,7,11]]=0;inv[:,15]=1
   mesh.update(ids=ids.tolist(),wt=vals(wt),inv=vals(inv))
 return mesh
def clump(b):
 fl=node(b,14);h=node(fl,1);frames=[];joints=[];lookup={}
 for i,ext in enumerate(sub(fl,3)):
  frames.append(s.unpack_from('<12fi',h,4+i*56))
  for x in sub(ext,286):
   _,bid,num=s.unpack_from('<IiI',x);lookup[bid]=i
   if num:joints=[s.unpack_from('<i',x,20+j*12)[0] for j in range(num)]
 gs=sub(node(b,26),15);meshes=[]
 for at in sub(b,20):
  frame,gid,flags=s.unpack_from('<3I',node(at,1))
  mesh=geometry(gs[gid])
  if mesh:meshes.append(dict(mesh,frame=frame,flags=flags))
 return dict(frames=frames,joints=[lookup[j] for j in joints],meshes=meshes)
def leaves(b):
 for t,x in chunks(b):
  if t==10:yield from leaves(x)
  if t==9:yield x
def world(b):
 w=(u(node(b,1),36),materials(b))
 return dict(frames=[],joints=[],meshes=[m for x in leaves(b) if (m:=geometry(x,w))])
def animation(b):
 n=u(b,8);duration=s.unpack_from('<f',b,16)[0]
 keys=np.frombuffer(b,[('time','<f'),('values','<u2',7),('prev','<i')],n,20)
 x=keys['values'].astype('i4')
 a=np.where(x&32767,(1-2*(x>>15))*(1+(x&2047)/2048)*np.exp2(((x>>11)&15)-15),0)
 off=arr(b,6,20+22*n)
 a[:,4:]=off[:3]+a[:,4:]*off[3:]
 a[:,:4]/=np.maximum(1e-10,np.linalg.norm(a[:,:4],axis=1)[:,None])
 tracks=[];links=[]
 for i,(time,prev,row) in enumerate(zip(keys['time'],keys['prev'],vals(a))):
  if time==0:track=[];tracks.append(track)
  else:track=links[int(prev)//24]
  links.append(track);track.extend([round(float(time),6),*row])
 return dict(duration=duration,tracks=tracks)
maps={}
for k,b in F.items():
 ext=P(k).suffix.lower()
 if ext in ['.png','.bmp'] and b.startswith((b'\x89PNG',b'BM')):textures.append(dict(name=k,url='raw/'+k))
 if ext=='.ams':
  names=re.findall(rb'\bfile\s+"([^"]+)"',F.get(k[:-3]+'db',b''))
  for i,x in enumerate(sub(b,27)[1:]):
   try:
    anim=animation(x)
    name=names[i].decode('cp932','replace') if i<len(names) else str(i)
    clips.append(dict(name=k+' #'+str(i)+' '+name,path=k,bones=len(anim['tracks']),url=save('clips/%d.json'%len(clips),anim)))
   except Exception as e:issues.append([k,i,str(e)])
 if ext not in ['.rws','.dff','.txd']:continue
 maps[k]={}
 for x in sub(b,22):
  try:
   for native in sub(x,21):
    raster=sub(native,1)[1]
    h,payload=sub(raster,1)
    width,height,depth,flags=s.unpack_from('<4I',h)
    if depth==8 and u(h,48)==width*height and u(h,52)==1024:
     tex=NativePS2Texture()
     tex.width,tex.height,tex.depth,tex.raster_format_flags=width,height,depth,flags
     tex.name=node(native,2).split(b'\0')[0].decode()
     tex.pixels=[payload[:width*height]]
     tex.data=payload;tex.pos=width*height
     tex.palette=NativePS2Texture.unswizzle_palette(tex._read_palette(1024))
    else:tex=NativePS2Texture.from_mem(native[12:])
    url='textures/%d.png'%len(textures)
    (out/'textures').mkdir(exist_ok=True)
    if 'fast' not in sys.argv or not (out/url).exists():
     Image.frombytes('RGBA',(tex.width,tex.height),tex.to_rgba()).save(out/url)
    textures.append(dict(name=k+' / '+tex.name,url=url))
    maps[k][tex.name.lower()]=url
  except Exception as e:issues.append([k,'tex',str(e)])
for k,tex in maps.items():
 if k.endswith('.txd'):continue
 parts=[]
 for t,b in chunks(F[k]):
  if t in (11,16):
   try:parts.append(world(b) if t==11 else clump(b))
   except Exception as e:issues.append([k,t,repr(e)])
 if not parts:continue
 used={name for p in parts for m in p['meshes']for name,idx in m['groups']if name}
 for name in used-tex.keys():
  candidates=[v[name] for key,v in maps.items()if name in v and P(key).parent==P(k).parent]
  if candidates:tex[name]=candidates[0]
  else:issues.append([k,'texture',name])
 models.append(dict(name=k,bones=max(len(p['joints'])for p in parts),url=save('models/%d.json'%len(models),dict(parts=parts,tex=tex))))
models.sort(key=lambda m:(not m['name'].startswith('chara/'),not m['bones'],m['name']!='chara/jns/jns.rws',m['name']))
save('index.json',dict(models=models,clips=clips,textures=textures,audio=audio))
save('issues.json',issues)
print(len(F),len(models),len(clips),len(textures),len(issues),issues[:6])
