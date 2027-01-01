"""Decode every built-in icon, identify duplicate pixels and write visual contact sheets."""
import json,hashlib,sys
from pathlib import Path
from PIL import Image
root=Path('src/renderer')
out=Path('.test-output/resources')
out.mkdir(exist_ok=True,parents=True)
groups={}
edges=[]
small=[]
seen=set()
for source in ['Items','Blocks','Entities','Library']:
    raw=(root/'js/utils'/('Minecraft'+source+'.js')).read_text(encoding='utf8')
    items=json.JSONDecoder().raw_decode(raw.split('export const '+('library' if source=='Library' else 'MINECRAFT_'+source.upper())+' = ',1)[1].strip())[0]
    for i,item in enumerate(items):
        assert item['id'] not in seen,item['id']
        seen.add(item['id'])
        path=root/'assets'/item['folder']/item['file']
        with Image.open(path) as src:
            im=src.convert('RGBA')
        box=im.getbbox()
        assert box and im.width<=4096 and im.height<=4096,item['id']
        if item['category'] in ['entity_renders','block_renders','variants']:
            if min(box[:2])==0 or box[2]==im.width or box[3]==im.height:edges.append(item['id'])
            if sum(im.getchannel('A').histogram()[1:])<40:small.append(item['id'])
        fingerprint=hashlib.sha256(str(im.size).encode()+im.tobytes()).hexdigest()
        groups.setdefault(fingerprint,[]).append(item['id'])
        if i%600==0:sheet=Image.new('RGB',(1200,800),'#83878B')
        im.thumbnail((38,38),0)
        sheet.paste(im,(i%30*40+(40-im.width)//2,i%600//30*40+(40-im.height)//2),im)
        if i%600==599 or i==len(items)-1:sheet.save(out/(source+str(i//600)+'.png'))
duplicates=[g for g in groups.values() if len(g)>1]
report=dict(total=len(seen),duplicates=duplicates,touchEdge=edges,small=small)
(out/'audit.json').write_text(json.dumps(report,indent=2),encoding='utf8')
print(len(seen),len(duplicates),len(edges),small[:12])
