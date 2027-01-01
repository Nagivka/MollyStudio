import test from 'node:test';
import assert from 'node:assert/strict';
import {svgPixels,sequenceBytes} from '../../src/renderer/js/graphics/FrameExport.mjs';
import {parseProjectJSON,validateProjectDocument} from '../../src/renderer/js/core/ProjectValidation.mjs';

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
