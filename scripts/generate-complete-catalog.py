"""Extend the base catalogs after running both vanilla generators.
Run ExportMinecraftRegistry in .test-output/mc264 with the client classpath,
redirect stdout to models.log and supply ru.json there. Pass assets/minecraft as argv[1].
"""
from pathlib import Path as P
import sys,json,runpy,hashlib,math
from PIL import Image,ImageDraw
sys.stdout.reconfigure(encoding='utf8')
base=P(sys.argv[1]); texdir=base/'textures/entity'; out=P('.test-output/mc264')
tex=[p.relative_to(texdir).as_posix()[:-4] for p in texdir.rglob('*.png')]
mobs=sorted(l.split()[1] for l in (out/'models.log').read_text().splitlines() if l.startswith('MOB '))

root=P('src/renderer')
ru=json.loads((out/'ru.json').read_bytes())
en=json.loads((base/'lang/en_us.json').read_bytes())
render=runpy.run_path('scripts/generate-minecraft-entities.py')['render']
renderer=runpy.run_path('scripts/generate-minecraft-resources.py')['Renderer'](base.parent.parent)
def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def catalog(kind):
    folder='entities_minecraft' if kind=='entity' else 'blocks_minecraft'
    dest=root/'assets'/folder
    path=root/'js/utils'/('Minecraft'+folder.split('_')[0].title()+'.js')
    header,data=path.read_text(encoding='utf8').split(' = ',1)
    items={i['minecraftId']:i for i in json.loads(data.strip().rstrip(';'))}
    manifest=dest/'manifest.json'
    meta=json.loads(manifest.read_bytes())
    def add(key,img):
        assert img.getbbox() and img.mode=='RGBA',key
        filename=key+'.png'
        img.save(dest/filename,optimize=True)
        label=kind+'.minecraft.'+key
        if key.endswith('_wall_banner'):
            ru[label]=ru[label.replace('_wall_banner','_banner')]+' (настенный)'
        if label not in ru and 'item.minecraft.'+key in ru: label='item.minecraft.'+key
        name=en.get(label,key.replace('_',' ').title())
        if label not in ru: print('Check translation:',key)
        items[key]=dict(id=kind+'_render:'+key,minecraftId=key,file=filename,folder=folder,
                        name=ru.get(label,name),en=name,category=kind+'_renders')
    def save():
        meta['rendered']=len(items)
        path.write_text(header+' = '+json.dumps(list(items.values()),ensure_ascii=False,indent=2)+';\n',encoding='utf8')
        manifest.write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    return items,meta,add,save

def texture(name):
    file=texdir/(name+'.png')
    prefix='assets/' if 'mobTypes' in meta or 'pose' in meta else ''
    meta['sourceHashes'][prefix+'minecraft/textures/entity/'+name+'.png']=digest(file)
    return Image.open(file).convert('RGBA')

def mesh(*pairs, overrides=None):
    layers=[]
    for model,name in pairs:
        file=out/'mesh'/(model+'.json')
        faces=[f for f in json.loads(file.read_bytes()) if all(math.isfinite(x) for v in f['vertices'] for x in v)]
        if model=='chest-main':
            for face in faces:
                for v in [*face['vertices'],face['normal']]:
                    v[1],v[2]=-v[1],-v[2]
        meta.setdefault('meshHashes',{})[model]=digest(file)
        layers.append(dict(texture=name,faces=faces,opacity=1,emissive=name.endswith('_eyes')))
    return render(layers,lambda name: overrides[name] if overrides and name in overrides else texture(name))

items,meta,add,save=catalog('entity')
skins={t.split('/')[-1]:t for t in tex if not t.startswith(('banner/','shield/'))}
skins.update(axolotl='axolotl/axolotl_lucy',cat='cat/cat_tabby',elder_guardian='guardian/guardian_elder',
             ender_dragon='enderdragon/dragon',frog='frog/frog_temperate',giant='zombie/zombie',
             horse='horse/horse_brown',llama='llama/llama_creamy',mooshroom='cow/mooshroom_red',
             parrot='parrot/parrot_red_blue',polar_bear='bear/polarbear',rabbit='rabbit/rabbit_brown',
             skeleton_horse='horse/horse_skeleton',sulfur_cube='sulfur_cube/sulfur_cube_outer',
             tropical_fish='fish/tropical_b',zombie_horse='horse/horse_zombie',trader_llama='llama/llama_white')
models=dict(camel_husk='camel',pufferfish='pufferfish_big',tropical_fish='tropical_fish_large')
extras=dict(breeze=('breeze-wind','breeze/breeze_wind'),stray=('stray-outer','skeleton/stray_overlay'),bogged=('bogged-outer','skeleton/bogged_overlay'),sheep=('sheep-wool','sheep/sheep_wool'),ender_dragon=('ender_dragon-main','enderdragon/dragon_eyes'),
            sulfur_cube=('sulfur_cube-inner','sulfur_cube/sulfur_cube_inner'),
            trader_llama=('trader_llama-main','equipment/llama_body/trader_llama'),
            zombie_villager=('zombie_villager-main','zombie_villager/type/plains'))
if __name__=='__main__':
    for m in mobs:
        if m in items and models.get(m,m)+'-main' not in meta.get('meshHashes',{}): continue
        pairs=[(models.get(m,m)+'-main',skins[m])]
        if m in extras: pairs.append(extras[m])
        add(m,mesh(*pairs))
    assert set(items)==set(mobs)|{'ghast_shooting'}
    meta['mobTypes']=len(mobs)
    save()


def icon(path):
    return renderer.texture(path).resize((64,64),0)

def special(key, mesh=mesh):
    k=key.replace('_wall_', '_').removeprefix('waxed_')
    stage=next(('_'+s for s in ('exposed','weathered','oxidized') if k.startswith(s+'_')),'')
    if k.endswith('shulker_box'):
        color=k.removesuffix('shulker_box').strip('_')
        return mesh(('shulker_box-main','shulker/shulker'+('_'+color if color else '')))
    if k.endswith('chest'):
        return mesh(('chest-main','chest/'+dict(chest='normal',ender_chest='ender',trapped_chest='trapped').get(k,'copper'+stage)))
    if k.endswith('golem_statue'):
        return mesh(('copper_golem-main','copper_golem/copper_golem'+stage))
    if k.endswith(('_head','_skull')) and k!='piston_head':
        mob=k.rsplit('_',1)[0]
        return mesh((('dragon_skull' if mob=='dragon' else k)+'-main',
                     'player/wide/steve' if mob=='player' else skins['ender_dragon' if mob=='dragon' else mob]))
    if k=='bell':
        body=mesh(('bell-main','bell/bell_body')).resize((50,50),0)
        image=Image.new('RGBA',(64,64))
        image.alpha_composite(icon('block/oak_planks').crop((0,0,64,10)),(0,4))
        image.alpha_composite(body,(7,10))
        return image
    if k=='tripwire': return icon('item/string')
    if k=='conduit': return mesh(('conduit-shell','conduit/base'))
    if k=='decorated_pot':
        return mesh(('decorated_pot_base-main','decorated_pot/decorated_pot_base'),
                    ('decorated_pot_sides-main','decorated_pot/decorated_pot_side'))
    if k.endswith('_banner'):
        from PIL import ImageColor, ImageChops
        color=ImageColor.getrgb('#'+colors[k.removesuffix('_banner')])
        flag=ImageChops.multiply(texture('banner/base'),Image.new('RGBA',texture('banner/base').size,color+(255,)))
        model='wall_banner' if '_wall_' in key else 'standing_banner'
        return mesh((model+'-main','banner/banner_base'),(model+'-flag','banner/base'),overrides={'banner/base':flag})
    if k in ('water','bubble_column','lava'):
        if k=='lava': return icon('block/lava_still')
        from PIL import ImageChops
        im=ImageChops.multiply(icon('block/water_still'),Image.new('RGBA',(64,64),(63,118,228,210)))
        if k=='bubble_column':
            for x,y in [(12,32),(23,4),(38,39)]:
                im.alpha_composite(renderer.texture('particle/bubble').resize((16,16),0),(x,y))
        return im
    if k in ('end_portal','end_gateway'): return icon('entity/end_portal/end_portal')
    if k in ('air','void_air','cave_air'):
        im=Image.new('RGBA',(64,64))
        draw=ImageDraw.Draw(im)
        draw.rounded_rectangle((4,4,59,59),6,fill='#33445599',outline='white',width=2)
        draw.text((32,32),k.split('_')[0].upper(),anchor='mm',fill='white',font_size=15)
        return im
    if k=='moving_piston': return icon('block/piston_side')
    if k in ('barrier','structure_void','light'): return icon('item/'+('light_15' if k=='light' else k))
    if k.endswith('_door'): return icon('item/'+k)
    if k.endswith('rail'): return icon('block/'+k)
    if k=='redstone_wire': return icon('item/redstone')

colors=dict(zip('white orange magenta light_blue yellow lime pink gray light_gray cyan purple blue brown green red black'.split(),
                'F9FFFE F9801D C74EBD 3AB3DA FED83D 80C71F F38BAA 474F52 9D9D97 169C9C 8932B8 3C44AA 835432 5E7C16 B02E26 1D1D21'.split()))

if __name__=='__main__':
    items,meta,add,save=catalog('block')
    states={p.stem for p in (base/'blockstates').glob('*.json')}
    extra=sorted((states-items.keys())|set(meta.get('additionalBlocks',[])))
    meta['additionalBlocks']=extra
    for key in extra:
        image=special(key)
        if image is not None:
            if image.size!=(64,64):
                image.thumbnail((64,64),0)
                canvas=Image.new('RGBA',(64,64))
                canvas.alpha_composite(image,((64-image.width)//2,(64-image.height)//2))
                image=canvas
            add(key,image)
            continue
        data=json.loads(renderer.asset(key,'blockstates','.json')[1])
        variants=data.get('variants',{})
        options=list(variants.values()) or [v['apply'] for v in data.get('multipart',[])]
        if any(v.startswith('age=') or 'half=upper' in v for v in variants):
            options.reverse()
        img=Image.new('RGBA',(64,64))
        for opt in options:
            model=(opt[0] if isinstance(opt,list) else opt)['model']
            try:
                part=renderer.render(model,[dict(type='constant',value=0x91bd59)])
            except ValueError:
                continue
            img.alpha_composite(part)
            if variants and img.getbbox(): break
        if any('half=upper' in v for v in variants):
            lower=next((v for state,v in reversed(list(variants.items())) if 'half=lower' in state),None)
            if lower:
                bottom=renderer.render(lower['model'],[dict(type='constant',value=0x91bd59)])
                upper_box=img.getbbox()
                lower_box=bottom.getbbox()
                full=Image.new('RGBA',(64,128))
                full.alpha_composite(img.crop(upper_box),(upper_box[0],0))
                full.alpha_composite(bottom.crop(lower_box),(lower_box[0],upper_box[3]-upper_box[1]))
                img=full.crop(full.getbbox())
                img.thumbnail((64,64),0)
                full=Image.new('RGBA',(64,64))
                full.alpha_composite(img,((64-img.width)//2,(64-img.height)//2))
                img=full
        if not img.getbbox():
            raise ValueError(key)
        add(key,img)
    assert set(items)==states
    meta['sourceHashes']={k.removeprefix('assets/'):v for k,v in meta['sourceHashes'].items()}
    meta.update(skipped=[],renderFiles=len({v['file'] for v in items.values()}),
                limitations=['Representative static state, approximate lighting; special blocks use meshes or icons.',
                             'Air variants use labeled markers. No game shaders or animation.'])
    meta['sourceHashes'].update(renderer.sources)
    save()
