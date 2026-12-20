import struct as s,numpy as np
from PIL import Image
from pathlib import Path as P
out=P('web/data')
class Pom:
 def __init__(self,f):
  b=f.read_bytes();h,w,t=s.unpack_from('<III',b,4);n,k=s.unpack_from('<HH',b,24)
  hdr=64+(t>>16)*64
  self.pals=[]
  for x in range(k+1):
   start=hdr+x*(4*n+hdr-64)
   pal=np.frombuffer(b,'B',4*n,start).reshape(n,4).copy()
   pal[:,3]=np.minimum(255,pal[:,3].astype(int)*2)
   if n==256:
    i=np.arange(256);pal=pal[(i&231)|((i&8)<<1)|((i&16)>>1)]
   self.pals.append(pal)
  offset=hdr+(k+1)*(4*n+hdr-64)
  if n==16:
   a=np.frombuffer(b,'B',w*h//2,offset);a=np.stack((a&15,a>>4),1).flatten()
  elif n==256:a=np.frombuffer(b,'B',w*h,offset)
  else:raise ValueError((f,n))
  self.pix=a.reshape(h,w)
 def save(self,name,pal=0,colors=None,dim=False):
  x=(colors if colors is not None else self.pals[pal])[self.pix].copy()
  if dim:x[:,:,:3]=(x[:,:,:3]*.24).astype('B')
  Image.fromarray(x).save(out/(name+'.png'))
  return name+'.png'
