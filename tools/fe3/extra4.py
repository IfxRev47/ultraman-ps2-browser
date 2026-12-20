from inspect4 import *
from pack import d
from PIL import Image
out=P('web/data')
from pom import Pom
def replace(a,files):
 a.update(tex=[],variants={},atlas=False);a.pop('body',None)
 for i,f in enumerate(files):
  pom=Pom(f)
  for j in range(len(pom.pals)):
   name=pom.save('v4_'+a['name']+'_'+str(i)+'_'+str(j),j)
   if j==0:a['tex'].append(name)
   a['variants'][str(i+j*256)]={'normal':name}
  if pom.pix.shape[0] in (768,192):a['atlas']=True;a['body']=i
actor={a['name']:a for a in db['actors']}
other={a['name']:a for a in db['other']}
for name,source in [('BAL_BAKUHA','BAL'),('GOMORA_SHIPPO','GOMO')]:
 for k in ['tex','variants','body']:other[name][k]=actor[source][k]
 other[name]['atlas']=True
for a in [actor['GB']]:
 f=Pom(P('assets/pom/player/gb/gbtex_ef.pom')).save('v4_GB_3_0')
 a['tex']=a['tex'][:3]+[f];a['variants']['3']={'normal':f}
for name,files in {
'L_MEDAMA':'misn/gankyutex','GIRA':'mag/giratex','GANSEKI':'rk/rk_3_ef','ACE_BREAD':'ace/ace_ken','COSF_BARIA':'cos/cos_ef_ba2','GANQ_TAINAI':'ganq/tainai_moyatex ganq/tainaitex','GANQ_TAINAI2':'ganq/tainai_moyatex2 ganq/tainaitex2','GATA_SHOKUSHU':'gata/gatatex2','LEO_BRE':'leo/leo_buki','SEV_EF1':'sev/sev_ef_eye','ZET_EF1':'zet/zeton_txt3','JACK_BUKI':'jack/jacktex1','JACK_CRO':'jack/jacktex1','JACK_DEF':'jack/jacktex1','JACK_RAN':'jack/jacktex1','JACK_SPA':'jack/jacktex1','GAIA_ENGUN':'gaia/fightertex','ASTRA_ENGUN':'astra/mac2tex','TARO_ENGUN':'taro/con1tex','ZET_ENGUN':'zet/zeton_txt3','GANQ_ENGUN':'ganq/ganq_enguntex'
}.items():
 replace(other[name],[P('assets/pom',('' if k.startswith('misn/') else 'player/')+k+'.pom') for k in files.split()])
for name,offset in [('00_12844000',0x1284c800),('00_12855000',0x1285f800)]:
 f=P('work',name+'.pom');f.write_bytes(d[offset:offset+0x8800]);replace(other[name],[f])
def remap(a,names):
 original=a['texnames'];old=a['tex'];v=a['variants']
 ids=[original.index(n) for n in names]+[i for i,k in enumerate(original) if k not in names]
 a.update(texnames=[original[i] for i in ids],tex=[old[i] for i in ids],variants={str(ids.index(int(k)%256)+(int(k)//256)*256):t for k,t in v.items()})
# The tower occupies slot 9. Both distant city strips have their own masks.
remap(db['stages'][8],'bbill01 bbill02 bill01 bill02 bill03 billyane enkei gareki mori tower towersit sky'.split())
bind={
84:'senri5',85:'senrisora',86:'gareki',87:'senri5',88:'misn/ungtex',89:'osakasora',90:'osaka5',91:'osaka5',
92:'senrisora',93:'koubeenkei',94:'pointer_tex',95:'pointer_tex',96:'raiton_tex',97:'raiton_tex',98:'koubesora',99:'koubeenkei',
100:'5enkei',101:'5tenkyu',102:'yuhi_cnt yuugure',104:'7enkei 7enkei2',105:'7tenkyu',106:'player/gaia/fightertex',107:'gustanku',108:'gustanku',109:'sora',
110:'sky sky2',111:'enkei',112:'enkei',113:'misn/pentex',114:'katosora',115:'katoku7',116:'enkei',117:'sky',118:'2sky',
119:'moon moon2',120:'sora',121:'sora',122:'moon',123:'sora',124:'ring zmoon zmoon1',125:'aurora',126:'sora',127:'17tenkyu',128:'17katoku2',
129:'misn/mat2tex',130:'18tenkyu',131:'katoku2',132:'misn/ex_j_btex',133:'19tenkyu',134:'girimonsora',135:'nansora',136:'nanenkei',137:'22tenkyu',138:'srcsora',139:'enkei'}
for i,n in bind.items():
 a=db['other'][i];names=n.split()
 if '/' in n:
  replace(a,[P('assets/pom',n+'.pom')]);a['texnames']=[P(n).name]
 else:remap(a,names)
for a in db['other']:
 a.pop('sky',None);a.pop('water',None)
for j,ids in {1:[87],2:[90,91],3:[93],4:[99],5:[100],7:[104],10:[115],11:[116],12:[119],13:[122],14:[124],15:[125],17:[128],18:[131],21:[136],23:[139]}.items():
 db['stages'][j-1]['backdrop']=[db['other'][i]['id'] for i in ids]
(out/'index.json').write_text(json.dumps(db,separators=(',',':')))
