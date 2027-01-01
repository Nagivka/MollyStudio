import {applyMask} from './RasterMask.js';
const BLEND_MODES = new Set([
    'source-over', 'source-in', 'source-out', 'source-atop', 'destination-over',
    'destination-in', 'destination-out', 'destination-atop', 'lighter', 'copy', 'xor',
    'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn',
    'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity'
]);

export function safeBlendMode(value) {
    return BLEND_MODES.has(value) ? value : 'source-over';
}

export function layerState(layer, byId) {
    let opacity = 1;
    let locked = false;
    const visited = new Set();
    for (let current = layer; current; current = byId.get(String(current.groupId))) {
        if (visited.has(current)) return { visible: false, opacity: 0, locked: true };
        visited.add(current);
        if (current.visible === false) return { visible: false, opacity: 0, locked: true };
        const value = current.opacity == null ? 1 : Number(current.opacity);
        opacity *= Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
        locked ||= Boolean(current.locked);
        if (current.groupId == null) break;
    }
    return { visible: opacity > 0, opacity, locked };
}

const groupCache = new WeakMap();
let groupRevision = 0;

export function releaseGroupCache(layer) {
    const cached = groupCache.get(layer);
    if (!cached) return;
    cached.canvas.width = cached.canvas.height = 1;
    groupCache.delete(layer);
}

/** Groups are composited once before their opacity and blend mode are applied. */
export function drawLayers(context, layers, { exclude = new Set(), source = layer => layer.getRenderCanvas?.() || layer.canvas } = {}) {
    // Most brush frames are a flat stack. Skip hierarchy allocation, effect
    // signatures and intermediate arrays entirely for these frames.
    if(!layers.some(l=>l.isGroup||l.type==='group'||l.adjustment||l.clipped)){
        for(const layer of layers){
            if(layer.visible===false||Number(layer.opacity??1)<=0||exclude.has(layer.id))continue;
            paint(context,{image:source(layer),opacity:Math.min(1,Number(layer.opacity??1)||0),blend:safeBlendMode(layer.blendMode)});
        }
        return;
    }
    const byId = new Map(layers.map(layer => [String(layer.id), layer]));
    const children = new Map();
    for (const layer of layers) {
        const parent = byId.get(String(layer.groupId));
        const key = parent?.isGroup || parent?.type === 'group' ? String(parent.id) : null;
        if (!children.has(key)) children.set(key, []);
        children.get(key).push(layer);
    }
    // Resolve the mask within the sibling stack. A hidden base must never
    // cause its clipped children to attach to an unrelated visible layer.
    function stack(siblings,ancestors){
        const result=[];
        let base=null;
        for(const layer of siblings){
            const part=prepare(layer,ancestors);
            if(!layer.clipped){
                base=part;
                if(part)result.push(part);
            }else if(base?.image&&part?.image){
                (base.clips??=[]).push(part);
                base.unstable ||= part.unstable;
                if(ancestors.size)base.key+='|'+part.key;
            }
        }
        return result;
    }
    const prepare = (layer, ancestors) => {
        if (layer.visible === false || Number(layer.opacity ?? 1) <= 0 || ancestors.has(layer.id)) return null;
        const opacity = Math.max(0, Math.min(1, Number(layer.opacity ?? 1) || 0));
        const blend = safeBlendMode(layer.blendMode);
        if (!layer.isGroup && layer.type !== 'group') {
            if (exclude.has(layer.id)) return null;
            if(layer.adjustment)return {adjustment:layer.adjustment,opacity,key:JSON.stringify([layer.id,opacity,layer.adjustment])};
            return { image: source(layer), opacity, blend, mask:layer.fx?.maskMode,
                unstable: !Number.isFinite(layer.contentRevision), key: ancestors.size?JSON.stringify([layer.id, layer.contentRevision, opacity, blend, layer.fx]):null };
        }
        const branch = new Set(ancestors); branch.add(layer.id);
        const parts = stack(children.get(String(layer.id)) || [],branch);
        if (!parts.length) return null;
        const unstable=parts.some(part=>part.unstable);
        const signature = JSON.stringify([layer.width, layer.height, parts.map(part => part.key)]);
        let cached = groupCache.get(layer);
        if (!cached || cached.signature !== signature || cached.mask !== layer.rasterMask || unstable) {
            const canvas = cached?.canvas || document.createElement('canvas');
            if (canvas.width !== layer.width) canvas.width = layer.width;
            if (canvas.height !== layer.height) canvas.height = layer.height;
            try {
                const target = canvas.getContext('2d'); target.clearRect(0, 0, canvas.width, canvas.height);
                for (const part of parts) paint(target, part);
                applyMask(target,layer.rasterMask);
            } catch (error) {
                // A reused buffer is no longer the previous cached image after
                // clearRect. Invalidate it even if compositing failed halfway.
                groupCache.delete(layer);canvas.width=canvas.height=1;throw error;
            }
            cached = { canvas, signature, mask:layer.rasterMask, revision: ++groupRevision }; groupCache.set(layer, cached);
        }
        // Keep ancestor cache keys bounded: nesting JSON signatures inside JSON
        // repeatedly escaped them and grew exponentially with group depth.
        return { image: cached.canvas, opacity, blend, unstable, key: JSON.stringify([layer.id, cached.revision, opacity, blend]) };
    };
    function paint(target, part) {
        if(part?.adjustment){
            const {mode,value}=part.adjustment,amount=value*part.opacity/100;
            const image=target.getImageData(0,0,target.canvas.width,target.canvas.height),pixels=image.data;
            for(let i=0;i<pixels.length;i+=4){
                if(!pixels[i+3])continue;
                const gray=.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2];
                for(let k=i;k<i+3;k++){
                    const v=pixels[k];
                    pixels[k]=v+amount*(mode==='brightness'?255:mode==='contrast'?v-128:mode==='saturation'?v-gray:255-2*v);
                }
            }
            target.putImageData(image,0,0);
            return;
        }
        if (!part?.image) return;
        if(part.clips){
            const buffer=document.createElement('canvas');
            buffer.width=part.image.width;buffer.height=part.image.height;
            try{
                const ctx=buffer.getContext('2d');
                ctx.drawImage(part.image,0,0);
                for(const clip of part.clips){
                    ctx.globalCompositeOperation=clip.mask==='inverse'?'destination-out':clip.mask==='alpha'?'destination-in':'source-atop';ctx.globalAlpha=clip.opacity;
                    ctx.drawImage(clip.image,0,0);
                }
                paint(target,{...part,image:buffer,clips:null});
            }finally{buffer.width=buffer.height=1;}
            return;
        }
        target.save();
        try { target.globalAlpha = part.opacity; target.globalCompositeOperation = part.blend;
            target.imageSmoothingEnabled = false; target.drawImage(part.image, 0, 0); }
        finally { target.restore(); }
    }
    for (const part of stack(children.get(null)||[],new Set())) paint(context,part);
}
