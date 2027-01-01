"""Build the offline library after ExportMinecraftRegistry and generate-complete-catalog.py."""
import runpy
from pathlib import Path
from PIL import ImageChops
globals().update({k:v for k,v in runpy.run_path('scripts/generate-complete-catalog.py').items() if not k.startswith('_')})
dest=root/'assets/library'
dest.mkdir(exist_ok=True)
library=[]
def pack(x):
    return json.dumps(x,ensure_ascii=False,separators=(',',':'))
def add(cat,k,im,name,enName=None,mid=None):
    if not im.getbbox(): return
    if cat=='variants':
        words=dict(baby='детёныш',cold='холодный',warm='тёплый',black='чёрный',brown='коричневый',white='белый',
                   snowy='снежный',snow='снег',angry='злой',tame='ручной',red='рыжий',gray='серый',plains='равнины',
                   desert='пустыня',jungle='джунгли',swamp='болото',savanna='саванна',taiga='тайга')
        name=' '.join(words.get(w,w) for w in name.split())
    file=cat+'_'+k+'.png'
    im.save(dest/file,optimize=True)
    library.append(dict(id=cat+':'+k,category=cat,file=file,folder='library',name=name,en=enName or k.replace('_',' ').title(),minecraftId=mid or k))
def valid(m):
    return (out/'mesh'/(m+'.json')).exists()
def variant(m,k,pairs,label=''):
    key=m+'_'+k
    name=ru.get('entity.minecraft.'+m,m)+' · '+(label or k.replace('_',' '))
    add('variants',key,mesh(*pairs),name,mid=m)
skins.update(cow='cow/cow_temperate',chicken='chicken/chicken_temperate',pig='pig/pig_temperate',magma_cube='slime/magmacube')
extras.update(villager=('villager-main','villager/type/plains'),enderman=('enderman-main','enderman/enderman_eyes'),
              slime=('slime-outer','slime/slime'),drowned=('drowned-outer','zombie/drowned_outer_layer'),
              spider=('spider-main','spider/spider_eyes'),cave_spider=('cave_spider-main','spider/spider_eyes'))
extras.update(warden=('warden-bioluminescent','warden/warden_bioluminescent_layer'),
              frostbite=('frostbite-outer','zombie/frostbite_outer_layer'),
              creaking=('creaking-main','creaking/creaking_eyes'),
              copper_golem=('copper_golem-main','copper_golem/copper_golem_eyes'))
for m in mobs:
    model=models.get(m,m)
    pairs=[(model+'-main',skins[m])]
    if m in extras and valid(extras[m][0]): pairs.append(extras[m])
    if m=='warden':pairs.append(('warden-heart','warden/warden_heart'))
    if m in ('warden','frostbite','creaking','copper_golem','cave_spider'):
        mesh(*pairs).save(root/'assets/entities_minecraft'/(m+'.png'),optimize=True)
    baby=model+'_baby-main'
    if valid(baby):
        t=skins[m]+'_baby'
        if t not in tex:t=skins[m]
        variant(m,'baby',[(baby,t)]+([('sheep_baby-wool','sheep/sheep_wool_baby')] if m=='sheep' else []),'Детёныш')
    if m not in 'cat wolf horse cow chicken pig panda frog axolotl llama mooshroom rabbit parrot fox bee shulker'.split():continue
    for t in sorted(tex):
        if not t.startswith(skins[m].split('/')[0]+'/') or t==skins[m] or t==skins[m]+'_baby':continue
        n=t.split('/')[-1]
        if not n.startswith(m+'_') or any(x in n for x in ['armor','markings','collar','skeleton','zombie','spit','stinger']):continue
        a=m+('_baby' if n.endswith('_baby') else '')
        for climate in ('cold','warm'):
            if climate in n and valid(climate+'_'+a+'-main'):a=climate+'_'+a
        if valid(a+'-main'):variant(m,n[len(m)+1:],[(a+'-main',t)])
for m in ('strider','wither','zombie_nautilus','copper_golem','iron_golem'):
    for t in sorted(tex):
        k=t.split('/')[-1]
        if not k.startswith(m+'_') or 'eyes' in k or k.endswith('_baby') or 'armor' in k:continue
        model=k if valid(k+'-main') else m
        pairs=[(model+'-main',t)]
        if m=='iron_golem':pairs.insert(0,('iron_golem-main',skins[m]))
        variant(m,k[len(m)+1:],pairs)
for size in ('small','medium'):
    variant('pufferfish',size,[('pufferfish_'+size+'-main','fish/pufferfish')])
for size,letter in [('small','a'),('large','b')]:
    for i in range(1,7):
        variant('tropical_fish',size+'_'+str(i),[('tropical_fish_'+size+'-main','fish/tropical_'+letter),('tropical_fish_'+size+'-pattern','fish/tropical_'+letter+'_pattern_'+str(i))])
for color,hexcode in colors.items():
    from PIL import ImageColor
    im=texture('sheep/sheep_wool')
    wool=ImageChops.multiply(im,Image.new('RGBA',im.size,ImageColor.getrgb('#'+hexcode)+(255,)))
    pairs=[('sheep-main','sheep/sheep'),('sheep-wool','sheep/sheep_wool')]
    key='sheep_'+color
    add('variants',key,mesh(*pairs,overrides={'sheep/sheep_wool':wool}),'Овца · '+ru.get('color.minecraft.'+color,color),mid='sheep')
for m in ['villager','zombie_villager']:
    for biome in sorted(t for t in tex if t.startswith(m+'/type/')):
        for job in ['']+sorted(t for t in tex if t.startswith(m+'/profession/')):
            k=biome.split('/')[-1]; j=job.split('/')[-1]
            variant(m,k+('_'+j if j else ''),[(m+'-main',t) for t in [skins[m],biome,job] if t],ru.get('entity.minecraft.villager.'+j,j)+' '+k)
for t in sorted(tex):
    if t.startswith('horse/horse_markings_') and not t.endswith('_baby'):
        for color in ['white','creamy','chestnut','brown','black','gray','darkbrown']:
            variant('horse',color+'_'+t.split('markings_')[1],[('horse-main','horse/horse_'+color),('horse-main',t)])
transport=dict(armor_stand='armorstand/armorstand',minecart='minecart/minecart',arrow='projectiles/arrow',end_crystal='end_crystal/end_crystal',player='player/wide/steve')
for t in tex:
    if t.startswith(('boat/','chest_boat/')):transport[t.replace('/','_')]=t
for m,t in sorted(transport.items()):
    pairs=[(m+'-main',t)]
    name='_'.join(m.split('_')[-1:]+m.split('_')[:-1]) if 'boat_' in m else m
    add('transport',m,mesh(*pairs),ru.get('entity.minecraft.'+name,ru.get('item.minecraft.'+name,name)),mid=name)
for p in sorted((texdir/'player/slim').glob('*.png')):
    pairs=[('player_slim-main','player/slim/'+p.stem)]
    variant('player',p.stem,pairs,p.stem.title())
for typ,folder in [('weather','environment'),('hud','gui/sprites/hud'),('hud','gui/container')]:
    for p in sorted((base/'textures'/folder).rglob('*.png')):
        k=p.relative_to(base/'textures').with_suffix('').as_posix().replace('/','_')
        im=Image.open(p).convert('RGBA')
        if max(im.size)>2048:continue
        label=p.stem.replace('_',' ')
        words=dict(sun='Солнце',moon='Луна',clouds='Облака',rain='Дождь',snow='Снег',food='Голод',experience='Опыт',armor='Броня',inventory='Инвентарь',hotbar='Хотбар',explosion='Взрыв',enchanted='Зачарование',flame='Пламя')
        add(typ,k,im,('Сердце ' if 'heart' in k else '')+' '.join(words.get(w,w) for w in label.split()),label)
assert len(set(i['id'] for i in library))==len(library)
(root/'js/utils/MinecraftLibrary.js').write_text('export const library = '+pack(library)+';\n',encoding='utf8')
print(len(library))
