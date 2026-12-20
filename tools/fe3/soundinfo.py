from pack import *
from pathlib import Path as P
import numpy as np,json
b=P('work/slps.elf').read_bytes()
banks=[m.start() for m in re.finditer(b'pBAV',d) if m.start()%2048==0]
names=[b[i:i+32].split(b'\0')[0].decode() for i in [u(b,0x1b46c0+j*4)-0x1ff000 for j in range(787)]]
cmd=[s.unpack_from('<BBH',b,0x1b3a70+4*j) for j in range(787)]
def counts(p):return tuple(d[p+32+j*16] for j in range(s.unpack_from('<H',d,p+18)[0]))
if __name__=='__main__':
 print(names[-8:])
 for i in range(140):
  hits=[(t,p) for t,p,k in cmd if k==i];cnt=tuple(max([t+1 for t,p in hits if p==j]+[0]) for j in range(max([p for t,p in hits]+[-1])+1))
  if not hits:continue
  ids=[j for j,p in enumerate(banks) if counts(p)==cnt]
  if len(hits)>3 or i>=116:print(i,len(hits),cnt,ids[:6],names[next(j for j,q in enumerate(cmd) if q[2]==i)])
 print('special',[(i,counts(p))for i,p in enumerate(banks) if len(counts(p))>=5])
 for f in [b,P('work/f3.bin').open('rb')]:
  if f!=b:f=mmap.mmap(f.fileno(),0,access=mmap.ACCESS_READ)
  print([hex(m.start())for m in re.finditer(b'pBAV',f)][:16])

