const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { app, root, ready, makeWindow } = require('./lib/electron-harness.cjs');
(async () => {
    let win;
    try {
        await ready();
        win = makeWindow();
        await win.loadFile(path.join(root, 'src/renderer/editor.html'), {query:{new:'true',type:'prefix',name:'MollyPrefixes Example'}});
        const output = await win.page.evaluate(async () => {
            const editor = window.mollyEditor, prefix = editor.prefixEditor;
            const { applyPrefixDesign } = await import(new URL('js/core/DesignPresets.mjs', location.href));
            await prefix.renderer.load();
            const doc = {version:1,gap:1,margin:0,blocks:[applyPrefixDesign({id:'example',text:'DEMO',font:'minecraft'},'molly-badge')]};
            const model = {mollyVersion:2,type:'prefix',name:'MollyPrefixes Example',config:{width:64,height:16},prefixData:doc,layers:[]};
            await editor.projectManager.deserializeProject(model);
            const panel = editor.exportPanel;
            await panel.open();
            panel.get('source').value='molly-layers';
            await panel.preview();
            if(panel.get('save').disabled)throw Error(panel.get('error').textContent);
            const options=panel.read();
            const canvases=panel.entries(options).map(entry=>panel.source(entry,options));
            const [background,text]=canvases;
            if(background.width!==text.width||background.height!==text.height)throw Error('Canvas size mismatch');
            const pngs=canvases.map((canvas,index)=>{
                const d=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
                for(let i=0;i<d.length;i+=4)if(d[i+3]&&(d[i]!==d[i+1]||d[i]!==d[i+2]||(index===1&&d[i]!==255)))throw Error('Invalid layer color');
                return canvas.toDataURL().split(',')[1];
            });
            let zip;
            panel.saveBytes=async(bytes,name)=>{zip=Array.from(bytes);return name;};
            const result=await panel.run();
            if(result?.count!==2||!zip)throw Error(panel.get('error').textContent);
            return {model,pngs,zip};
        });
        assert.deepEqual(output.zip.slice(0,4),[80,75,3,4]);
        const dir=process.env.MOLLY_PREFIXES_WORKSPACE;
        const textures=path.join(dir,'src/main/resources/textures/example');
        const release=path.join(dir,'build/public');
        await fs.mkdir(textures,{recursive:true});
        await fs.mkdir(release,{recursive:true});
        await fs.writeFile(path.join(textures,'background.png'),Buffer.from(output.pngs[0],'base64'));
        await fs.writeFile(path.join(textures,'text.png'),Buffer.from(output.pngs[1],'base64'));
        await fs.writeFile(path.join(release,'MollyPrefixes-Example.mlst'),JSON.stringify(output.model,null,2));
        await fs.writeFile(path.join(release,'MollyPrefixes-Example-PNG.zip'),Buffer.from(output.zip));
        console.log('MollyStudio template, preview and two-layer ZIP verified');
    } catch(error) { console.error(error);process.exitCode=1; }
    finally { win?.destroy();app.exit(process.exitCode||0); }
})();
