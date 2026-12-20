"""Run from the PSP output directory with work/iso/YUMFILE.BIN present."""
import struct,json
from pathlib import Path
b=Path('work/iso/YUMFILE.BIN').read_bytes()
assert b[:4]==b'YUM\0'
groups,count,base=struct.unpack_from('<III',b,8)
assert (groups,count,base)==(718,6980,32)
raw=Path('work/raw')
raw.mkdir(exist_ok=True)
rows=[]
for g in range(groups):
 off,size,n,start=struct.unpack_from('<4I',b,base+16*g)
 for slot in range(n):
  i=start+slot
  p,length,_=struct.unpack_from('<3I',b,0x2d00+12*i)
  assert i==len(rows) and p+length<=len(b)
  data=b[p:p+length]
  kind={b'\x89PNG':'PNG',b'RIFF':'WAV',b'pBAV':'pBAV',b'CMSP':'CMSP',b'POM\0':'POM',b'MDL\0':'MDL',b'ANM\0':'ANM',b'BOM\0':'BOM'}.get(data[:4],'BIN')
  file=f'g{g:03}_{slot:02}_{kind}_{i:04}.{kind.lower()}'
  (raw/file).write_bytes(data)
  rows.append(dict(file=file,group=g,slot=slot,index=i,offset=p,size=length,kind=kind,group_offset=off,group_size=size,group_count=n))
assert len(rows)==count
Path('work/manifest.json').write_text(json.dumps(rows),'utf8')
