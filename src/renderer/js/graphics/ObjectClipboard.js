import Layer from './Layer.js';
import {AddLayerCommand,CompoundCommand} from '../core/Commands.js';
import {resizeMask} from './RasterMask.js';

function copySource(source) {
    if (!source) return null;
    const canvas = document.createElement('canvas');
    canvas.width = source.width;
    canvas.height = source.height;
    canvas.getContext('2d').drawImage(source, 0, 0);
    for (const key of ['buttonSourceMap', 'resourceRecipe', 'resourceMatrix']) {
        if (source[key]) canvas[key] = structuredClone(source[key]);
    }
    return canvas;
}

const pixels = canvas => canvas ? canvas.width * canvas.height : 0;
const smartPixels = smart => smart ? smart.w * smart.h : 0;
/** The layer a clipping mask takes its shape from. */
const clippingBase = (layers, layer) => layers.slice(0, layers.indexOf(layer))
    .findLast(item => (item.groupId ?? null) === (layer.groupId ?? null) && !item.clipped);

export function copyObjects(manager) {
    const all = manager.getLayers();
    const selected = manager.getSelectedLayers();
    const ids = new Set((selected.length ? selected : [manager.getActiveLayer()]).filter(Boolean).map(layer => layer.id));
    const byId = new Map(all.map(layer => [layer.id, layer]));
    const layers = all.filter(layer => {
        if (layer.isBase) return false;
        const seen = new Set();
        while (layer && !seen.has(layer.id)) {
            if (ids.has(layer.id)) return true;
            seen.add(layer.id);
            layer = byId.get(layer.groupId);
        }
        return false;
    });
    if (layers.reduce((sum, layer) => sum + pixels(layer) + pixels(layer.sourceCanvas) + smartPixels(layer.smart), 0) > 32000000) {
        throw Error('Слишком много объектов для буфера.');
    }
    return layers.map(layer => {
        const {id, name, groupId, visible, locked, alphaLocked, expanded, colorLabel, frameTicks, frameTrack, frameGap, frameOrder} = layer;
        // Without its base a clipped copy would take the shape of an unrelated
        // destination layer, or disappear. Keep its own pixels visible instead.
        const clipped = Boolean(layer.clipped) && layers.includes(clippingBase(all, layer));
        const image = layer.getImageData();
        image.mollySnapshot.sourceCanvas = copySource(layer.sourceCanvas);
        return {id, name, groupId, image, properties: {visible, locked, alphaLocked, expanded, colorLabel, clipped,
            frameTicks, frameTrack, frameGap, frameOrder,
            smart: layer.smart ? {...layer.smart} : null, adjustment: layer.adjustment ? {...layer.adjustment} : null}};
    });
}

class PasteCommand extends CompoundCommand {
    constructor(manager, layers) {
        super(layers.map((layer, index) => new AddLayerCommand(manager, layer, manager.layers.length + index)));
        this.name = 'Вставка объектов';
        this.manager = manager;
        this.previous = [...manager.selectedLayerIds];
        this.active = manager.activeLayerId;
    }

    execute() {
        this.manager.isolationMembers = null;
        super.execute();
        this.manager.isolationMembers = null;
        this.manager.selectedLayerIds = new Set(this.commands.map(command => command.layer.id));
        this.manager.setActive(this.commands.at(-1).layer.id);
    }

    undo() {
        super.undo();
        this.manager.isolationMembers = null;
        this.manager.selectedLayerIds = new Set(this.previous);
        this.manager.setActive(this.active);
    }
}

export function pasteObjects(app, entries) {
    const manager = app.layerManager;
    const {width, height} = manager.config;
    const cost = entries.reduce((sum, entry) => sum + width * height + pixels(entry.image.mollySnapshot.sourceCanvas) + smartPixels(entry.properties.smart), 0);
    if (!entries.length || !manager.canAllocateLayers(entries.length, cost)) return false;
    const isolated = manager.layers.find(layer => layer.id === manager.isolatedLayerId);
    const ids = new Map(entries.map(entry => [entry.id, 'layer_' + crypto.randomUUID()]));

    // Prepare the entire group off-document. A failed allocation or rasterization
    // must leave the project, its selection and its undo history untouched.
    const layers = entries.map(({id, name, groupId, properties, image}) => {
        const snapshot = image.mollySnapshot;
        const layer = new Layer(ids.get(id), name, width, height, snapshot.type);
        Object.assign(layer, structuredClone(properties));
        layer.groupId = ids.get(groupId) ?? (isolated?.isGroup ? isolated.id : null);
        layer.ctx.putImageData(image, 0, 0);
        // A mask always covers its whole layer; a differently sized one cannot be saved.
        const mask = snapshot.rasterMask;
        const rasterMask = mask && (mask.canvas.width !== width || mask.canvas.height !== height)
            ? resizeMask(mask, width, height, [0, 0]) : mask;
        layer.restoreSnapshot({...snapshot, rasterMask, contentIdentity: layer.contentIdentity, sourceCanvas: copySource(snapshot.sourceCanvas)});
        if (layer.type === 'text' && (width !== image.width || height !== image.height)) {
            app.tools.tools.text.renderTextLayer(layer, false);
            layer.name = name;
        }
        return layer;
    });
    const command = new PasteCommand(manager, layers);
    if (isolated && !isolated.isGroup) manager.toggleIsolation(isolated.id);
    command.execute();
    app.history.push(command);
    return true;
}
