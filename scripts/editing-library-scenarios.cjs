const path = require('node:path');
const {app, root, ready, makeWindow} = require('./lib/electron-harness.cjs');

async function exerciseLibrary() {
    const editor = window.mollyEditor, manager = editor.layerManager;
    const checks = [];
    const expect = (value, label) => {
        if (!value) throw Error(label);
        checks.push(label);
    };
    const action = id => {
        const item = document.querySelector('[data-action="' + id + '"]');
        if (!item || item.getAttribute('role') !== 'menuitem') throw Error('Missing menu item ' + id);
        item.click();
    };
    const open = () => {
        action('edit-styles');
        const dialog = document.querySelector('dialog.style-library[open]');
        if (!dialog) throw Error('Style library did not open');
        return dialog;
    };
    const save = name => {
        const dialog = open();
        dialog.querySelector('input').value = name;
        dialog.querySelector('[type="submit"]').click();
        expect([...dialog.querySelectorAll('.style-list button')].some(button => button.textContent === name), 'Saved ' + name);
        dialog.close();
    };
    const apply = name => {
        const dialog = open();
        const button = [...dialog.querySelectorAll('.style-list button')].find(button => button.textContent === name);
        if (!button) throw Error('Style not found ' + name);
        button.click();
        if (dialog.open) throw Error(dialog.querySelector('[role="status"]').textContent);
    };

    const source = manager.addTextLayer('Editable', {text:'HELLO',fontId:'minecraft',x:1,y:2,color:'#FF0000'});
    editor.tools.tools.text.renderTextLayer(source);
    manager.setActive(source.id);
    action('edit-copy-objects');
    editor.addProject('Paste target','none',64,64,false,'canvas');
    const previous = manager.activeLayerId;
    action('edit-paste-objects');
    const pasted = manager.getActiveLayer();
    expect(pasted.textData?.text === 'HELLO' && pasted.id !== source.id, 'Editable text transfer');
    expect(pasted.width === 64 && pasted.canvas.height === 64, 'Pasted layer uses destination dimensions');
    const count = manager.layers.length;
    editor.history.undo();
    expect(manager.layers.length === count - 1 && manager.activeLayerId === previous, 'Paste undo restores active layer');
    editor.history.redo();
    expect(manager.layers.length === count && manager.getActiveLayer() === pasted, 'Paste redo');

    save('Red');
    Object.assign(pasted.textData, {text:'OTHER',color:'#00FF00',scaleX:2,maxWidth:40});
    apply('Red');
    expect(pasted.textData.color === '#FF0000' && pasted.textData.text === 'OTHER', 'Style keeps text');
    expect(pasted.textData.scaleX === 2 && pasted.textData.maxWidth === 40, 'Style keeps geometry');
    editor.history.undo();
    expect(pasted.textData.color === '#00FF00', 'Undo text style');
    editor.history.redo();
    expect(pasted.textData.color === '#FF0000', 'Redo text style');

    const group = manager.addGroup('Group');
    pasted.groupId = group.id;
    pasted.alphaLocked = true;
    pasted.colorLabel = 'red';
    const child = manager.addLayer('Child');
    child.groupId = group.id;
    const master = document.createElement('canvas');
    master.width = master.height = 4;
    master.getContext('2d').fillRect(0,0,4,4);
    child.setMasterSource(master,{x:0,y:0,w:4,h:4});
    manager.setActive(group.id);
    action('edit-copy-objects');
    const start = manager.layers.length;
    action('edit-paste-objects');
    const copies = manager.layers.slice(start), parent = copies.find(layer => layer.isGroup);
    expect(copies.length === 3 && parent && copies.every(layer => layer === parent || layer.groupId === parent.id), 'Group links remapped');
    expect(copies.some(layer => layer.alphaLocked && layer.colorLabel === 'red'), 'Metadata preserved');
    const first = copies.find(layer => layer.name === 'Child');
    first.sourceCanvas.width = 1;
    action('edit-paste-objects');
    expect(manager.layers.at(-1).sourceCanvas.width === 4 && master.width === 4, 'Repeated paste owns independent source canvases');
    editor.history.undo();
    expect(manager.layers.length === start + 3 && manager.selectedLayerIds.size === 3, 'Undo restores group selection');
    editor.history.redo();
    expect(manager.layers.length === start + 6 && manager.selectedLayerIds.size === 3, 'Redo restores group selection');

    const {default:Model} = await import(new URL('js/ui/ButtonGeneratorModel.js',location.href));
    const {importGeneratedButton} = await import(new URL('js/core/GeneratedButtonImport.js',location.href));
    const model = new Model();
    Object.assign(model,{currentCols:2,currentRows:1,currentSlotMode:'full',currentSlotSize:18,currentStyle:'ten',currentChin:1,currentShadow:1,currentOpacity:100});
    expect(await importGeneratedButton(editor,model.createButtonData()), 'Inserted editable button');
    const button = manager.getActiveLayer(), properties = editor.propertiesInspector.buttonProperties;
    save('Button style');
    const historySize = editor.history.undoStack.length;
    apply('Button style');
    expect(editor.history.undoStack.length === historySize, 'Identical button style does not add a history step');
    properties.sync(button);
    properties.edit({style:'double',width:48});
    apply('Button style');
    expect(button.buttonData.style === 'ten' && button.buttonData.width === 48,'Applying a button style keeps the new width');

    editor.addProject('Prefix styles','none',64,16,false,'prefix');
    await editor.getActiveProject().prefixLoadPromise;
    save('Prefix style');
    editor.prefixEditor.change(data => Object.assign(data.blocks[0], {text:'NEW',id:'new-id'}));
    apply('Prefix style');
    const block = editor.getActiveProject().prefixData.blocks[0];
    expect(block.text === 'NEW' && block.id === 'new-id', 'Prefix content and identity preserved');

    editor.addProject('Title styles','none',64,64,false,'title');
    const project = editor.getActiveProject();
    await project.prefixLoadPromise;
    const before = JSON.stringify(project.titleData);
    save('Title style');
    expect(JSON.stringify(project.titleData) === before, 'Saving a title style does not create a row override');
    const dialog = open();
    dialog.querySelector('.style-list .md-icon-btn').click();
    expect(!dialog.querySelector('.style-list button'), 'Delete style');
    dialog.close();
    return checks;
}

(async () => {
    let win;
    const timeout = setTimeout(() => app.exit(1), 90000);
    try {
        await ready({graphics:true});
        win = makeWindow(1280,900);
        await win.loadFile(path.join(root,'src/renderer/editor.html'), {query:{new:'true',type:'canvas',width:'32',height:'32'}});
        console.log(await win.page.evaluate(exerciseLibrary));
        if (win.__testErrors.length) throw Error(win.__testErrors.join('\n'));
    } catch (error) { console.error(error); process.exitCode = 1; }
    finally { clearTimeout(timeout); win?.destroy(); app.exit(process.exitCode || 0); }
})();
