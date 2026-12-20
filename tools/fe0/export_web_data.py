from pathlib import Path
import sys,json,struct,math,re,collections,time
import numpy as np
from actor_rigs import bindings, hidden_parts
ROOT=Path.cwd(); from decode_mdl import parse_mdl, subs, b
OUT=ROOT/"web/data"; (OUT/"actors").mkdir(parents=True,exist_ok=True); (OUT/"stages").mkdir(parents=True,exist_ok=True)
texmeta=json.loads((ROOT/"extracted/textures.json").read_text()); texlookup={(r["index"],r["palette"]):r for r in texmeta}; byidx=collections.defaultdict(list)
for r in texmeta:byidx[r["index"]].append(r)
for k in byidx:byidx[k].sort(key=lambda r:r["palette"])
man=json.loads((ROOT/"work/manifest.json").read_text()); pom_by_group=collections.defaultdict(list)
for r in man:
 if r["kind"]=="POM":pom_by_group[r["group"]].append(r["index"])
ACTOR_SCALE=0.9448; STAGE_SCALE=2.0
def finite(o):
 if isinstance(o,float): return o if math.isfinite(o) else 0.0
 if isinstance(o,list): return [finite(v) for v in o]
 if isinstance(o,dict): return {k:finite(v) for k,v in o.items()}
 return o

# ------------------ ANM parser ------------------
def parse_anm(idx):
 o,sz,_=subs[idx];d=b[o:o+sz];n=struct.unpack_from("<I",d,4)[0];offs=struct.unpack_from("<%dI"%n,d,8);recs=[]
 for ro in offs:
  rl=struct.unpack_from("<I",d,ro+4)[0];r=d[ro:ro+rl];frames=struct.unpack_from("<H",r,36)[0];ntr=struct.unpack_from("<H",r,38)[0];tracks={}
  for i in range(ntr):
   p=32+14*i;rs,re=struct.unpack_from("<HH",r,p+8);ps,pe=struct.unpack_from("<HH",r,p+12);ss,se=struct.unpack_from("<HH",r,p+16);tid=r[52+14*i]
   rot=[]
   for k in range(rs,re):
    x,y,z,t=struct.unpack_from("<4H",r,32+8*k);ax=x*math.pi/65536-math.pi/2;ay=y*math.pi/65536-math.pi/2;az=z*math.pi/65536-math.pi/2
    sx,cx=math.sin(ax),math.cos(ax);sy,cy=math.sin(ay),math.cos(ay);sz,cz=math.sin(az),math.cos(az)
    rot.append([t,round(sx*cy*cz-cx*sy*sz,6),round(sy*cz*cx+sx*cy*sz,6),round(cx*cy*sz-sx*sy*cz,6),round(cx*cy*cz+sx*sy*sz,6)])
   pos=[[round(t,3),round(x,4),round(y,4),round(z,4)] for x,y,z,t in (struct.unpack_from("<4f",r,32+8*k) for k in range(ps,pe,2))]
   scl=[[round(t,3),round(x,5),round(y,5),round(z,5)] for x,y,z,t in (struct.unpack_from("<4f",r,32+8*k) for k in range(ss,se,2))]
   tracks[tid]={"rot":rot,"pos":pos,"scl":scl}
  recs.append({"frames":frames,"tracks":tracks})
 return recs
# ------------------ math ------------------
def mat_to_quat(R):
 m00,m01,m02=R[0];m10,m11,m12=R[1];m20,m21,m22=R[2];tr=m00+m11+m22
 if tr>0:
  s=math.sqrt(tr+1)*2;w=.25*s;x=(m21-m12)/s;y=(m02-m20)/s;z=(m10-m01)/s
 elif m00>m11 and m00>m22:
  s=math.sqrt(1+m00-m11-m22)*2;w=(m21-m12)/s;x=.25*s;y=(m01+m10)/s;z=(m02+m20)/s
 elif m11>m22:
  s=math.sqrt(1+m11-m00-m22)*2;w=(m02-m20)/s;x=(m01+m10)/s;y=.25*s;z=(m12+m21)/s
 else:
  s=math.sqrt(1+m22-m00-m11)*2;w=(m10-m01)/s;x=(m02+m20)/s;y=(m12+m21)/s;z=.25*s
 return [x,y,z,w]
def rest_quat(bo):
 rx,ry,rz=bo["rot"];cx,sx=math.cos(rx),math.sin(rx);cy,sy=math.cos(ry),math.sin(ry);cz,sz=math.cos(rz),math.sin(rz)
 Rx=np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]]);Ry=np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]]);Rz=np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])
 return [round(float(v),7) for v in mat_to_quat(Rz@Ry@Rx)]
# ------------------ export model ------------------
def tex_pick(texcfg,slot,pal):
 if slot<0 or slot>=len(texcfg): return None
 idx=texcfg[slot]; rows=byidx.get(idx,[])
 if not rows:return None
 r=texlookup.get((idx,pal),rows[0] if pal>=len(rows) else rows[pal])
 return {"url":r["file"],"pom":r["pom"],"pomIndex":idx,"palette":r["palette"],"paletteName":r["palette_name"],"w":r["width"],"h":r["height"]}
def export_model(idx,key,label,texcfg,anim_idx,group,scale,kind,extra=None):
 m=parse_mdl(idx); S=scale; nb=len(m["bones"])
 bones=[]
 for bo in m["bones"]:
  bones.append({"parent":bo["parent"],"pos":[round(v*S,4) for v in bo["pos"]],"rot":rest_quat(bo),"scale":[round(v,5) for v in bo["scale"]],"flags":bo["flags"]})
 # material groups: one vertex buffer per material, triangles generated from each strip
 if kind=="actor":
  channel_map=bindings(key,bones)
  skip=hidden_parts(key)
  m["meshes"]=[a for a in m["meshes"] if a["bone"] not in skip and not all(m["mtable"][mid][0]==8 for mid in a["A"])]
 groups={}
 for mid in sorted(set(p[1] for mesh in m["meshes"] for p in mesh["prims"])):
  x=m["mtable"][mid];typ=x[0];slot=x[5] if x[5]<0x80000000 else -1;pal=x[6];tinfo=tex_pick(texcfg,slot,pal) if slot>=0 else None
  groups[str(mid)]={"mat":mid,"type":typ,"slot":slot,"palette":pal,"texture":tinfo["url"] if tinfo else None,"tex":tinfo,"pos":[],"uv":[],"col":[],"ib":[],"wt":[],"tri":[]}
 for mesh in m["meshes"]:
  off=0
  for pi,mid,typ,n in mesh["prims"]:
   g=groups[str(mid)];base=len(g["pos"])//3
   for k in range(n):
    v=mesh["verts"][off+k];g["pos"].extend([round(float(v[0])*S,4),round(float(v[1])*S,4),round(float(v[2])*S,4)]);g["uv"].extend([round(float(v[3]),5),round(1-float(v[4]),5)])
    g["col"].append([int(v[8]),int(v[9]),int(v[10]),int(v[11])] if typ in (4,9) else [255,255,255,255])
    skin=mesh["skins"][off+k];g["ib"].append([b for b,w in skin]+[-1]*(4-len(skin)));g["wt"].append([round(w,7) for b,w in skin]+[0.0]*(4-len(skin)))
   for k in range(n-2):
    a,b2,c2=k,k+1+(k%2),k+2-(k%2)
    g["tri"].extend([base+a,base+b2,base+c2])
   off+=n
 # materials list + used groups
 mats=[]
 for mid in sorted((int(k) for k in groups)):
  g=groups[str(mid)];x=m["mtable"][mid]
  # color fallback
  rgb=[(x[3]>>16)&255,(x[3]>>8)&255,x[3]&255];texd=g["tex"]
  unlit=g["type"] in (0,3,5,8,9)
  transparent=(not texd and g["type"] not in (6,7)) or g["type"]==4
  g.pop("count",None);g["color"]=rgb;g["materialId"]=mid
  if texd is None and g["type"]==8:g["fallback"]="#9fb2c4"
  mats.append(g)
 anims=[]
 if anim_idx is not None:
  try:
   for ri,rec in enumerate(parse_anm(anim_idx)):
    tracks=[];aux=[]
    for tid,tr in rec["tracks"].items():
     if tid not in channel_map:continue
     pos=[[t,round(x*S,4),round(y*S,4),round(z*S,4)] for t,x,y,z in tr["pos"]]
     # These two effect clips also use 77-82, outside the cape hierarchy.
     target=aux if key=='TEMPEROR' and tid>=77 and 81 in rec['tracks'] and 82 in rec['tracks'] else tracks
     target.append({"id":channel_map[tid],"channel":tid,"rot":tr["rot"],"pos":pos,"scl":tr["scl"]})
    if tracks:anims.append({"name":f"A{ri:03d}","frames":rec["frames"],"tracks":tracks,"aux":aux})
  except Exception: raise
 rawv=sum(len(g["pos"])//3 for g in mats)
 data={"id":key,"key":key,"label":label,"name":key.upper(),"kind":kind,"group":group,"sourceMdl":idx,"sourceMdlFile":man[idx]["file"],"sourceAnm":anim_idx,"unitScale":S,"bones":bones,"materials":mats,"animations":anims,"tris":sum(len(g["tri"])//3 for g in mats),"vertices":rawv}
 if extra:data.update(extra)
 return data
# ------------------ actor configs ------------------
# cfg tuple: key,label,mdl,anm,group,tex order (by stems -> indices resolved)
actors_cfg=[
 ("MAN","奥特曼",66,67,5,["mantex","mantex16","zz_ulcontex"]),
 ("ZOFFY","佐菲",101,102,6,["zoftex","zoftex16","zz_ulcontex"]),
 ("ACE","艾斯奥特曼",139,140,7,["acetex","acetex16","zz_ulcontex"]),
 ("SEV","赛文奥特曼",199,200,25,["sevtex","sevtex16","zz_ulcontex"]),
 ("JACK","杰克奥特曼",385,386,46,["jacktex","jacktex16","zz_ulcontex"]),
 ("TARO","泰罗奥特曼",650,651,86,["tarotex","tarotex16","zz_ulcontex"]),
 ("LEO","雷欧奥特曼",787,788,106,["leotex","leotex16","nuntex","zz_ulcontex"]),
 ("FATHER","奥特之父",1058,1059,146,["dadytex","dadytex16","areitex1"]),
 ("MEBIUS","梦比优斯奥特曼",1112,1113,164,["mebitex","mebitex16","zz_ulcontex"]),
 ("BALTAN","巴尔坦星人",1199,1200,183,["baltex","baltex16"]),
 ("ZETTON","泽顿",1250,1251,201,["zettex","zettex16"]),
 ("ELEKING","艾雷王",1354,1355,220,["eletex0","ele_ef"]),
 ("NACKLE","纳克尔星人",1441,67,239,["nacktex","nacktex16"]),
 ("BK","布莱克王",1440,1442,239,["bktex","bktex16"]),
 ("VAKISHIM","瓦基西姆",1536,1537,258,["vakitex","vakitex16"]),
 ("HIPPORIT","希波利特星人",1663,1664,278,["hipotex","hipotex16","hipo_capsule_tex"]),
 ("TEMPEROR","泰恩佩拉星人",1845,1846,299,["temptex","temptex16"]),
 ("BABARUE","巴巴尔星人",2077,2078,321,["babatex","babatex16"]),
 ("ZETTON_B","泽顿·特殊形态",1297,1299,202,["zettex","zettex16"]),
]
stem_to_group=collections.defaultdict(dict)
for gi,poms in pom_by_group.items():
 for idx in poms:
  rows=byidx.get(idx,[])
  if not rows:continue
  stem=(rows[0]["palette_name"] or rows[0]["pom"]).lower(); stem=re.sub(r"\.(pom|po|act|ac)$","",stem)
  if stem not in stem_to_group[gi]:stem_to_group[gi][stem]=idx
  # also normalized from pom field
  pf=rows[0]["pom"].lower();
  if pf and pf not in stem_to_group[gi]:stem_to_group[gi][pf]=idx
def resolve(gi,stems):
 out=[];d=stem_to_group[gi]
 for st in stems:
  k=st.lower();idx=d.get(k)
  if idx is None:
   # match prefix/contains
   for kk,v in d.items():
    if kk.startswith(k) or k.startswith(kk):idx=v;break
  if idx is not None and idx not in out:out.append(idx)
 return out
index={"meta":{"title":"奥特曼格斗进化0 · 模型场景动作资产库","disc":"ULJS00069","scaleActor":ACTOR_SCALE,"scaleStage":STAGE_SCALE,"reference":"奥特曼格斗进化3 (PS2)","axes":"Y-up, 1 unit = reference display unit"},"actors":[],"stages":[],"other":[],"audio":{}}
for key,label,mdl,anm,gi,stems in actors_cfg:
 texcfg=resolve(gi,stems) if stems else []
 # The 2x2 driver palettes are not model slots. Keep atlas, light, prop and cuff in draw order.
 if any(byidx[j][0]['width']==2 for j in texcfg):raise ValueError((key,texcfg))
 print(key,texcfg,flush=True)

 try:data=export_model(mdl,key,label,texcfg,anm,gi,ACTOR_SCALE,"actor")
 except Exception: raise
 (OUT/"actors"/(key+".json")).write_text(json.dumps(finite(data),separators=(",",":")),encoding="utf-8")
 rows=[r for r in texmeta if r["index"] in texcfg and r["palette"]==0]
 index["actors"].append({"kind":data["kind"],"key":key,"name":key,"label":label,"group":gi,"mdl":mdl,"anm":anm,"tris":data["tris"],"verts":data["vertices"],"bones":len(data["bones"]),"clips":len(data["animations"]),"tex":rows[0]["file"] if rows else None,"texs":[{"index":r["index"],"stem":r["pom"],"file":r["file"],"w":r["width"],"h":r["height"]} for r in rows],"data":"data/actors/"+key+".json"})
 print("actor",key,"texcfg",texcfg,"tris",data["tris"],"verts",data["vertices"],"clips",len(data["animations"]),flush=True)
# ------------------ stages ------------------
stage_names=["01D","01T","01N","02D","02T","02N","03D","03T","03N","04D","04T","04N","05D","05T","05N","06","07","08D","08T","08N"]
for si,gi in enumerate(range(341,361)):
 mdl=next(r["index"] for r in man if r["group"]==gi and r["kind"]=="MDL");texcfg=pom_by_group[gi][:];key=f"S{si+1:02d}_{stage_names[si]}"
 try:data=export_model(mdl,key,f"场景 {stage_names[si]}",texcfg,None,gi,STAGE_SCALE,"stage")
 except Exception: raise
 (OUT/"stages"/(key+".json")).write_text(json.dumps(finite(data),separators=(",",":")),encoding="utf-8")
 rows=[texmeta[0:0]];prim=[]
 for idx in texcfg:
  rows0=byidx.get(idx,[])
  if rows0:prim.append({"index":idx,"stem":rows0[0]["pom"],"file":rows0[0]["file"],"w":rows0[0]["width"],"h":rows0[0]["height"],"palettes":len(rows0)})
 index["stages"].append({"kind":data["kind"],"key":key,"name":key,"label":f"场景 {stage_names[si]}","code":stage_names[si],"group":gi,"mdl":mdl,"tris":data["tris"],"verts":data["vertices"],"bones":len(data["bones"]),"tex":prim[0]["file"] if prim else None,"texs":prim,"data":"data/stages/"+key+".json"})
 print("stage",key,"tris",data["tris"],"verts",data["vertices"],"bones",len(data["bones"]),flush=True)
(OUT/"index.json").write_text(json.dumps(index,separators=(",",":")),encoding="utf-8")
print("DONE")




