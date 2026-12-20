import re,struct as s,mmap,collections
f=open('f1.bin','rb');d=mmap.mmap(f.fileno(),0,access=mmap.ACCESS_READ)
u=lambda b,i=0:s.unpack_from('<I',b,i)[0]
packs=[m.start() for m in re.finditer(b'FUM\0',d) if m.start()%2048==0]
def entries(p):
 for i in range(u(d,p+4)):
  j=p+8+i*128
  name=d[j:j+116].split(b'\0')[0].decode('cp932');o,l,n=s.unpack_from('<III',d,j+116)
  yield name,d[p+o:p+o+n]
if __name__=='__main__':
 for p in (packs[1],packs[56]):
  for k,b in list(entries(p))[:25]: print(k,len(b),b[:20].hex())
def unpack(b):
 if b[:3]!=b'DFS':return b
 n=u(b,4);a=bytearray(4096);i=12
 while len(a)<n+4096:
  t=b[i];i+=1
  for j in range(8):
   if t>>j&1:a.append(b[i]);i+=1
   else:
    x,y=b[i:i+2];i+=2
    dist=(len(a)-18-x-((y&240)<<4))%4096 or 4096
    for _ in range((y&15)+3):a.append(a[-dist])
   if len(a)>=n+4096:break
 assert len(a)==n+4096
 return bytes(a[4096:])
