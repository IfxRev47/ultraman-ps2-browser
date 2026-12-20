from disc import read,files
from pathlib import Path
Path('work').mkdir(exist_ok=True)
for src,dest in [('/SLPS_254.41','work/slps.elf'),('/FILE1.BIN','f1.bin'),('/FILE3.BIN','work/f3.bin'),('/FILE4.BIN','work/index.bin')]:
 p,n=files[src]
 with open(dest,'wb') as f:
  for i in range(0,n,1048576):
   f.write(read(p+i,min(1048576,n-i)))
