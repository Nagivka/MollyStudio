import test from 'node:test';
import assert from 'node:assert/strict';
import {RasterCanvas} from '../helpers/raster-canvas.mjs';
import EventBus from '../../src/renderer/js/core/EventBus.js';
import LayerManager from '../../src/renderer/js/graphics/LayerManager.js';
import {copyObjects, pasteObjects} from '../../src/renderer/js/graphics/ObjectClipboard.js';
import {styleFields} from '../../src/renderer/js/ui/EditingLibrary.js';

function fixture(t) {
    const previous = globalThis.document;
    globalThis.document = {createElement: () => new RasterCanvas()};
    t.after(() => {globalThis.document = previous;});
    const manager = new LayerManager(new EventBus(), {width:8,height:8});
    const layer = manager.addLayer('Original');
    layer.ctx.fillStyle = '#112233';
    layer.ctx.fillRect(2,2,2,2);
    layer.setMasterSource(layer.cloneCanvas(),{x:0,y:0,w:8,h:8});
    return {manager, layer};
}

test('clipboard counts destination surfaces and master images before allocating any layers', t => {
    const {manager,layer} = fixture(t);
    const entries = copyObjects(manager);
    Object.assign(manager.config, {width:24,height:16});
    let cost;
    manager.canAllocateLayers = (count, pixels) => {cost = [count,pixels]; return false;};
    globalThis.document.createElement = () => {throw Error('unexpected allocation');};
    assert.equal(pasteObjects({layerManager:manager},entries),false);
    assert.deepEqual(cost,[1,24*16+8*8]);
    assert.deepEqual(manager.layers,[layer]);
});

test('failed group paste does not insert partial layers or alter selection, isolation or history', t => {
    const {manager,layer} = fixture(t);
    const group = manager.addGroup('Folder');
    layer.groupId = group.id;
    manager.toggleIsolation(group.id);
    const entries = copyObjects(manager);
    assert.equal(entries.length,2);
    const original = [...manager.layers], selected = [...manager.selectedLayerIds];
    let prepared = 0;
    const context = Object.getPrototypeOf(layer.ctx), write = context.putImageData;
    context.putImageData = function(...args) {
        if (++prepared === 2) throw Error('Raster failure');
        write.call(this,...args);
    };
    t.after(() => {context.putImageData = write;});
    let changes = 0;
    manager.bus.on('LAYER_ADDED', () => changes++);
    const history = {push() { changes++; }};
    assert.throws(() => pasteObjects({layerManager:manager,history},entries),/Raster failure/);
    assert.equal(changes,0);
    assert.deepEqual(manager.layers,original);
    assert.deepEqual([...manager.selectedLayerIds],selected);
    assert.equal(manager.activeLayerId,group.id);
    assert.equal(manager.isolatedLayerId,group.id);
    assert.equal(layer.sourceCanvas.width,8);
});

test('legacy styles preserve target identity, geometry, camera and output settings', () => {
    const source = {id:'old',text:'OLD',scaleX:2,maxWidth:32,rotation:45,zoom:90,cameraTarget:[1,2,3],
        outputHeight:720,layout:'stacked',sourceMap:{},appearance:{color:'#123456'}};
    for (const kind of ['prefix','button','title']) {
        const result = styleFields(kind,source);
        assert.deepEqual(result,{appearance:source.appearance});
        assert.notEqual(result.appearance,source.appearance);
    }
    const text = styleFields('text',{fontId:'minecraft',text:'old',frameHeight:64,flipX:true,color:'#123456'});
    assert.deepEqual(text,{fontId:'minecraft',color:'#123456'});
    assert.throws(() => styleFields('text',{fontId:'minecraft',gradientColors:['invalid']}),/градиента/);
});
