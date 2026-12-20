from pack import *
import json
from pathlib import Path as P
from PIL import Image
import numpy as np
out=P('web/data')
db=json.loads((out/'index.json').read_text())
actors={a['name']:a for a in db['actors']}
others={a['name']:a for a in db['other']}
def tex(b,name):
 h,w=s.unpack_from('<II',b,4);nc,k=s.unpack_from('<HH',b,24)
 if nc not in (16,256):return
 p=len(b)-16*(k+1)-w*h//(2 if nc==16 else 1)
 base=64+64*(u(b,12)>>16)
 if p<base+nc*4:return
 pal=np.frombuffer(b,'B',nc*4,base).reshape(nc,4).copy()
 pal[:,3]=np.minimum(255,pal[:,3].astype(int)*2)
 if nc==256:
  i=np.arange(256);pal=pal[(i&231)|((i&8)<<1)|((i&16)>>1)]
  a=np.frombuffer(b,'B',w*h,p)
 else:
  a=np.frombuffer(b,'B',w*h//2,p);a=np.stack([a&15,a>>4],axis=1).flatten()
 Image.fromarray(pal[a.reshape(h,w)]).save(out/(name+'.png'))
 return name+'.png'
for p in packs:
 entries1=list(entries(p))
 for i,(k,b) in enumerate(entries1[:-1]):
  if not k.startswith('model/'):continue
  name=k.split('/')[-1].split('_mdl')[0].replace('_MODELCONV','')
  if name not in others:continue
  a=others[name];nxt,v=entries1[i+1]
  if nxt.startswith('pom/') and ('ENGUN' in name or 'BARIA' in name or 'misn' in k):
   f=tex(unpack(v),a['id'])
   if f:a['tex']=[f]
  elif name.split('_')[0] in actors:
   a['tex']=actors[name.split('_')[0]]['tex'];a['atlas']=True
for j,p in enumerate(packs[53:76],1):
 ts=[(k.split('/')[-1][:-4],v) for k,v in entries(p) if k.startswith('pom/stage/') and 'mip' not in k.lower()]
 order={1:[16,0,1,2,3,6,5,4,7,8,10,9,11,12,13,15,14],2:[*range(11),12,11],3:[12,0,1,2,3,4,5,6,7,8,9,11,10,13,14,15,16,17],5:[0,1,11,12,2,3,4,5,6,7,8,9,13,10],7:[0,1,2,3,4,5,6,8,9,7],8:[*range(11),13,12,11],14:[0,1,2,3,4,6,5,7],17:[12,*range(11),11],18:[13,*range(13)],11:[0,1,2,3,4,5,6,7,8,9,10],13:[0,1,2,3,4,5,6,8,7,9],15:[1,2,3,4,5,6,7,8,0,9],23:[*range(13),14,16,13]}.get(j,list(range(len(ts))))
 order.extend(i for i in range(len(ts)) if i not in order)
 for a in db['stages']+db['other']:
  if a.get('stage')==j:
   a['tex']=[f's{j}_{i}.png' for i in order];a['texnames']=[ts[i][0] for i in order]
for a in db['actors']:
 if a['name']=='BEM':
  a['tex'].append(tex(P('assets/pom/player/bem/bem_haratex.pom').read_bytes(),'bem_belly'))
(out/'index.json').write_text(json.dumps(db,separators=(',',':')))
