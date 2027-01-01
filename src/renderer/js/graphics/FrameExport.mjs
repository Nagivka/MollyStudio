export {svgPixels} from '../core/typed/SvgPixels.mjs';
import {crc32,createExportArchive} from './ExportArchive.mjs';
import {gifFrames} from '../core/typed/GifFrames.mjs';
const encode=s=>new TextEncoder().encode(s);
const join=parts=>{
    const bytes=new Uint8Array(parts.reduce((n,b)=>n+b.length,0));
    let offset=0;for(const b of parts){bytes.set(b,offset);offset+=b.length;}
    return bytes;
};
const be=(n,size=4)=>Uint8Array.from({length:size},(_,i)=>n>>>8*(size-i-1));
function chunk(name,data){
    const body=join([encode(name),data]);
    return join([be(data.length),body,be(crc32(body))]);
}
export function animatedPNG(frames){
    let seq=0;
    const parts=[frames[0].png.slice(0,33),chunk('acTL',join([be(frames.length),be(0)]))];
    for(const [i,{png,ticks}] of frames.entries()){
        if(png[25]!==6||png[24]!==8||!png.slice(16,29).every((v,j)=>frames[0].png[j+16]===v))throw Error('PNG format');
        parts.push(chunk('fcTL',join([be(seq++),png.slice(16,24),be(0),be(0),be(ticks,2),be(20,2),new Uint8Array(2)])));
        const view=new DataView(png.buffer,png.byteOffset,png.length);
        for(let pos=8;pos<png.length;){
            const len=view.getUint32(pos),type=view.getUint32(pos+4);
            if(type===0x49444154){
                const data=png.slice(pos+8,pos+8+len);
                parts.push(i?chunk('fdAT',join([be(seq++),data])):chunk('IDAT',data));
            }
            pos+=len+12;
        }
    }
    return join([...parts,chunk('IEND',new Uint8Array())]);
}
export async function rasterBytes(canvas,type='image/png'){
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,type,1));
    if(!blob||blob.type!==type)throw Error(type);
    return new Uint8Array(await blob.arrayBuffer());
}
export async function sequenceBytes(format,name,inputs,render,signal){
    const {width:w,height:h}=inputs[0],n=inputs.length;
    if(w*h*n>16777216||n>256)throw RangeError('≤ 16 MP / 256');
    const frames=[],sheet=['sheet','minecraft'].includes(format);
    let atlas;
    if(sheet){
        const columns=format==='minecraft'?1:Math.ceil(Math.sqrt(n));
        if(w*columns>16384||h*Math.ceil(n/columns)>16384)throw RangeError('≤ 16384 px');
        atlas=document.createElement('canvas');atlas.width=w*columns;atlas.height=h*Math.ceil(n/columns);
    }
    try{
        for(const [i,item] of inputs.entries()){
            signal.throwIfAborted();
            const c=render(item);
            try{
                if(sheet)atlas.getContext('2d').drawImage(c,(i*w)%atlas.width,Math.floor(i*w/atlas.width)*h);
                else if(format==='gif')frames.push({ticks:item.ticks,rgba:c.getContext('2d').getImageData(0,0,w,h).data});
                else frames.push({ticks:item.ticks,png:await rasterBytes(c)});
            }finally{c.width=c.height=1;}
            if(i%8===7)await new Promise(r=>setTimeout(r,0));
        }
        if(format==='gif')return gifFrames(w,h,frames);
        if(format==='apng')return animatedPNG(frames);
        const data=await rasterBytes(atlas);
        if(format==='sheet')return data;
        const animation={width:w,height:h,frames:inputs.map((frame,index)=>({index,time:frame.ticks}))};
        return createExportArchive([{name:name+'.png',data},{name:name+'.png.mcmeta',data:JSON.stringify({animation},null,2)}]);
    }finally{if(atlas)atlas.width=atlas.height=1;}
}
