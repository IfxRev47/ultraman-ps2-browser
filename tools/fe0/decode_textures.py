from pathlib import Path
import struct, json, re, collections, numpy as np
from PIL import Image
ROOT=Path.cwd(); b=(ROOT/"work/iso/YUMFILE.BIN").read_bytes(); subs=[struct.unpack_from("<III",b,0x2d00+i*12) for i in range(6980)]; man=json.loads((ROOT/"work/manifest.json").read_text())
out=ROOT/"extracted/textures"; out.mkdir(parents=True,exist_ok=True); meta=[]
def a16(x): return (x+15)//16*16
def swiz(raw,w,h,nc):
    rb=w if nc==256 else w//2
    if rb<16: return raw[:rb*h]
    bxc=rb//16;byc=(h+7)//8;dst=bytearray(bxc*byc*128);pos=0
    for by in range(byc):
        for bx in range(bxc):
            for r in range(8):
                y=by*8+r
                if y<h: dst[y*rb+bx*16:y*rb+bx*16+16]=raw[pos:pos+16]
                pos+=16
    return bytes(dst[:rb*h])
def decode_pom(idx):
    # POM stores rows before columns. Unswizzle using the physical row stride.
    o,sz,_=subs[idx];d=b[o:o+sz]; h,w,t,z=struct.unpack_from("<4I",d,4); nc,k=struct.unpack_from("<HH",d,24)
    if nc not in (16,256): raise ValueError(f"bad nc {nc}")
    n=k+1; proff=64; pixoff=proff+n*nc*4; pixsz=int(w*h*(1 if nc==256 else .5)); raw=d[pixoff:pixoff+pixsz]
    if len(raw)<pixsz: raise ValueError(f"short pixels {len(raw)}<{pixsz}")
    trail=d[pixoff+pixsz:]; pal_imgs=[]; rows=[]
    for pi in range(n):
        pal=np.frombuffer(d,"B",nc*4,proff+pi*nc*4).reshape(nc,4).copy()  # PSP CLUT alpha is used as-is (verified against PPSSPP texture dumps)
        pal_imgs.append(pal)
        chunk=trail[pi*16:(pi+1)*16]; names=re.findall(rb"[A-Za-z0-9_./-]{2,}",chunk); rows.append(names[0].decode("ascii","replace") if names else "")
    return w,h,nc,n,raw,pal_imgs,rows
poms=[r for r in man if r["kind"]=="POM"]; failed=[]
for row in poms:
    idx=row["index"];gi=row["group"]
    try: w,h,nc,n,raw,pals,names=decode_pom(idx)
    except Exception as e: failed.append((idx,str(e))); continue
    pix=swiz(raw,w,h,nc)
    if nc==16:
        a=np.frombuffer(pix,"B",w*h//2,0); indices=np.stack([a&15,a>>4],1).flatten().reshape(h,w)
    else: indices=np.frombuffer(pix,"B",w*h,0).reshape(h,w)
    gd=out/f"g{gi:03d}"; gd.mkdir(exist_ok=True)
    stem=""
    for pi,pal in enumerate(pals):
        nm=names[pi]; st=re.sub(r"[^A-Za-z0-9_.-]","",nm).replace(".pom","").replace(".po","").strip("._-")[:24]
        if not stem and st: stem=st
        fn=f"pom{idx:04d}_p{pi}_{st or 'tex'}.png"; im=Image.fromarray(pal[indices]); im.save(gd/fn,compress_level=3)
        meta.append(dict(index=idx,group=gi,slot=row["slot"],pom=stem,width=w,height=h,ncolors=nc,palette=pi,palettes=n,palette_name=nm or stem,file=f"extracted/textures/g{gi:03d}/{fn}"))
(ROOT/"extracted/textures.json").write_text(json.dumps(meta,separators=(",",":")),encoding="utf-8")
print("texture images",len(meta),"poms",len(poms),"failed",failed[:5])
