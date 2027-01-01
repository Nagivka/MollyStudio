import test from 'node:test';
import assert from 'node:assert/strict';
import {RasterCanvas} from '../helpers/raster-canvas.mjs';
import EventBus from '../../src/renderer/js/core/EventBus.js';
import History from '../../src/renderer/js/core/History.js';
import SettingsManager from '../../src/renderer/js/core/SettingsManager.js';
import SessionController from '../../src/renderer/js/controllers/SessionController.js';
import LayerManager from '../../src/renderer/js/graphics/LayerManager.js';
import {copyObjects, pasteObjects} from '../../src/renderer/js/graphics/ObjectClipboard.js';
import {pickLayerAt} from '../../src/renderer/js/graphics/LayerPicking.mjs';
import {drawLayers} from '../../src/renderer/js/graphics/LayerCompositing.js';
import {frameLayer} from '../../src/renderer/js/ui/FrameStudio.js';
import Workspace from '../../src/renderer/js/ui/Workspace.js';
import en from '../../src/renderer/locales/en.json' with {type: 'json'};

function setup(t, size = {width: 8, height: 8}) {
    const previous = globalThis.document;
    globalThis.document = {createElement: () => new RasterCanvas(), getElementById: () => null, querySelector: () => null};
    t.after(() => { globalThis.document = previous; });
    return new LayerManager(new EventBus(), {...size});
}
function paint(layer, color, ...rect) {
    layer.ctx.fillStyle = color;
    layer.ctx.fillRect(...rect);
    layer.invalidateSource();
    return layer;
}
const mask = (width, height, ...visible) => {
    const canvas = new RasterCanvas(width, height);
    canvas.getContext('2d').fillRect(...visible);
    return {canvas, disabled: false, background: 0};
};
const paste = (manager, entries) => pasteObjects({layerManager: manager, history: {push() {}}}, entries);

test('pasted objects keep corrections, smart sources, animation timing and clipping', t => {
    const manager = setup(t);
    const base = paint(manager.addLayer('Base'), '#112233', 1, 1, 4, 4);
    const clip = Object.assign(paint(manager.addLayer('Clip'), '#ffffff', 0, 0, 8, 8), {clipped: true, frameTicks: 7, frameTrack: 3,
        smart: {id: 'smart', png: 'data:image/png;base64,', w: 2, h: 2}});
    const correction = Object.assign(manager.addLayer('Correction'), {adjustment: {mode: 'invert', value: 40}});
    manager.selectedLayerIds = new Set([base.id, clip.id, correction.id]);
    assert.equal(paste(manager, copyObjects(manager)), true);
    const [, pastedClip, pastedCorrection] = manager.layers.slice(3);
    assert.equal(pastedClip.clipped, true);
    assert.deepEqual([pastedClip.frameTicks, pastedClip.frameTrack], [7, 3]);
    assert.deepEqual(pastedClip.smart, clip.smart);
    assert.deepEqual(pastedCorrection.adjustment, {mode: 'invert', value: 40});
    assert.notEqual(pastedCorrection.adjustment, correction.adjustment);
});

test('a clipped object copied without its base stays visible', t => {
    const manager = setup(t);
    paint(manager.addLayer('Base'), '#112233', 1, 1, 2, 2);
    const clip = Object.assign(paint(manager.addLayer('Clip'), '#ffffff', 0, 0, 8, 8), {clipped: true});
    manager.selectedLayerIds = new Set([clip.id]);
    paste(manager, copyObjects(manager));
    assert.equal(manager.layers.at(-1).clipped, false);
});

test('a raster mask follows a pasted object into a document of another size', t => {
    const manager = setup(t);
    const layer = paint(manager.addLayer('Masked'), '#112233', 0, 0, 8, 8);
    layer.rasterMask = mask(8, 8, 0, 0, 4, 8);
    const entries = copyObjects(manager);
    Object.assign(manager.config, {width: 16, height: 12});
    paste(manager, entries);
    const {canvas} = manager.layers.at(-1).rasterMask;
    assert.deepEqual([canvas.width, canvas.height], [16, 12]);
    assert.equal(canvas.getContext('2d').getImageData(3, 3, 1, 1).data[3], 255);
    assert.equal(canvas.getContext('2d').getImageData(6, 3, 1, 1).data[3], 0);
    assert.equal(layer.rasterMask.canvas.width, 8);
});

test('flattening merges the template only when upper layers depend on its pixels', t => {
    const manager = setup(t);
    const base = paint(manager.addLayer('Template', null, true), '#808080', 0, 0, 4, 8);
    const upper = paint(manager.addLayer('Upper'), '#ffffff', 0, 0, 8, 8);
    const layers = [...manager.layers];
    assert.equal(manager.flattenImage().newLayers[0], base);
    for (const change of [{clipped: true}, {blendMode: 'multiply'}, {adjustment: {mode: 'invert', value: 50}}]) {
        manager.layers = [...layers];
        Object.assign(upper, {clipped: false, blendMode: 'source-over', adjustment: null}, change);
        assert.equal(manager.dependsOnBase(base), true, JSON.stringify(change));
    }
    upper.visible = false;
    assert.equal(manager.dependsOnBase(base), false);
});

test('flattening keeps pixels clipped to the GUI template', t => {
    const manager = setup(t);
    paint(manager.addLayer('Template', null, true), '#808080', 0, 0, 4, 8);
    paint(manager.addLayer('Upper'), '#ffffff', 0, 0, 8, 8).clipped = true;
    const render = () => {
        const canvas = new RasterCanvas(8, 8);
        drawLayers(canvas.getContext('2d'), manager.layers);
        return [...canvas.data];
    };
    const before = render();
    manager.flattenImage();
    assert.deepEqual(render(), before);
});

test('pixels hidden by layer or group masks cannot be picked', () => {
    const bitmap = (id, extra = {}) => {
        const canvas = new RasterCanvas(8, 8), ctx = canvas.getContext('2d');
        ctx.fillRect(0, 0, 8, 8);
        return {id, width: 8, height: 8, type: 'bitmap', visible: true, canvas, ctx, ...extra};
    };
    const shown = new RasterCanvas(8, 8);
    shown.getContext('2d').fillRect(0, 0, 4, 8);
    const back = bitmap('back');
    const masked = bitmap('masked', {rasterMask: mask(8, 8, 0, 0, 4, 8), getRenderCanvas: () => shown});
    assert.equal(pickLayerAt([back, masked], 2, 2), masked);
    assert.equal(pickLayerAt([back, masked], 6, 2), back);
    const group = {id: 'group', type: 'group', isGroup: true, width: 8, height: 8, rasterMask: mask(8, 8, 0, 0, 4, 8)};
    const child = bitmap('child', {groupId: 'group'});
    assert.equal(pickLayerAt([back, group, child], 2, 2), child);
    assert.equal(pickLayerAt([back, group, child], 6, 2), back);
});

test('animation frames render layer effects instead of raw pixels', t => {
    const manager = setup(t);
    const layer = manager.addLayer('Frame'), effect = new RasterCanvas(8, 8);
    layer.getRenderCanvas = Object.getPrototypeOf(layer).getRenderCanvas;
    Object.getPrototypeOf(layer).getRenderCanvas = () => effect;
    t.after(() => { Object.getPrototypeOf(layer).getRenderCanvas = layer.getRenderCanvas; });
    const source = layer.getRenderCanvas;
    delete layer.getRenderCanvas;
    try { assert.equal(frameLayer(layer, {groupId: null}).getRenderCanvas(), effect); }
    finally { layer.getRenderCanvas = source; }
});

test('an unrelated JSON document does not reset settings', t => {
    const previous = globalThis.localStorage, previousDocument = globalThis.document, previousWindow = globalThis.window;
    globalThis.window = {addEventListener() {}};
    const values = new Map();
    globalThis.localStorage = {getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value))};
    const style = {setProperty() {}, removeProperty() {}};
    globalThis.document = {getElementById: () => null, querySelector: () => null, addEventListener() {}, documentElement: {style, setAttribute() {}, getAttribute: () => '', removeAttribute() {},
        toggleAttribute() {}, classList: {toggle() {}, add() {}, remove() {}}, dataset: {}}, querySelectorAll: () => [], dispatchEvent() {}};
    t.after(() => { globalThis.localStorage = previous; globalThis.document = previousDocument; globalThis.window = previousWindow; });
    const settings = new SettingsManager(new EventBus());
    settings.settings.undoLimit = 120;
    assert.equal(settings.importSettingsJSON('{"name":"package","version":"1.0.0"}'), false);
    assert.equal(settings.importSettingsJSON('{}'), false);
    assert.equal(settings.get('undoLimit'), 120);
});

test('changing an unrelated setting does not postpone the next recovery copy', t => {
    t.mock.timers.enable({apis: ['setInterval']});
    const session = Object.create(SessionController.prototype);
    let interval = 1, saved = 0;
    Object.assign(session, {activeProjectId: 'one', settingsManager: {get: () => interval}, saveProjectState() {}, showToast() {},
        projectManager: {performAutosave: async () => { saved++; return false; }}});
    session.setupAutosave();
    t.mock.timers.tick(40000);
    session.setupAutosave();
    t.mock.timers.tick(20000);
    assert.equal(saved, 1);
    interval = 0;
    session.setupAutosave();
    t.mock.timers.tick(120000);
    assert.equal(saved, 1);
});

test('the 100% command shows one document pixel per screen pixel', () => {
    const view = Object.create(Workspace.prototype);
    Object.assign(view, {config: {width: 32, height: 32}, updateTransform() {},
        workspace: {getBoundingClientRect: () => ({width: 800, height: 600}), querySelector: () => null}});
    view.resetZoom();
    assert.equal(view.zoom, 1);
});

test('history failures pass a translatable action instead of a composed sentence', t => {
    const previous = globalThis.window, messages = [];
    globalThis.window = {mollyEditor: {showToast: (...args) => messages.push(args)}};
    t.after(() => { globalThis.window = previous; });
    t.mock.method(console, 'error', () => {});
    const history = new History(new EventBus());
    history.undoStack = [{undo() { throw Error('broken'); }}];
    assert.equal(history.undo(), false);
    const [message, , , , values] = messages[0];
    assert.ok(Object.hasOwn(en, message));
    assert.ok(Object.hasOwn(en, values[0].$label));
});
