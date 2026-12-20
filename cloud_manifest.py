"""Build a local upload list limited to browser assets, never entire working directories."""
from pathlib import Path
import os, json, collections, hashlib, sys
root=Path(__file__).resolve().parent
nexus=Path(os.getenv('NEXUS',root/'../library/nexus')).resolve()
psp=Path(os.getenv('FE0',root/'../../psp')).resolve()
fe3=Path(os.getenv('FE3',root/'../web')).resolve()
def assets():
    index=json.loads((nexus/'index.json').read_text('utf8'))
    for name in sorted({'index.json'}|{m['url'] for group in ('models','clips','textures','audio') for m in index[group]}):
        path=(nexus/name).resolve()
        if nexus not in path.parents or path.suffix.lower() not in ('.json','.wav','.png','.bmp') or not path.is_file():raise ValueError(name)
        yield 'nexus/data/'+path.relative_to(nexus).as_posix(),path
    for folder,key,types in [
        (fe3/'data','fe3/data','.png .mdl .anm .json .csv'),
        (fe3/'audio','fe3/audio','.wav .json .csv'),
        (psp/'web/data','fe0/data','.json'),
        (psp/'extracted/textures','fe0/extracted/textures','.png'),
        (psp/'extracted/audio','fe0/extracted/audio','.wav')]:
        if not folder.is_dir():raise FileNotFoundError(folder)
        for path in sorted(folder.rglob('*')):
            if path.is_file() and folder in path.resolve().parents and path.suffix.lower() in types.split():
                yield key+'/'+path.relative_to(folder).as_posix(),path
    for name in ('textures.json','audio.json'):
        yield 'fe0/extracted/'+name,psp/'extracted'/name
if __name__=='__main__':
    sizes=collections.Counter()
    entries={}
    for key,path in assets():
        if key in entries:raise ValueError(key)
        size=path.stat().st_size
        entries[key]=size
        sizes[key.split('/')[0]]+=size
    print(len(entries),sum(sizes.values()),dict(sizes))
    if len(sys.argv)>1:
        Path(sys.argv[1]).write_text(json.dumps(entries,ensure_ascii=False),'utf8')
