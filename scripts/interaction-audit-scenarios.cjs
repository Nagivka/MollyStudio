const fs=require('node:fs/promises'),path=require('node:path');
const {app,root,profile,ready,makeWindow,settle}=require('./lib/electron-harness.cjs');
(async()=>{let win,settings;const checks=[],expect=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};try{
    await ready();win=makeWindow(1280,800);
    await win.loadFile(path.join(root,'src/renderer/editor.html'),{query:{new:'true',type:'canvas',width:'32',height:'32',name:'First'}});
    const page=win.page;await win.showInactive();await settle(win);
    checks.push(...await page.evaluate(async()=>{
        const app=window.mollyEditor,w=app.workspace,checks=[],expect=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);};
        const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        app.menuBar.handleAction('view-zoom-reset');
        expect(w.zoom===1&&document.getElementById('zoom-level').innerText==='100%','The 100% command shows 100%');
        const swatch=document.createElement('canvas');swatch.width=swatch.height=4;
        w.loadReferenceImage(swatch.toDataURL());w.toggleTiling(true);w.toggleGuides(false);
        const badge=document.getElementById('status-ref-badge'),tiling=document.getElementById('btn-toggle-tiling'),guides=document.getElementById('btn-toggle-guides');
        expect(badge.style.display==='inline-flex','A reference shows its badge');
        const first=app.activeProjectId;
        app.addProjectData({type:'canvas',width:16,height:16,name:'Second'});
        expect(badge.style.display==='none'&&!tiling.classList.contains('active')&&guides.classList.contains('active'),'A new document does not inherit workspace indicators');
        expect(document.title.startsWith('Second'),'The window title names the new document');
        app.switchProject(first);
        expect(badge.style.display==='inline-flex'&&tiling.classList.contains('active')&&!guides.classList.contains('active')&&w.referenceImg.getAttribute('src'),'Returning restores the original workspace state');
        w.toggleTiling(false);

        const layer=app.layerManager.addLayer('Colors');layer.ctx.fillStyle='#FF0000';layer.ctx.fillRect(0,0,8,8);layer.invalidateSource();
        const modal=document.getElementById('recolor-modal');
        const fill=(id,value)=>{const input=document.getElementById(id);input.value=value;input.dispatchEvent(new Event('change',{bubbles:true}));};
        app.menuBar.handleAction('image-recolor');fill('recolor-from-hex','ff0000');fill('recolor-to-hex','0f0');
        expect(document.getElementById('recolor-from-hex').value==='#FF0000','HEX without # is normalized');
        document.getElementById('btn-apply-recolor').click();
        expect([...layer.ctx.getImageData(1,1,1,1).data].join()==='0,255,0,255','Colors entered without # are replaced');
        app.menuBar.handleAction('image-recolor');fill('recolor-to-hex','oops');
        expect(/^#[0-9A-F]{6}$/.test(document.getElementById('recolor-to-hex').value),'An invalid HEX returns to the previous color');
        document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
        expect(!modal.classList.contains('show'),'Escape closes color replacement');

        app.openCanvasSizeModal();const width=document.getElementById('canvas-resize-w');width.value='9000';
        document.getElementById('btn-apply-canvas-size').click();
        expect(app.config.width===32&&document.getElementById('canvas-size-modal').classList.contains('show'),'An unsupported canvas size is rejected instead of being clamped');
        document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));

        const mask=document.createElement('canvas');mask.width=mask.height=32;mask.getContext('2d').fillRect(0,0,16,32);
        const art=document.createElement('canvas');art.width=art.height=32;art.getContext('2d').fillRect(0,0,32,32);
        const data={mollyVersion:2,name:'Masked',type:'canvas',config:{width:32,height:32},layers:[{id:'art',name:'Art',type:'bitmap',width:32,height:32,dataUrl:art.toDataURL(),maskDataUrl:mask.toDataURL(),maskBackground:0}]};
        const {createProjectThumbnail}=await import(new URL('js/ui/ProjectThumbnail.js',location.href));
        const image=new Image();image.src=(await createProjectThumbnail(data)).dataUrl;await image.decode();
        const view=document.createElement('canvas');view.width=image.width;view.height=image.height;const ctx=view.getContext('2d');ctx.drawImage(image,0,0);
        const alpha=x=>ctx.getImageData(x,108,1,1).data[3];
        expect(alpha(150)===255&&alpha(235)===0,'Project previews respect raster masks');

        app.addProjectData({type:'title',name:'Title'});await app.getActiveProject().prefixLoadPromise;
        const drop=file=>{const transfer=new DataTransfer();transfer.items.add(file);w.workspace.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer}));};
        const count=app.projects.length;
        drop(new File([await new Promise(resolve=>art.toBlob(resolve))],'image.png',{type:'image/png'}));await frame();
        expect(app.projects.length===count&&app.getActiveProject().type==='title','Images are still refused by a title document');
        drop(new File([JSON.stringify(data)],'masked.mlst'));
        for(let i=0;i<100&&app.projects.length===count;i++)await new Promise(resolve=>setTimeout(resolve,50));
        expect(app.getActiveProject().name==='Masked','A project dropped over a title opens in its own tab');
        expect(app.layerManager.layers[0].rasterMask,'The dropped project keeps its mask');

        const bar=document.getElementById('doc-tab-container'),order=()=>[...bar.querySelectorAll('.doc-tab')].map(node=>node.id);
        const before=order(),carry=new DataTransfer(),drag=(type,node)=>node.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer:carry}));
        drag('dragstart',bar.firstElementChild);app.renderTabs();
        drag('dragover',bar.lastElementChild);drag('drop',bar.lastElementChild);
        expect(order().join()===[...before.slice(1),before[0]].join()&&app.projects.at(-1).id===before[0].slice(8),'Redrawing the tabs during a drag does not lose the moved tab');

        app.settingsManager.set('language','en');await frame();
        expect(/^Saturation \d+%, brightness \d+%$/.test(document.getElementById('picker-sb-canvas').getAttribute('aria-valuetext')),'The color field announces translated values');
        app.tools.tools.move.updateAngleBadge(45);
        expect(document.getElementById('prop-dimension-badge').textContent==='Angle: 45°','The rotation badge is translated');
        const tab=document.querySelector('.doc-tab[aria-selected="true"]');app.renderTabs();
        expect(tab&&!/[А-Яа-я]/.test(document.querySelector('.doc-tab[aria-selected="true"]').getAttribute('aria-label')),'Tab labels are translated');
        return checks;
    }));
    settings=makeWindow(1000,760,{label:'settings'});await settings.loadFile(path.join(root,'src/renderer/settings.html'),{query:{tab:'backup'}});await settle(settings);
    await settings.page.click('#btn-export-settings-json');
    let file;
    for(let i=0;i<60&&!file;i++){file=(await fs.readdir(profile)).find(name=>name.endsWith('molly_settings.json'));if(!file)await new Promise(resolve=>setTimeout(resolve,50));}
    expect(file,'Settings export writes an actual file');
    const exported=JSON.parse(await fs.readFile(path.join(profile,file),'utf8'));
    expect(exported.language==='en','The exported file contains the current settings');
    const importer=settings.page.locator('#btn-import-settings-file');
    await importer.setInputFiles({name:'package.json',mimeType:'application/json',buffer:Buffer.from('{"name":"unrelated"}')});
    await settings.page.waitForFunction(()=>document.querySelector('.toast-message:last-child')&&[...document.querySelectorAll('.toast-message')].some(node=>node.textContent.includes('no MollyStudio settings')));
    expect(await settings.page.evaluate(()=>JSON.parse(localStorage.getItem('molly_settings_m3')).language)==='en','An unrelated JSON file leaves settings intact');
    expect(await importer.evaluate(input=>input.value)==='','The same file can be selected again');
    for(const window of [win,settings])if(window.__testErrors.length)throw Error(window.__testErrors.join('\n'));
    await fs.writeFile(path.join(root,'.test-output/interaction-audit-scenarios.json'),JSON.stringify({passed:checks.length,checks},null,2));console.log(JSON.stringify({passed:checks.length,checks},null,2));
}catch(error){console.error(error);process.exitCode=1;}finally{win?.destroy();settings?.destroy();app.exit(process.exitCode||0);}})();
