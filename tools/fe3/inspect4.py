import json,struct as s,collections,numpy as np
from pathlib import Path as P
db=json.loads(P('web/data/index.json').read_text())
def sections(z):
 u=lambda i:s.unpack_from('<I',z,i)[0]
 p=u(24)
 for i in range(u(40)):
  q=p+u(p+8);e=p+u(p)
  if q<e:
   a=np.frombuffer(z,'<i',44,q).astype(int)
   yield i,p,q,a
  p=e
def mats(z):
 for i,p,q,a in sections(z):
  r=q+a[9]*16;end=q+a[10]*16
  while r+64<=end:
   head=s.unpack_from('<32H',z,r);r+=64;uv=[]
   while r+16<=end:
    n=s.unpack_from('<I',z,r+8)[0]
    if not 3<=n<=1000 or r+16*(1+n)>end:break
    uv.extend(np.frombuffer(z,'f',n*4,r+16).reshape(-1,4)[:,:2]);r+=16*(1+n)
   if uv:yield head,uv
if __name__=='__main__':
 for k in ['BEM','MAN','TIGA','ZET','BAL','SEV','GOMO','GATA','DADA','01_f1b6800']:
  z=next(P('web/data').glob('*_'+k+'.mdl')).read_bytes();c=collections.defaultdict(list)
  for h,l in mats(z):c[tuple((i,n) for i,n in enumerate(h) if n)].extend(l)
  print(k,len(c))
  for h,l in list(c.items())[:10]: print(h,len(l),np.min(l,0).round(3),np.max(l,0).round(3))

