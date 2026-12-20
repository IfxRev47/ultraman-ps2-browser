from pack import *
from pathlib import Path as P
from PIL import Image
import numpy as np,json,shutil,bisect
out=P('web/data');out.mkdir(exist_ok=True,parents=True)
def texture(b,name):
 h,w=s.unpack_from('<II',b,4);nc,k=s.unpack_from('<HH',b,24)
 if nc not in (16,256) or w*h>4194304:return None
 start=64+64*(u(b,12)>>16)
 pal=np.frombuffer(b,'B',nc*4,start).reshape(nc,4).copy()
 pal[:,3]=np.minimum(255,pal[:,3].astype(int)*2)
 if nc==256:
  i=np.arange(256);pal=pal[(i&231)|((i&8)<<1)|((i&16)>>1)]
 pos=start+nc*4*(k+1)+64*(u(b,12)>>16)
 if pos+w*h*nc.bit_length()//10>len(b):return None
 if nc==256:a=np.frombuffer(b,'B',w*h,pos)
 else:
  a=np.frombuffer(b,'B',w*h//2,pos);a=np.stack((a&15,a>>4),1).flatten()
 im=Image.fromarray(pal[a.reshape(h,w)])
 im.save(out/(name+'.png'));return name+'.png'
def model(f):
 name=f.stem.replace('_MODELCONV','')
 key=f.parent.name+'_'+name
 shutil.copyfile(f,out/(key+'.mdl'))
 return dict(id=key,name=name,size=f.stat().st_size,tex=[])
actors=[];stages=[];other=[];clips={}
for p in packs[:53]:
 key=next(entries(p))[0].split('_')[-2]
 clips.setdefault(key,[])
for match in re.finditer(b'ANM\0',d):
 i=match.start()
 if i%16 or i<packs[0] or i>=packs[53] or u(d,i+8)!=0 or u(d,i+12)!=3 or u(d,i+16)!=32:continue
 key=next(entries(packs[bisect.bisect_right(packs,i)-1]))[0].split('_')[-2]
 flag,frames,end,n=s.unpack_from('<4H',d,i+32)
 if n>256 or n<1 or not end:continue
 clips[key].append([i,u(d,i+4),end,n])
for key,rows in clips.items():
 with (out/(key+'.anm')).open('wb') as f:
  for r in rows:
   i,l=r[:2];r[1]=f.tell();f.write(d[i:i+l])
print('clips',sum(map(len,clips.values())))
for f in P('assets/model').rglob('*.mdl'):
 a=model(f)
 if f.parent.name!='player':other.append(a);continue
 name=a['name'].lower()
 key={'tyrant':'tai','gudon':'gudo','gaia2':'gaia','agul2':'agul'}.get(name,name.split('_')[0])
 a['key']=key
 ts=sorted((P('assets/pom/player')/key).glob('*.pom'),key=lambda x:(x.stem not in (name+'tex',name+'_tex',name+'tex1'),abs(197968-x.stat().st_size)))
 a['tex']=[texture(ts[0].read_bytes(),a['id'])]
 actors.append(a)
 if key=='sev':actors.append(dict(a,key='dsev',name='DSEV'))
for j,p in enumerate(packs[53:76],1):
 tex=[]
 for k,v in entries(p):
  if k.startswith('pom/stage/') and 'mip' not in k.lower():
   tex.append(texture(v,f's{j}_{len(tex)}'))
 fs=sorted(P('assets/stages').glob(f'{j:02}_*.mdl'),key=lambda x:-x.stat().st_size)
 for i,f in enumerate(fs):
  a=model(f);a.update(tex=tex,stage=j)
  (stages if i==0 else other).append(a)
for f in P('assets/stages').glob('00*'):other.append(model(f))
print(len(actors),len(stages),len(other),[(a['name'],a['key']) for a in actors if a['key'] not in clips])
(out/'index.json').write_text(json.dumps(dict(actors=actors,stages=stages,other=other,clips=clips),separators=(',',':')))
