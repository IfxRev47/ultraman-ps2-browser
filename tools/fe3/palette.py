"""Decode FE3 POM variants, preserving per-strip CLUT selection."""
from inspect4 import *
from PIL import Image
out=P('web/data')
db=json.loads(P('web/data/index.json').read_text())
from pom import Pom
special={'BEM':['bem_haratex','bemtex','bemtex16'],'GB':['gbtex','gbtex1','gbtex16'],'GATA':['gatatex1','gatatex2','gatatex_eye'],'ROBO':['robo_a_tex','robotex','robotex16'],'LEO':['leotex','leotex16','nuntex'],'GUDON':['gudon_tex','gudon_tex_eye'],'KJ':['kjtex','kjtex256'],'GOLZ':['golztex','golztex_eye'],'VAKI':['vaki_tex','vaki_tex_eye'],'SB':['sbtex','sbtex1']}
ultra='MAN SEV JACK ACE TARO LEO ZOF ASTRA EITY TIGA DYNA GAIA GAIA2 AGUL AGUL2 COS JUS LEGE'.split()
for a in db['actors']:
 name=a['name'];k=a['key'] if a['key']!='dsev' else 'sev'
 folder=P('assets/pom/player',k)
 stems=special.get(name)
 if not stems:
  stem={'TYRANT':'tyranttex','EITY':'eightytex','DSEV':'sevtex'}.get(name,name.lower()+'tex')
  if not (folder/(stem+'.pom')).exists():stem=name.lower()+'_tex'
  stems=[stem]
  if (folder/(stem+'16.pom')).exists():stems.append(stem+'16')
 a.update(tex=[],variants={},kind='ultra' if name.split('_')[0] in ultra else 'enemy')
 for slot,stem in enumerate(stems):
  im=Pom(folder/(stem+'.pom'))
  if im.pix.shape==(768,256):a['body']=slot
  light=stem.endswith(('16','_eye','256')) and stem!='sbtex1'
  df=folder/(stem+'d.pom')
  if not df.exists():df=folder/(stem+'16d.pom')
  alt=Pom(df) if df.exists() else None
  timer=light and len(im.pals)>1 and (a['kind']=='ultra' or name in ['EVIL','IDYNA','DSEV','ROBO'])
  for j in range(len(im.pals)):
   pre=f'v4_{name}_{slot}_{j}'
   v={'normal':im.save(pre,j)}
   if j==0:a['tex'].append(v['normal'])
   if light:
    v['lamp']='timer' if timer and j==0 else 'eye' if j<2 or not timer else 'gem'
    ii=(2 if j==0 else 2+3*j) if timer else 1+3*j
    if alt and ii<len(alt.pals):v['off']=im.save(pre+'_off',colors=alt.pals[ii])
    else:v['off']=im.save(pre+'_off',j,dim=True)
    if timer and j==0 and alt and len(alt.pals)>3:
     v['red']=im.save(pre+'_red',colors=alt.pals[1])
   a['variants'][str(slot+256*j)]=v
 print(name,stems,a.get('body'))
for a in db['other']:
 if not a.get('atlas'):continue
 target=next((x for x in db['actors'] if x['name']==a['name'].split('_')[0]),None)
 if target:
  for field in ['body','tex','variants']:a[field]=target[field]
# Bind the model's sorted texture names, excluding environment and effects.
orders={1:[16,*range(14),15],2:[*range(11),12],3:[*range(15),17],4:[*range(14),14,18],5:[*range(10),11,12,13],6:[*range(11),13,14,15],7:[0,1,2,3,4,5,6,10,11,12],8:[*range(11),12,13],9:[*range(11),12],10:[*range(10),11,12,13,15,16],11:[0,1,2,3,4,5,6,7,9],12:[0,1,2,3,4,5,8],13:[0,1,2,3,4,5,6,8],14:[0,1,2,3,5,6],15:[1,2,3,4,5,6,7,8],16:list(range(18)),17:[*range(11),12],18:[*range(12),13],19:list(range(6)),20:list(range(13)),21:list(range(8)),22:list(range(1,12)),23:[*range(13),14,16]}
from pack import entries,packs
for j,p in enumerate(packs[53:76],1):
 paths=[k for k,_ in entries(p) if k.startswith('pom/stage/') and 'mip' not in k.lower()]
 ids=sorted(orders[j],key=lambda i:P(paths[i]).stem.lower())
 ids+= [i for i in range(len(paths)) if i not in ids]
 names=[P(paths[i]).stem for i in ids]
 maps=[];variants={}
 for slot,i in enumerate(ids):
  im=Pom(P('assets')/paths[i])
  for pi in range(len(im.pals)):
   fn=im.save('s%d_%d'%(j,i)+(f'_p{pi}' if pi else ''),pi)
   if pi==0:maps.append(fn)
   else:variants[str(slot+256*pi)]={'normal':fn}
 for a in db['stages']+db['other']:
  if a.get('stage')!=j:continue
  a.update(tex=maps,texnames=names,variants=variants)
  a['sky']=next((f for n,f in zip(names,maps) if n.endswith(('sora','tenkyu')) or n in ['sky','yuugure']),None)
  if j in [4,9,19]:a['water']=[db['stages'][2]['tex'][15],{4:-2,9:51,19:27}[j]]
(out/'index.json').write_text(json.dumps(db,separators=(',',':')))

