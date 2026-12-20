from pathlib import Path
import struct,json,hashlib,subprocess,concurrent.futures,os,re
ROOT=Path.cwd(); b=(ROOT/"work/iso/YUMFILE.BIN").read_bytes();subs=[struct.unpack_from("<III",b,0x2d00+i*12) for i in range(6980)]; man=json.loads((ROOT/"work/manifest.json").read_text()); rawmap={r["index"]:r for r in man}
VG=os.environ.get("VGMSTREAM","vgmstream-cli"); out=ROOT/"extracted/audio"; (out/"wav").mkdir(parents=True,exist_ok=True); (out/"vab").mkdir(parents=True,exist_ok=True)
def vgdecode(src,dst,stream=None):
 cmd=[VG]+(["-s",str(stream)] if stream is not None else [])+["-o",str(dst),str(src)]
 r=subprocess.run(cmd,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=120)
 return dst.exists() and dst.stat().st_size>44
seenwav={}; wavmeta=[]
for row in man:
 if row["kind"]!="WAV":continue
 idx=row["index"];o,sz,_=subs[idx];d=b[o:o+sz]
 if d[:4]!=b"RIFF":continue
 h=hashlib.sha1(d).hexdigest(); name=f"g{row['group']:03d}_wav{idx:04d}.wav"
 if h not in seenwav:
  path=out/"wav"/name; ok=vgdecode(ROOT/"work/raw"/rawmap[idx]["file"],path)
  seenwav[h]=(f"extracted/audio/wav/{name}" if ok else None)
 wavmeta.append({"group":row["group"],"index":idx,"file":seenwav[h],"seconds":None})
print("unique wav",len(seenwav),"decoded",sum(1 for v in seenwav.values() if v),flush=True)
banks={}; order=[]
for row in man:
 if row["kind"]!="pBAV":continue
 idx=row["index"];o,sz,_=subs[idx];d=b[o:o+sz];h=hashlib.sha1(d).hexdigest()
 if h not in banks:
  tc=struct.unpack_from("<H",d,20)[0];banks[h]={"group":row["group"],"index":idx,"streams":tc,"copies":[]};order.append(h)
 banks[h]["copies"].append({"group":row["group"],"index":idx})
vabmeta=[]
for bi,h in enumerate(order):
 be=banks[h];src=out/"vab"/f"bank{bi:02d}_g{be['group']:03d}_streams{be['streams']:02d}.vab";src.write_bytes((ROOT/"work/raw"/rawmap[be["index"]]["file"]).read_bytes())
 def run(s):
  dst=out/"vab"/f"bank{bi:02d}_s{s:02d}.wav";ok=vgdecode(src,dst,s);return s,ok,dst.stat().st_size if ok else 0
 with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex: res=list(ex.map(run,range(1,be["streams"]+1)))
 for s,ok,size in res:
  if ok:vabmeta.append({"bank":bi,"group":be["group"],"index":be["index"],"stream":s,"file":f"extracted/audio/vab/bank{bi:02d}_s{s:02d}.wav","bytes":size})
 src.unlink(missing_ok=True);print("bank",bi,"streams",len(res),"ok",sum(1 for x in res if x[1]),flush=True)
(ROOT/"extracted/audio.json").write_text(json.dumps({"wav":wavmeta,"vab":vabmeta,"banks":[dict(bank=bi,group=banks[h]["group"],index=banks[h]["index"],streams=banks[h]["streams"],copies=banks[h]["copies"]) for bi,h in enumerate(order)]},separators=(",",":")),encoding="utf-8")
print("wav entries",len(wavmeta),"unique",len(seenwav),"vab streams",len(vabmeta))
