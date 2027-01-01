const latin='a b v g d e zh z i y k l m n o p r s t u f h ts ch sh sch - y - e yu ya'.split(' ');
const aliases={creeper:'крип крипак',diamond:'алмазик даймонд',crafting_table:'крафт верстак',tnt:'динамит взрывчатка',zombie:'зомбак',redstone:'редстоун редстоуновая пыль',ender_dragon:'дракон эндера',totem_of_undying:'тотем',gold:'голд',sword:'клинок',pickaxe:'кирочка',iron:'железо',enderman:'эндермен',chest:'сундук',skeleton:'скелет',wolf:'собака пес',cat:'кошка кот',elytra:'элитры крылья'};
const normalize=s=>s.toLowerCase().replaceAll('ё','е').replace(/[_:-]+/g,' ').trim();
const translit=s=>s.replace(/[а-я]/g,c=>latin[c.charCodeAt(0)-1072].replace('-',''));
export function indexResource(item){
    const key=item.minecraftId||item.id;
    const words=normalize([item.name,item.en,item.id,key,...Object.keys(aliases).filter(a=>key.includes(a)).map(a=>aliases[a])].join(' '));
    return {...item,_searchKey:words+' '+translit(words)};
}
function close(a,b){
    if(Math.abs(a.length-b.length)>1)return false;
    if(a.length>b.length)return close(b,a);
    let i=0;
    while(i<a.length&&a[i]===b[i])i++;
    return a.length===b.length?a.slice(i+1)===b.slice(i+1)||(a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2)):a.slice(i)===b.slice(i+1);
}
export function searchResources(items,query){
    if(!query)return items;
    const q=query.trim().toLowerCase();
    if(q.startsWith('minecraft:'))return items.filter(i=>(i.minecraftId||i.id)===q.slice(10));
    const words=normalize(q).split(/\s+/);
    const direct=items.filter(i=>words.every(w=>i._searchKey.includes(w)));
    return direct.length?direct:items.filter(i=>words.every(w=>i._searchKey.includes(w)||w.length>=4&&i._searchKey.split(' ').some(b=>close(w,b))));
}
const hostile=new Set('blaze bogged breeze cave_spider creeper drowned elder_guardian ender_dragon endermite evoker frostbite ghast giant guardian hoglin husk illusioner magma_cube parched phantom piglin_brute pillager ravager shulker silverfish skeleton slime spider stray vex vindicator warden witch wither wither_skeleton zoglin zombie zombie_villager'.split(' '));
const neutral=new Set('bee dolphin enderman goat iron_golem llama panda piglin polar_bear trader_llama wolf zombified_piglin'.split(' '));
export function inCategory(item,category){
    if(category===item.category||category==='all')return true;
    const k=item.minecraftId||item.id;
    if(item.category==='entity_renders')return category===(hostile.has(k.replace('_shooting',''))?'hostile':neutral.has(k)?'neutral':'peaceful');
    if(item.category!=='block_renders')return category==='transport'&&/(boat|minecart|snowball|arrow|raft)$/.test(k);
    const group=/piston|redstone|lever|button|hopper|rail|dropper|dispenser|observer|pressure_plate|repeater|comparator|sensor|target|daylight_detector|tripwire/.test(k)?'redstone':
        /banner|flower|potted|candle|lantern|torch|bed$|sign|carpet|coral|head|skull|sapling|bush|tulip|vines|fern|grass$|leaves|pot$|frame|rose/.test(k)?'decor':'building';
    return category===group;
}
