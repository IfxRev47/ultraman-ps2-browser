"""Pack a versioned R2 release. Run from repo, output outside docs."""
from cloud_manifest import assets,root
from pathlib import Path
import os,hashlib,json,sys
out=Path(sys.argv[1]).resolve()
if out==root or root in out.parents:raise ValueError('Choose a directory outside the repository')
out.mkdir(exist_ok=True,parents=True)
manifest={}
def flush(game,buf,items):
    if not items:return
    path=game+'/'+hashlib.sha256(buf).hexdigest()[:24]+'.pack'
    file=out/path
    file.parent.mkdir(exist_ok=True)
    file.write_bytes(buf)
    for key,start,n in items:
        manifest.setdefault(game,{})[key]=[path,start,n]
def build():
    active=None
    buf=bytearray()
    items=[]
    for key,file in assets():
        game=key.split('/')[0]
        if active!=game or len(buf)+file.stat().st_size>32*1024*1024:
            flush(active,buf,items)
            active=game;items=[];buf=bytearray()
        body=file.read_bytes()
        if not body:raise ValueError(key)
        items.append((key,len(buf),len(body)))
        buf.extend(body)
    flush(active,buf,items)
    for game,entries in manifest.items():
        path=out/game/'manifest.json'
        path.write_text(json.dumps(entries,ensure_ascii=False,separators=(',',':')),'utf8')
        print(game,len(entries),len(set(e[0] for e in entries.values())),path.stat().st_size)
if __name__=='__main__':build()
