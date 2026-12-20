from motion_info4 import *
import csv,zipfile
order='man sev jack ace taro leo zof bal kj bem ak tai mag gomo zet dada eity tiga dyna gaia agul cos jus lege golz rei ganq gb rk gudo twin vaki evil robo dsev idyna astra'.split()
tw={k:[r[2]for r in db['clips']['man'][i+2:i+5]] for k,(i,n) in zip(order,groups('man')[1:])}
ranges=dict(zip(order,[(69,82),(69,73),(67,83),(67,79),(71,81),(67,69),(69,77),(70,75),(65,67),(68,74),(68,78),(65,67),(68,72),(64,74),(65,88),(71,81),(67,74),(78,83),(74,83),(75,84),(69,84),(79,81),(70,77),(67,75),(64,71),(64,81),(68,79),(64,66),(64,66),(64,66),None,(63,66),(70,81),(68,80),(70,80),(68,77),(67,69)]))
events=dict(cams());out={};stats=collections.Counter()
with open('web/data/actions.csv','w',encoding='utf-8-sig',newline='')as f,zipfile.ZipFile('FE3-分类动作.zip','w',compression=zipfile.ZIP_DEFLATED,compresslevel=2)as z:
 w=csv.writer(f);w.writerow(['动作库','编号','类别','细分','对手','帧数','轨数','初筛匹配','光盘偏移','依据'])
 for k,rows in db['clips'].items():
  g=groups(k);count=g[0][1];r=[a[2]for a in rows[:count]]
  tags=out[k]=[['其他','未定','','原始顺序']for a in rows]
  def tag(i,cat,name,why,who=''):tags[i]=[cat,name,who,why]
  h=next((i for i in range(count)if r[i:i+2]==[141,136]),{'ganq':117,'gb':103}.get(k))
  if h:
   for i in range(h-14,h+25):
    a=i-h
    if a in (21,22):cat,name='倒地','倒地静止'
    elif a>22:cat,name='起身','起身候选'
    elif a in range(-14,-10):cat,name='受击','倒地受击'
    elif a in (7,8):cat,name='受击','短反应候选'
    elif a<0 or a in [11,12,13,14,18,19]:cat,name='受击','站立受击'if a<0 else '受击位移'
    else:cat,name='击倒','击飞倒地'
    tag(i,cat,name,'推断 · 共用动作序列与根节点高度')
   lo,hi=ranges[k];own=tw[k]
   for i in range(lo,hi+1):
    t=r[i];cams_match=[m for m,v in events.items()if m.startswith(k+'_tw')and '_cam1' in m and abs(t-v)<=1]
    m=[j for j,v in enumerate(own)if abs(t-v)<=2]
    if cams_match or m:tag(i,'投技','投技 '+('/'.join(str(j+1)for j in m)or '变体'),','.join(cams_match)or '推断 · 与对手动作时长匹配')
    else:tag(i,'投技候选','变体待核','推断 · 投技序列内，时长未匹配')
   tag(0,'基础','待机','首条循环姿态推断')
  for j,(i,n) in enumerate(g[1:40],1):
   if n<5 or [rows[i][2],rows[i+1][2]]!=[81,122]:continue
   v=[rows[i+a][2] for a in [2,3,4]]
   op=order[j-1] if j<=37 else ''
   if k in ['golz','astra'] and j<=16:op=order[j]if j<16 else 'man'
   if op and sum(abs(x-y)<=2 for x,y in zip(tw[op],v))<2:
    matches=[o for o in order if sum(abs(x-y)<=2 for x,y in zip(tw[o],v))>=2]
    op=matches[0] if len(matches)==1 else ''
   if op=='twin':op=''
   for a in range(n):
    if op and 2<=a<=4 and abs(tw[op][a-2]-v[a-2])<=2:tag(i+a,'被投',f'被投 {a-1}','推断 · 对手包顺序与投技时长',op)
    else:tag(i+a,'配对待核','对手交互','相邻配对动作，类型未核实',op)
  if k=='sb':
   for a in range(3):tag(36+a,'被投',f'被投 {a+1}','推断 · 连续三段时长与雷欧一致','leo')
  if k=='twin':
   i,n=g[19]
   for a in range(3):tag(i+2+a,'被投',f'被投 {a+1}','推断 · 对手包与戴拿投技时长一致','dyna')
  if k=='leo':
   for i in (1,443):tag(i,'武器','双截棍','附加轨道 77 / 78')
  if k=='man':
   for i,name in [(30,'拳击'),(40,'踢击'),(41,'高踢'),(14,'防御姿势')]:tag(i,'基础',name,'预览姿势推断')
  data=P('web/data/'+k+'.anm').read_bytes()
  for i,(a,t)in enumerate(zip(rows,tags)):
   cat,sub,who,why=t;stats[cat]+=1;w.writerow([k,f'A{i:03}',cat,sub,who,a[2],a[3],a[4],hex(a[0]),why])
   off=a[1];size=u(data,off+4);assert 0<size<=len(data)-off
   z.writestr(f'{cat}/{k}/A{i:03}'+('_'+who if who else '')+'.anm',data[off:off+size])
 f.flush();z.write('web/data/actions.csv','actions.csv')
P('web/data/actions.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')),encoding='utf8')
print(stats,sum(stats.values()))
