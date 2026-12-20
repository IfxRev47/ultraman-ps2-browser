from pathlib import Path
import struct, math, collections, json
import numpy as np
b=Path("work/iso/YUMFILE.BIN").read_bytes();subs=[struct.unpack_from("<III",b,0x2d00+i*12) for i in range(6980)]
def a16(x): return (x+15)//16*16
def parse_mdl(idx,debug=False):
 o,sz,_=subs[idx];d=b[o:o+sz]
 total=struct.unpack_from("<I",d,4)[0]; nmat=struct.unpack_from("<h",d,12)[0]; nbone=struct.unpack_from("<h",d,14)[0]
 boneoff=struct.unpack_from("<I",d,20)[0]; matbase=struct.unpack_from("<I",d,16)[0]
 mtable=[]
 for i in range(nmat):
  v=struct.unpack_from("<8I",d,matbase+i*32); mtable.append(v)
 bl=[]
 for i in range(nbone):
  p=boneoff+i*64
  rot=struct.unpack_from("<3f",d,p); pos=struct.unpack_from("<3f",d,p+16); scale=struct.unpack_from("<3f",d,p+32)
  flags,parent,sib,idb,pad,pad2,ptr=struct.unpack_from("<HHHHHHI",d,p+48)
  if parent==65535: parent=-1
  bl.append(dict(rot=rot,pos=pos,scale=scale,flags=flags,parent=parent,sibling=sib,id=idb,ptr=ptr))
 def mat_bone(bo):
  rx,ry,rz=bo["rot"]; sx,sy,sz=bo["scale"]; px,py,pz=bo["pos"]
  cx,sxr=math.cos(rx),math.sin(rx); cy,syr=math.cos(ry),math.sin(ry); cz,szr=math.cos(rz),math.sin(rz)
  Rx=np.array([[1,0,0],[0,cx,-sxr],[0,sxr,cx]]);Ry=np.array([[cy,0,syr],[0,1,0],[-syr,0,cy]]);Rz=np.array([[cz,-szr,0],[szr,cz,0],[0,0,1]])
  R=Rz@Ry@Rx;M=np.eye(4);M[:3,:3]=R@np.diag([sx,sy,sz]);M[:3,3]=(px,py,pz);return M
 local=[mat_bone(x) for x in bl]; world=[None]*nbone
 def wm(i):
  if world[i] is None: world[i]=local[i] if bl[i]["parent"]<0 else wm(bl[i]["parent"])@local[i]
  return world[i]
 for i in range(nbone):wm(i)
 ptrs=[x["ptr"] for x in bl]; outmeshes=[];errors=[]
 for bi,bo in enumerate(bl):
  s=bo["ptr"]; e=ptrs[bi+1] if bi+1<nbone else sz
  if s<boneoff or s>sz or e<s: errors.append((bi,"bad ptr",s,e));continue
  if e<=s: continue
  seg=d[s:e]
  if len(seg)<48: errors.append((bi,"short")); continue
  h=struct.unpack_from("<12I",seg,0);low=h[7]&65535;high=h[7]>>16
  if h[0]!=len(seg): errors.append((bi,"lenmismatch",h[0],len(seg)))
  p=32; A=np.frombuffer(seg,"<u2",low,p).tolist() if low else []; p=a16(p+2*low)
  B=np.frombuffer(seg,"<u2",high,p).tolist() if high else []; p=a16(p+2*high)
  pos0=p; npos=h[1]; pos=np.frombuffer(seg,"<f4",npos*4,pos0).reshape(-1,4)[:,:3].astype(np.float64); p=a16(pos0+16*npos)
  w0=p; weights=np.frombuffer(seg,"<f4",npos*high,w0).reshape(npos,high).astype(np.float64) if high else np.zeros((npos,0)); p=a16(w0+4*npos*high)
  n0=p; nrm=np.frombuffer(seg,"<f4",h[2]*4,n0).reshape(h[2],4)[:,:3].astype(np.float64) if h[2] else np.zeros((0,3)); p=a16(n0+16*h[2])
  c0=p; cols=np.frombuffer(seg,"B",h[3]*4,c0).reshape(h[3],4) if h[3] else np.zeros((0,4),dtype=np.uint8); p=a16(c0+4*h[3])
  u0=p; uv=np.frombuffer(seg,"<f4",h[4]*2,u0).reshape(h[4],2).astype(np.float64) if h[4] else np.zeros((0,2)); p=a16(u0+8*h[4])
  tail0=p
  # MDL positions are in the owning segment's local bind space.
  # The palette only supplies influences for subsequent animation.
  gp=pos@world[bi][:3,:3].T+world[bi][:3,3]
  p=tail0; verts=[]; tris=[]; prims=[]; skins=[]
  for pi in range(h[5]):
   if p+4>len(seg): errors.append((bi,"tail over",p,len(seg)));break
   mid,n=struct.unpack_from("<Hh",seg,p); p+=4
   if n<=0 or mid>=len(mtable): errors.append((bi,"bad head",mid,n,p-4));break
   typ=mtable[mid][0]; hasuv=typ in (0,1,2,4); hascol=typ in (4,9); hasnrm=typ in (1,2,6,7)
   raw=struct.unpack_from("<%dH"%(n*(hasuv+hascol+hasnrm+1)),seg,p)
   p=a16(p+2*len(raw)); base=len(verts); k=0; ok=True
   for vi in range(n):
    ui=raw[k] if hasuv else 0; k+=hasuv
    ci=raw[k] if hascol else 0; k+=hascol
    ni=raw[k] if hasnrm else 0; k+=hasnrm
    pidx=raw[k]; k+=1
    if pidx>=npos or (hasuv and ui>=len(uv)) or (hasnrm and ni>=len(nrm)) or (hascol and ci>=len(cols)):
     errors.append((bi,"bad idx",pi,mid,typ,n,vi,ui,ci,ni,pidx,len(uv),len(nrm),len(cols),len(gp)));ok=False;break
    v=[*gp[pidx], *(uv[ui] if hasuv else [0,0]), *(nrm[ni] if hasnrm else [0,0,0]), *(cols[ci] if hascol else [255,255,255,255])]
    verts.append(v)
    if high:
     sw=sorted([(float(weights[pidx,k]),int(B[k])) for k in range(high) if weights[pidx,k]>1e-5],reverse=True)[:4]; tot=sum(w for w,_ in sw) or 1.0; skins.append([[b,w/tot] for w,b in sw])
    else: skins.append([[bi,1.0]])
   if not ok: break
   for k in range(n-2): tris.append([base+k,base+k+1+(k%2),base+k+2-(k%2)])
   prims.append((pi,mid,typ,n))
  if p!=len(seg): errors.append((bi,"tail leftover",p,len(seg)))
  outmeshes.append(dict(bone=bi,verts=np.array(verts) if verts else np.zeros((0,12)),tris=tris,prims=prims,skins=skins,A=A,B=B,flags=bo["flags"],gp=gp))
 return dict(idx=idx,size=sz,mtable=mtable,bones=bl,world=world,meshes=outmeshes,errors=errors)
if __name__=="__main__":
 for idx in [40,101,168,199,1199,2204]:
  m=parse_mdl(idx);tv=sum(len(x["tris"]) for x in m["meshes"]);vv=sum(len(x["verts"]) for x in m["meshes"]);print("IDX",idx,"size",m["size"],"mats",len(m["mtable"]),"bones",len(m["bones"]),"meshes",len(m["meshes"]),"verts",vv,"tris",tv,"errors",m["errors"][:8])
  vs=[x["verts"][:,:3] for x in m["meshes"] if len(x["verts"])]
  if vs:
   allv=np.vstack(vs);print("  bbox",allv.min(0).round(2),allv.max(0).round(2),"mats",collections.Counter(p[1] for x in m["meshes"] for p in x["prims"]))



