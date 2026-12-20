from pack import *
from pathlib import Path as P
import json
stage=P('assets/stages');stage.mkdir(exist_ok=True)
for i in range(0,len(d),2048):
 if d[i:i+4]==b'DFS\1' and d[i+13:i+17]==b'MDL\0' and i>=0xf1b5000:
  j=next((j for j,p in enumerate(packs[53:],1) if p>i),99)
  (stage/f'{j:02}_{i:x}.mdl').write_bytes(unpack(d[i:i+u(d,i+8)]))
 if d[i:i+4]==b'MDL\0':(stage/f'00_{i:x}.mdl').write_bytes(d[i:i+u(d,i+4)])
