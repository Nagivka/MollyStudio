import {TextDataCommand} from '../core/Commands.js';
import {bindAttribute, bindText} from '../core/Locale.mjs';
import {captureTitleRow} from '../core/TitleDocument.mjs';
import {validateProjectDocument} from '../core/ProjectValidation.mjs';
import {copyObjects, pasteObjects} from '../graphics/ObjectClipboard.js';

const KEY = 'molly-saved-appearances-v1';
const kinds = ['prefix', 'title', 'text', 'button'];
const isRecord = value => value && typeof value === 'object' && !Array.isArray(value);

// Filter on read as well as write, so older saved styles cannot replace the
// destination's identity, editable content, transforms or export settings.
export function styleFields(kind, value) {
    const excluded = new Set(['id','text','x','y','width','height','sourceMap','transforms','rows','rowLanguages',
        'camera','cameraTarget','projection','yaw','pitch','zoom','resolution','output','outputHeight','padding',
        'position','rotation','scale','role','layout','scaleX','scaleY','shearX','flipX','flipY','maxWidth','frameHeight',
        '__proto__','constructor','prototype']);
    const fields = Object.entries(value).filter(([key]) => !excluded.has(key));
    if (kind === 'text') validateProjectDocument({layers:[{type:'text', textData:{...value, text:''}}]});
    return structuredClone(Object.fromEntries(fields));
}

function readLibrary() {
    const raw = localStorage.getItem(KEY);
    const entries = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(entries) || entries.some(item => !isRecord(item) || !kinds.includes(item.kind)
        || typeof item.id !== 'string' || typeof item.name !== 'string' || !isRecord(item.value))) {
        throw Error('Не удалось прочитать библиотеку оформлений.');
    }
    return entries;
}

function styleTarget(app) {
    const project = app.getActiveProject();
    if (!project) return null;
    const manager = app.layerManager;
    if (project.type === 'prefix') {
        const editor = app.prefixEditor, index = editor.selected;
        const block = project.prefixData.blocks[index];
        if (!block) return null;
        return {
            kind: 'prefix', valid: () => editor.selected === index && project.prefixData.blocks[index]?.id === block.id,
            read: () => project.prefixData.blocks[index],
            apply: value => editor.change(data => Object.assign(data.blocks[index], value))
        };
    }
    if (project.type === 'title') {
        const editor = app.titleEditor, row = editor.currentRow;
        return {
            kind: 'title', valid: () => editor.currentRow === row && !editor.loading,
            read: () => row < 0 ? project.titleData : captureTitleRow(project.titleData, row),
            apply: value => editor.changeSettings(data => Object.assign(data, value))
        };
    }
    const layer = manager.getActiveLayer();
    if (!layer || !manager.isEditable(layer)) return null;
    const valid = () => manager.getActiveLayer() === layer && manager.isEditable(layer);
    if (layer.buttonData) return {
        kind: 'button', valid: () => valid() && !!layer.buttonData, read: () => layer.buttonData,
        apply: value => {
            if (JSON.stringify(styleFields('button', layer.buttonData)) === JSON.stringify(value)) return true;
            const controls = app.propertiesInspector.buttonProperties;
            controls.sync(layer);
            return controls.edit(value);
        }
    };
    if (layer.type !== 'text' || !layer.textData) return null;
    return {
        kind: 'text', valid: () => valid() && layer.type === 'text' && !!layer.textData, read: () => layer.textData,
        apply: value => {
            const next = {...layer.textData, ...value};
            if (JSON.stringify(next) === JSON.stringify(layer.textData)) return true;
            const command = new TextDataCommand(layer, layer.textData, next, app.bus);
            command.name = 'Оформление текста';
            command.execute();
            app.history.push(command);
            app.bus.emit('LAYER_ACTIVE_CHANGED', layer);
            return true;
        }
    };
}

export function createEditingLibrary(app) {
    let clipboard = [];
    const notify = message => app.showToast(message, 'info');
    const finish = () => app.tools.finishDocument({preserveSelection:true}) !== false;
    const canvasProject = () => ['gui','canvas'].includes(app.getActiveProject()?.type);

    function copy() {
        if (!canvasProject()) return notify('Копирование объектов доступно в GUI и на холсте.');
        if (!finish()) return;
        const next = copyObjects(app.layerManager);
        if (!next.length) return notify('Выберите объекты для копирования.');
        clipboard = next;
        notify('Объекты скопированы. Откройте другую вкладку и выберите «Вставить объекты».');
    }

    function paste() {
        if (!canvasProject()) return notify('Вставка объектов доступна в GUI и на холсте.');
        if (!clipboard.length) return notify('Сначала скопируйте объекты.');
        if (finish()) return pasteObjects(app, clipboard);
    }

    function open() {
        if (!finish()) return;
        const project = app.getActiveProject();
        if (project?.type === 'prefix' && app.prefixEditor.commitPendingEdit() === false) return;
        if (project?.type === 'title' && app.titleEditor.commitPendingEdit() === false) return;
        const target = styleTarget(app);
        if (!target) return notify('Выберите текст, кнопку, префикс или 3D-надпись.');
        let entries;
        try { entries = readLibrary(); }
        catch { return app.showToast('Не удалось прочитать библиотеку оформлений.', 'error'); }

        const dialog = document.createElement('dialog');
        dialog.className = 'export-dialog style-library';
        dialog.setAttribute('aria-labelledby','style-library-heading');
        dialog.innerHTML = `<h2 id="style-library-heading"></h2>
            <form><input class="md-input" maxlength="80" required>
            <button type="submit" class="md-btn primary"></button></form>
            <div class="style-list"></div><p role="status"></p>
            <button type="button" class="md-btn outlined"></button>`;
        const name = dialog.querySelector('input'), list = dialog.querySelector('.style-list');
        const status = dialog.querySelector('[role="status"]'), close = dialog.lastElementChild;
        bindText(dialog.querySelector('h2'), 'Мои оформления');
        bindAttribute(name, 'placeholder', 'Название оформления');
        bindAttribute(name, 'aria-label', 'Название оформления');
        bindText(dialog.querySelector('button'), 'Сохранить оформление');
        bindText(close, 'Закрыть');
        close.onclick = () => dialog.close();
        dialog.addEventListener('close', () => dialog.remove(), {once:true});
        const valid = () => {
            if (app.getActiveProject() === project && target.valid()) return true;
            bindText(status, 'Выбран другой объект. Откройте библиотеку снова.');
            return false;
        };
        const write = next => {
            localStorage.setItem(KEY, JSON.stringify(next));
            entries = next;
            render();
        };
        function render() {
            list.replaceChildren();
            for (const item of entries.filter(item => item.kind === target.kind)) {
                const row = document.createElement('div');
                const apply = document.createElement('button');
                apply.type = 'button';
                apply.className = 'md-btn outlined';
                apply.textContent = item.name;
                apply.onclick = () => {
                    if (!valid()) return;
                    try {
                        if (target.apply(styleFields(target.kind, item.value)) !== false) return dialog.close();
                    } catch { /* The edit command restores the previous state. */ }
                    bindText(status, 'Не удалось применить оформление.');
                };
                const remove = document.createElement('button');
                remove.type = 'button';
                remove.className = 'md-icon-btn';
                remove.textContent = '×';
                bindAttribute(remove, 'aria-label', 'Удалить оформление {0}', {0:item.name});
                remove.onclick = () => {
                    try {
                        write(readLibrary().filter(entry => entry.id !== item.id));
                        status.textContent = '';
                        name.focus();
                    } catch { bindText(status, 'Не удалось сохранить изменения.'); }
                };
                row.append(apply, remove);
                list.append(row);
            }
        }
        dialog.querySelector('form').onsubmit = event => {
            event.preventDefault();
            if (!valid()) return;
            if (!name.value.trim()) return name.focus();
            try {
                const current = readLibrary();
                if (current.length >= 200) return bindText(status, 'Можно сохранить до 200 оформлений.');
                const value = styleFields(target.kind, target.read());
                write([...current, {id:crypto.randomUUID(), kind:target.kind, name:name.value.trim(), value}]);
                name.value = '';
                bindText(status, 'Оформление сохранено.');
            } catch { bindText(status, 'Не удалось сохранить изменения.'); }
        };
        render();
        document.body.append(dialog);
        dialog.showModal();
        name.focus();
    }
    return {copy, paste, open};
}
