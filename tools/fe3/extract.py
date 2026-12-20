from pack import *
from pathlib import Path
for p in packs:
 for k,b in entries(p):
  path=Path('assets')/re.sub(r'_([a-zA-Z0-9]+)\.ENC$',r'.\1',k)
  if Path('assets').resolve() not in path.resolve().parents:raise ValueError(k)
  if path.exists():continue
  path.parent.mkdir(parents=True,exist_ok=True)
  path.write_bytes(unpack(b))
