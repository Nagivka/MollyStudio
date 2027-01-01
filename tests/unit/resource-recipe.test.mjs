import assert from 'node:assert/strict';
import test from 'node:test';
import {normalizeRecipe} from '../../src/renderer/js/core/ResourceRecipe.mjs';
import {relief} from '../../src/renderer/js/graphics/LayerRelief.mjs';

test('Model recipes bound resolution and drop invalid bones, external URLs and extreme values',()=>{
    const value=normalizeRecipe({id:'transport:player',pose:{'/head':[27,7,2],'/arm':[Infinity,1,2],bad:[1,1,1]},yaw:550,size:100000,skin:'https://example.invalid/abc'});
    assert.equal(value.size,128);assert.equal(value.yaw,360);
    assert.deepEqual(value.pose,{'/head':[27,7,2]});assert.equal(value.skin,undefined);
});
test('Scenes saved by earlier versions keep their blocks, gear and poses',()=>{
    const cells=[{id:'block_render:stone',x:2,y:-4,z:7},
        {id:'transport:armor_stand',x:0,y:1,z:0,yaw:90,gear:{helmet:'gold',left:'diamond_sword'},pose:{'/head':[0,90,0]}}];
    assert.deepEqual(normalizeRecipe({id:'studio:scene',cells:structuredClone(cells)}).cells,cells);
    assert.equal(normalizeRecipe({id:'studio:scene',cells:[cells[0],cells[0]]}),null);
});
test('Gradient edge processing keeps the source untouched',()=>{
    const data=new Uint8ClampedArray(36);data.set([1,2,3,255],16);
    const getImageData=()=>({data:data.slice()});
    let result;
    relief({getImageData,putImageData:im=>result=im.data},{width:3,height:3,getContext:()=>({getImageData})},{mode:'stroke',top:'#ff0000',bottom:'#0000ff',width:1,amount:100});
    assert.deepEqual([...result.slice(0,4)],[255,0,0,255]);
    assert.deepEqual([...result.slice(-4)],[0,0,255,255]);
    assert.deepEqual([...result.slice(16,20)],[1,2,3,255]);
    assert.equal(data[3],0);
});
