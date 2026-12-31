import test from 'node:test';
import assert from 'node:assert/strict';
import {coordinates,toHex} from '../../src/renderer/js/core/typed/StudioColor.mjs';
import {textureDimensions} from '../../src/renderer/js/core/TextureHeader.mjs';
import {svgPixels,sequenceBytes} from '../../src/renderer/js/graphics/FrameExport.mjs';
import {parseProjectJSON,validateProjectDocument} from '../../src/renderer/js/core/ProjectValidation.mjs';

test('HSV, HSL and OKLCH round-trip sRGB colors including achromatic endpoints',()=>{
    for(const space of ['HSV','HSL','OKLCH']){
        for(let i=0;i<4096;i++){
            const color='#'+i.toString(16).padStart(3,'0').replace(/./g,'$&$&').toUpperCase();
            assert.equal(toHex(space,...coordinates(color,space)),color);
        }
    }
    assert.equal(toHex('HSV',-120,100,100),'#0000FF');
    assert.equal(toHex('HSL',360,100,50),'#FF0000');
});
test('texture import bounds image dimensions before decoding',()=>{
    const png=Buffer.from('89504e470d0a1a0a0000000d494844520000001000000020','hex');
    assert.deepEqual(textureDimensions(png,'image/png'),{width:16,height:32});
    assert.throws(()=>textureDimensions(png,'image/jpeg'));
    png.writeUInt32BE(4097,16);
    assert.throws(()=>textureDimensions(png,'image/png'),RangeError);
    const jpg=Buffer.from('ffd8ffc00011080010002003012200021101031101000000','hex');
    assert.deepEqual(textureDimensions(jpg,'image/jpeg'),{width:32,height:16});
    const webp=Buffer.from('524946461600000057454250565038580a000000000000000f00001f0000','hex');
    assert.deepEqual(textureDimensions(webp,'image/webp'),{width:16,height:32});
    assert.throws(()=>textureDimensions(webp.subarray(0,25),'image/webp'));
});
test('SVG merges equal pixels, preserving partial alpha and omitting transparent pixels',()=>{
    const svg=new TextDecoder().decode(svgPixels({width:3,height:1,data:Uint8Array.of(255,0,255,128,255,0,255,128,0,0,0,0)}));
    assert.match(svg,/#ff00ff80/);assert.match(svg,/M0 0h2v1H0Z/);assert.doesNotMatch(svg,/#00000000/);
});
test('legacy documents accept optional tick counts within supported bounds',()=>{
    const doc=parseProjectJSON(JSON.stringify({version:'1.4.1',name:'Legacy',type:'canvas',config:{width:16,height:16},layers:[]}));
    validateProjectDocument(doc);
    doc.layers=[{id:'frame',name:'Frame',type:'bitmap'}];
    for(const ticks of [undefined,1,1200]){doc.layers[0].frameTicks=ticks;validateProjectDocument(doc);}
    for(const ticks of [0,0.5,1201,'2']){doc.layers[0].frameTicks=ticks;assert.throws(()=>validateProjectDocument(doc),/кадра/);}
});
test('large or cancelled sequences never allocate frame buffers',async()=>{
    const render=()=>assert.fail('render called');
    const inputs=Array(257).fill({width:16,height:16});
    await assert.rejects(sequenceBytes('gif','x',inputs,render,new AbortController().signal),RangeError);
    await assert.rejects(sequenceBytes('gif','x',inputs.slice(0,2),render,AbortSignal.abort()),{name:'AbortError'});
});

import {buildTimeline} from '../../src/renderer/js/core/typed/Timeline.mjs';
test('parallel tracks preserve gaps, simultaneous changes, held frames and original layer order',()=>{
    const a={frameTicks:2,frameOrder:1},b={frameTicks:3,frameOrder:0},c={frameTrack:2,frameGap:1,frameTicks:2},d={frameTrack:2,frameTicks:1,frameGap:1};
    const input=[a,b,c,d];
    const {frames,duration}=buildTimeline(input);
    assert.deepEqual(input,[a,b,c,d]);assert.equal(duration,5);
    assert.deepEqual(frames.map(f=>[f.ticks,f.stack]),[[1,[b]],[2,[b,c]],[1,[a]],[1,[a,d]]]);
    assert.deepEqual(buildTimeline([]).frames,[]);
    assert.deepEqual(buildTimeline([{frameGap:3}]).frames[0].stack,[]);
    for(const item of [{frameOrder:-1},{frameGap:1201},{frameTrack:'2'},{frameTrack:33},{frameTicks:0}]){
        assert.throws(()=>buildTimeline([item]),RangeError);
    }
});
