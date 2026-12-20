from soundinfo import *
import math
out=P('web/audio');out.mkdir(exist_ok=True)
bankmap={k:(u(b,0x2305bc+32*k)-1776)//2 for k in range(140)}
actors={'UMN':'初代奥特曼','USV':'赛文','UJK':'杰克','UA':'艾斯','UTR':'泰罗','ULO':'雷欧','UZF':'佐菲','U80':'爱迪','UTG':'迪迦','UDN':'戴拿','UGA':'盖亚','UAG':'阿古茹','UCM':'高斯','UJT':'杰斯提斯','URG':'雷杰多','UAT':'阿斯特拉','MBL':'巴尔坦星人','MKJ':'金古桥','MBS':'贝蒙斯坦','MAK':'艾斯杀手','MTY':'泰兰特','MMG':'马格马星人','MGM':'哥莫拉','MZT':'杰顿','MDD':'达达','MGZ':'哥尔赞','MRQ':'雷丘巴斯','MGQ':'眼Q','MGV':'格洛卡主教','MLK':'雷德王','MGD':'古敦','MTT':'双尾怪','MBK':'巴克西姆','MET':'邪恶迪迦','ARB':'机器艾斯','MSV':'假赛文','MDN':'假戴拿','MKZ':'加坦杰厄','MSB':'圆盘生物'}
codes={0:'',1:'',2:'UZF',**{i:x for i,x in enumerate('MBL MKJ MBS MAK MTY MMG MGM MZT MDD'.split(),41)},**{i:x for i,x in enumerate('MGZ MRQ MGQ MGV MLK MGD MTT MBK MET ARB MSV MDN UAT MKZ MSB'.split(),85)}}
for lo,hi,code in [(3,9,'UMN'),(10,10,'USV'),(11,18,'UJK'),(19,26,'UA'),(27,31,'UTR'),(32,39,'ULO'),(40,40,'UZF'),(50,50,'U80'),(51,59,'UTG'),(60,66,'UDN'),(67,72,'UGA'),(73,74,'UAG'),(75,81,'UCM'),(82,83,'UJT'),(84,84,'URG')]:
 for k in range(lo,hi+1):codes[k]=code
def label(n,k):
 if k==0:
  if any(x in n for x in ['CANSEL','KETTEI','SELECT']):return '界面','菜单'
  if 'BAKU' in n or 'QUAKE' in n:return '环境','爆炸与震动'
  if 'NAGE' in n:return '战斗','投技'
  if 'DOWN' in n:return '战斗','倒地'
  if 'PUNCH' in n or 'KICK' in n or 'PK' in n:return '战斗','打击'
  if 'CYAKU' in n or 'JUMP' in n:return '战斗','跳跃与落地'
  if 'GUARD' in n or 'HANEKAE' in n:return '战斗','防御与反弹'
  return '战斗','通用'
 if n.startswith('SD_MAP'):return '界面','地图与选人'
 if n.startswith('SD_ST_') or k>=116:return '场景与剧情',('水面' if 'MIZU' in n else '冰雪' if 'ICE' in n else '火山' if 'KAZAN' in n else '关卡事件')
 if '_KOE_' in n:return '语音与吼声','受击候选' if n.endswith('D') else '角色发声'
 for a,t in [('TIMER','计时器'),('ASI','脚步'),('ENG','援护'),('GUARD','防御'),('DOWN','倒地'),('CHANGE','形态切换'),('BARIA','屏障'),('BEAM','光线'),('BLADE','光剑'),('HIT','命中'),('FLY','飞行'),('SHOT','射击'),('KICK','踢击'),('SD_H_','必杀技')]:
  if a in n:return '角色音效',t
 return '角色音效','招式与其他'
samples={};events=[];used=set()
for i,h in enumerate(banks):
 size=2080+512*len(counts(h));n=s.unpack_from('<H',d,h+22)[0]
 lengths=np.frombuffer(d,'<u2',n,h+size+2).astype(int)*8
 start=h-int((sum(lengths)+2047)//2048)*2048
 assert sum(lengths)==u(d,h+12)-size-512
 for j,l in enumerate(lengths,1):
  tag=f'B{i:03}_S{j:02}'
  samples[tag]={'offset':start,'bytes':int(l),'bank':i,'sample':j}
  start+=int(l)
for i,((t,p,k),name) in enumerate(zip(cmd,names)):
 idx=bankmap[k];h=banks[idx]
 assert u(b,0x214f98+16*u(b,0x2305b8+k*32))==h
 cat,sub=label(name,k);who=actors.get(codes.get(k,''),'通用')
 item=dict(id=i,name=name,group=cat,sub=sub,who=who,bank=k,physical=idx,program=p,tone=t)
 if p>=len(counts(h)) or t>=counts(h)[p]:
  item['note']='原始音色索引越界，无对应波形';events.append(item);continue
 z=h+2080+512*p+32*t;sample=s.unpack_from('<H',d,z+22)[0]
 tag=f'B{idx:03}_S{sample:02}';used.add(tag)
 item.update(samples[tag]);item.update(bank=k,source=tag,rate=round(44100*2**((d[z+6]-d[z+4])/12)),volume=d[z+2],path=f'{cat}/{who}/{i:03}_{name}.wav')
 events.append(item)
for tag,info in samples.items():
 if tag not in used:events.append(dict(**info,name=tag,group='未关联样本',sub='音库原声',who='未确定',source=tag,rate=22050,path='未关联样本/'+tag+'.wav'))
f=open('work/f3.bin','rb');m=mmap.mmap(f.fileno(),0,access=mmap.ACCESS_READ);r=np.frombuffer(m,'<u4').reshape(-1,512)
idx=np.where((r[:,1]==4096)&(r[:,5]==256)&(r[:,0]>0))[0]
for i,x in enumerate(idx):
 off=int(x)*2048;length=u(m,off+12)*8
 cat='背景音乐' if 3<=i<=30 else '演出与短曲' if i<54 else '影片音轨'
 sub='长曲候选' if cat=='背景音乐' else '片头与过场' if i<3 or 54<=i<56 else '关卡演出' if i<76 else '长篇演出'
 events.append(dict(id=i,group=cat,sub=sub,who='立体声',name=f'STR_{i:03}',offset=off+2048,bytes=length,stream=True,rate=44100,path=f'{cat}/STR_{i:03}.wav'))
print(len(samples),len(used),len(events),collections.Counter(x['group']for x in events));print([x for x in events if not x.get('path')])
P('work/audio4.json').write_text(json.dumps(events,ensure_ascii=False),encoding='utf8')
