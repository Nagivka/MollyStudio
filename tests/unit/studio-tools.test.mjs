import test from 'node:test';
import assert from 'node:assert/strict';
import {warpPixels} from '../../src/renderer/js/graphics/PixelWarp.mjs';
import {cleanInk} from '../../src/renderer/js/tools/InkSettings.mjs';
import {validateProjectDocument} from '../../src/renderer/js/core/ProjectValidation.mjs';

const image=(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)});
test('identity warp preserves alpha and placement on odd and even grids',()=>{
    for(const n of [1,2,3,8,17]){
        const sample=image(n,n),dest=image(n+2,n+2);
        sample.data.forEach((_,i)=>sample.data[i]=i%256);
        warpPixels(sample,dest,{x:1,y:1,w:n,h:n});
        for(let y=0;y<n;y++){
            const start=((y+1)*dest.width+1)*4;
            assert.deepEqual(dest.data.slice(start,start+n*4),sample.data.slice(y*n*4,(y+1)*n*4));
        }
    }
});
test('rotation maps exact source pixels and never invents edge colours',()=>{
    const src=image(2,2);
    src.data.set([1,2,3,255,4,5,6,240,7,8,9,32,10,11,12,255]);
    const result=warpPixels(src,image(2,2),{x:0,y:0,w:2,h:2},{angle:90});
    assert.deepEqual([...result.data],[7,8,9,32,1,2,3,255,10,11,12,255,4,5,6,240]);
    const bent=warpPixels(src,image(40,40),{x:10,y:10,w:20,h:20},{perspective:43,bend:27,shear:-11,angle:17});
    const input=new Set([0,...new Uint32Array(src.data.buffer)]);
    assert.ok(new Uint32Array(bent.data.buffer).every(n=>input.has(n)));
    assert.ok(bent.data.some(n=>n));
});
test('untrusted brush presets cannot cause unlimited symmetry loops',()=>{
    assert.deepEqual(cleanInk({smooth:200,spokes:1000000,tip:'111'}),{smooth:90,spokes:1,pressure:false,tip:''});
});
test('older projects remain readable and invalid layer extensions fail before rendering',()=>{
    const layer={id:1,type:'bitmap'},doc={layers:[layer],config:{width:16,height:16}};
    assert.equal(validateProjectDocument(doc).layerCount,1);
    for(const extra of [{smart:{png:'x',id:'test',w:16,h:16}},{clipped:'true'},{link:{}},{adjustment:{mode:'contrast',value:101}}]){
        assert.throws(()=>validateProjectDocument({...doc,layers:[{...layer,...extra}]}));
    }
});
