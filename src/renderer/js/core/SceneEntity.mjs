export const armorMaterials=['iron','diamond','netherite','gold','chainmail','copper','leather'];
const slots=['boots','leggings','chestplate','helmet'];
const limbs={Head:'head',Body:'body',LeftArm:'left_arm',RightArm:'right_arm',LeftLeg:'left_leg',RightLeg:'right_leg'};
export const isActor=id=>id==='transport:armor_stand'||id.startsWith('entity_render:');
const degrees=v=>((v%360)+540)%360-180;

// Select only known slots and bone vectors. Never carry arbitrary NBT into a project.
export function sceneDetails(source){
    const gear={},pose={};
    for(const slot of slots){
        const material=source.gear?.[slot];
        if(armorMaterials.includes(material))gear[slot]=material;
    }
    for(const hand of ['right','left']){
        const id=source.gear?.[hand];
        if(typeof id==='string'&&/^[a-z0-9_]{1,128}$/.test(id))gear[hand]=id;
    }
    for(const limb of Object.values(limbs)){
        const angles=source.pose?.['/'+limb];
        if(Array.isArray(angles)&&angles.length===3&&angles.every(Number.isFinite))pose['/'+limb]=angles.map(degrees);
    }
    return {...(Object.keys(gear).length?{gear}:{}),...(Object.keys(pose).length?{pose}:{})};
}
