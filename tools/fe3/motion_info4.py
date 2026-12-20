from soundinfo import *
from inspect4 import db
ix=P('work/index.bin').read_bytes()
def groups(k):
 rows=db['clips'][k];g=[]
 for i,r in enumerate(rows):
  h=r[0]//2048*2048
  if d[h:h+4]==b'ANM\0' and u(d,h+4)<1024 and u(d,h+8)+h==r[0]:
   g.append((i,u(d,h+4)))
 return g
def cams():
 for m in re.finditer(b'FUM\0',ix):
  p=m.start()
  for i in range(u(ix,p+4)):
   j=p+8+128*i;path=ix[j:j+116].split(b'\0')[0].decode();q=p+u(ix,j+116)
   if ix[q:q+4]==b'CMSP':yield path.split('/')[-1].lower(),round(s.unpack_from('<f',ix,q+4)[0]*60)
if __name__=='__main__':
 for k in ['man','sev','bem','tiga','gomo','gudo','dyna','eity','sb','gata','twin','robo','idyna']:
  g=groups(k);r=db['clips'][k];print(k,len(g),g[0],','.join(str(r[i+2][2]) if n>2 else '-' for i,n in g[1:42]))
 print('throws',[(a,b) for a,b in dict(cams()).items() if '_tw' in a and '_cam1' in a and a.split('_')[0] in ['man','sev','jack','ace','bem','gomo','tiga','dyna','gudo','leo','gaia']][:48])
