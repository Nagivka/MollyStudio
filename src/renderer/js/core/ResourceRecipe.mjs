import {armorMaterials,isActor,sceneDetails} from './SceneEntity.mjs';

// Earlier versions could pose, dress and paint resource models. Those layers are
// ordinary bitmaps now, but their settings are validated and saved back so the
// project still opens in the version that made it.
export function normalizeRecipe(value){
    if(!value||typeof value.id!=='string'||value.id.length>140)return null;
    const clean={id:value.id,size:[64,128,256,512].includes(value.size)?value.size:128,pose:{}};
    for(const [key,min,max] of [['yaw',0,360],['pitch',-180,180],['brightness',20,180],['light',-180,180],['shadow',0,100],['glint',0,100]]){
        if(Number.isFinite(value[key]))clean[key]=Math.max(min,Math.min(max,value[key]));
    }
    for(const [bone,angles] of Object.entries(value.pose||{}).slice(0,256)){
        if(/^\/[a-z0-9_/]{1,180}$/i.test(bone)&&Array.isArray(angles)&&angles.length===3&&angles.every(n=>Number.isFinite(n)&&Math.abs(n)<=180))clean.pose[bone]=angles;
    }
    if(value.id==='studio:scene'){
        if(!Array.isArray(value.cells)||!value.cells.length||value.cells.length>512)return null;
        clean.cells=[];
        const occupied=new Set();
        for(const cell of value.cells){
            if(typeof cell?.id!=='string'||!/^(?:(?:block_render|entity_render|states):[a-z0-9_]{1,128}|transport:armor_stand)$/.test(cell.id))return null;
            const {id,x,y,z}=cell,key=[x,y,z].join(',');
            if(![x,y,z].every(n=>Number.isInteger(n)&&Math.abs(n)<=30000000)||occupied.has(key))return null;
            occupied.add(key);
            const yaw=Number.isFinite(cell.yaw)?((Math.round(cell.yaw)%360)+360)%360:0;
            clean.cells.push({id,x,y,z,...(yaw?{yaw}:{}),...(isActor(id)?sceneDetails(cell):{})});
        }
        clean.pitch=Math.max(-90,Math.min(90,clean.pitch??25));
        return clean;
    }
    if(armorMaterials.includes(value.armor))clean.armor=value.armor;
    if(typeof value.held==='string'&&value.held.length<120)clean.held=value.held;
    if(value.grip&&typeof value.grip==='object'){
        const vector=(v,limit)=>Array.from({length:3},(_,i)=>Number.isFinite(v?.[i])?Math.max(-limit,Math.min(limit,v[i])):0);
        const {size,shift,angles}=value.grip;
        clean.grip={size:Number.isFinite(size)?Math.max(10,Math.min(300,size)):100,shift:vector(shift,32),angles:vector(angles,180)};
    }
    if(typeof value.skin==='string'&&value.skin.length<40000&&/^data:image\/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABA/.test(value.skin))clean.skin=value.skin;
    return clean;
}
