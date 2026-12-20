import glob,ctypes as c,struct as s,functools
dll=c.CDLL('./build/Release/chdr.dll')
h=c.c_void_p()
assert dll.chd_open(glob.glob('*.chd')[0].encode(),1,None,c.byref(h))==0
@functools.lru_cache(512)
def block(i):
 b=c.create_string_buffer(19584)
 assert dll.chd_read(h,i,b)==0
 return b''.join(b.raw[j:j+2048] for j in range(0,19584,2448))
def read(p,n):
 return b''.join(block(i) for i in range(p//16384,(p+n+16383)//16384))[p%16384:][:n]
files={}
def walk(rec,path):
 p,n=s.unpack_from('<I4xI',rec,2)
 if rec[25]&2:
  d=read(p*2048,n);i=0
  while i<n:
   if not d[i]:i+=2048-i%2048;continue
   r=d[i:i+d[i]];i+=len(r)
   if r[33]>1:walk(r,path+'/'+r[33:33+r[32]].decode().split(';')[0])
 else:files[path]=(p*2048,n)
walk(read(32768,2048)[156:],'')
if __name__=='__main__':
 print(len(files))
 for k,(p,n) in list(files.items())[:40]:print(k,p,n,read(p,24))
