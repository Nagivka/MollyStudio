const path=require('node:path'),fs=require('node:fs/promises'),assert=require('node:assert/strict');
const {app,root,ready,makeWindow,settle}=require('./lib/electron-harness.cjs');
(async()=>{
 let win;
 try{
  await ready();win=makeWindow(1280,800);
  await win.loadFile(path.join(root,'src/renderer/editor.html'),{query:{new:'true',type:'canvas',width:'32',height:'32',name:'Frames'}});
  await win.showInactive();await settle(win);
  const page=win.page;page.setDefaultTimeout(9000);
  const dialog=page.locator('.studio-dialog');
  const run=async id=>{
    await page.keyboard.press('Control+k');
    await dialog.locator('[data-studio="'+id+'"]').click();
    await dialog.locator('.suite-status').waitFor({state:'attached'});
  };
  const close=async()=>{await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});};
  const snap=async file=>{await settle(win);await fs.writeFile(path.join(root,'.test-output','suite-'+file+'.png'),await page.screenshot());};
  await page.evaluate(()=>{
    const a=mollyEditor;
    for(const [index,fill] of ['#ff0000','#00ff00','#0000ff'].entries()){
        const l=a.layerManager.addLayer('Frame '+index);l.ctx.fillStyle=fill;
        l.ctx.fillRect(index,1,24,24);l.invalidateSource();
    }
    a.bus.emit('CANVAS_UPDATED');
  });
  await run('color');await dialog.locator('select').selectOption('OKLCH');await snap('color');await close();
  await run('frames');await snap('timeline');
  await dialog.getByLabel('Тики',{exact:true}).fill('5');await dialog.getByLabel('Тики',{exact:true}).press('Tab');
  assert.equal(await page.evaluate(()=>mollyEditor.layerManager.layers.at(-1).frameTicks),5);
  await page.evaluate(()=>{window.formats={};mollyEditor.exportPanel.saveBytes=async(bytes,name,ext)=>{formats[ext]=bytes;return name;};});
  for(const [format,ext] of Object.entries({gif:'gif',apng:'apng',minecraft:'zip',sheet:'png',svg:'svg',webp:'webp'})){
    await dialog.getByLabel('Формат',{exact:true}).selectOption(format);await dialog.getByText('Экспорт',{exact:true}).click();
    await page.waitForFunction(ext=>window.formats[ext]?.length>20,ext);
  }
  const result=await page.evaluate(async()=>{
    const results=[];
    for(const [ext,type] of [['gif','image/gif'],['apng','image/png'],['png','image/png'],['webp','image/webp']]){
        const decoder=new ImageDecoder({data:formats[ext],type,preferAnimation:true});await decoder.tracks.ready;
        const count=decoder.tracks.selectedTrack.frameCount;
        const colors=[];
        for(let i=0;i<count;i++){
            const {image}=await decoder.decode({frameIndex:i});const canvas=document.createElement('canvas');
            canvas.width=image.displayWidth;canvas.height=image.displayHeight;const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
            if(ctx.getImageData(31,31,1,1).data[3]!==0)throw Error('Transparency lost '+ext);
            if(count===3 && i===2 && image.duration!==250000)throw Error('Timing '+ext+' '+image.duration);
            colors.push([...ctx.getImageData(8,8,1,1).data]);image.close();
        }
        results.push(colors);decoder.close();
    }
    const zip=new TextDecoder().decode(formats.zip);
    if(!zip.includes('Frames.png.mcmeta')||!zip.includes('"time": 5'))throw Error('Missing Minecraft timing');
    if(!new TextDecoder().decode(formats.svg).includes('crispEdges'))throw Error('SVG');
    return results;
  });
  console.log('decoded',JSON.stringify(result));
  for(const frames of result.slice(0,2))assert.deepEqual(frames,[[255,0,0,255],[0,255,0,255],[0,0,255,255]]);
  await dialog.getByLabel('Формат',{exact:true}).selectOption('apng');
  await dialog.getByLabel('Дорожка',{exact:true}).selectOption('2');
  await dialog.getByLabel('Пауза до кадра',{exact:true}).fill('1');
  await dialog.getByLabel('Пауза до кадра',{exact:true}).press('Tab');
  assert.equal(await dialog.locator('.frame-tracks .suite-strip').count(),2);
  await snap('tracks');
  await page.evaluate(()=>delete formats.apng);
  await dialog.getByText('Экспорт',{exact:true}).click();await page.waitForFunction(()=>formats.apng);
  const pixels=await page.evaluate(async()=>{
    const d=new ImageDecoder({type:'image/png',data:formats.apng,preferAnimation:true});await d.tracks.ready;
    const out=[];
    for(let i=0;i<d.tracks.selectedTrack.frameCount;i++){
      const {image}=await d.decode({frameIndex:i});const ctx=document.createElement('canvas').getContext('2d');
      ctx.drawImage(image,0,0);
      out.push([image.duration,...ctx.getImageData(8,8,1,1).data,...ctx.getImageData(1,8,1,1).data]);
      image.close();
    }
    d.close();return out;
  });
  assert.deepEqual(pixels,[[50000,255,0,0,255,255,0,0,255],[50000,0,0,255,255,255,0,0,255],[200000,0,0,255,255,0,255,0,255]]);
  await close();
  await page.evaluate(()=>{
    const app=mollyEditor;app.history.undo();app.history.undo();
    if(app.layerManager.layers.at(-1).frameTrack===2)throw Error('undo');
    app.history.redo();app.history.redo();
    const saved=app.projectManager.serializeProject(app.activeProjectId).layers.at(-1);
    if(saved.frameTrack!==2||saved.frameGap!==1)throw Error('timing not persisted');
  });
  await run('inventory');await dialog.locator('.suite-strip button').first().click();await dialog.locator('.suite-slots button').first().click();
  assert.equal(await dialog.locator('.suite-slots img').count(),1);await snap('gui');await close();
  await run('profiles');await dialog.locator('input[type=text]').fill('Test');await dialog.getByText('Сохранить',{exact:true}).click();
  await dialog.getByText('Test',{exact:true}).click();await dialog.waitFor({state:'hidden'});
  await run('resources');
  const bytes=await page.evaluate(()=>Array.from(formats.png));
  await dialog.locator('input[type=file]').setInputFiles({name:'grid.png',mimeType:'image/png',buffer:Buffer.from(bytes)});
  await dialog.getByText('Добавить',{exact:true}).click();await dialog.getByText(/grid.png/).waitFor();await close();
  await run('changes');await close();
  const version=await page.evaluate(async()=>{
    const {access,autoVersion}=await import(new URL('./js/core/StudioStore.mjs',document.baseURI).href);
    localStorage.setItem('studio-auto-versions','1');
    const data=mollyEditor.projectManager.serializeProject(mollyEditor.activeProjectId);
    await Promise.all([autoVersion(data),autoVersion(data)]);
    const rows=await access('readonly',idx=>idx.getAll());
    const versions=rows.filter(x=>x.auto===data.draftId);
    const snapshot=await access('readonly',(_,docs)=>docs.get(versions[0].id));
    localStorage.removeItem('studio-auto-versions');
    return [versions.length,snapshot.layers.at(-1).frameTicks];
  });
  assert.deepEqual(version,[1,5]);
  await run('tutorial');
  for(let i=0;i<3;i++)await dialog.getByText('Далее',{exact:true}).click();
  await dialog.getByText('Создать пример').click();await dialog.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>mollyEditor.projects.length),2);
  assert.deepEqual(win.__testErrors,[]);
  await win.loadFile(path.join(root,'src/renderer/editor.html'),{query:{new:'true',type:'title',name:'Light'}});await settle(win);
  await run('lighting');await dialog.getByText('Закат',{exact:true}).click();await snap('lighting');
  await dialog.getByText('Применить',{exact:true}).click();await dialog.waitFor({state:'hidden'});
  await page.waitForFunction(()=>mollyEditor.getActiveProject()?.titleData.yaw===-18);
  assert.deepEqual(win.__testErrors,[]);
  console.log('PASS profiles, resources, inventory, tutorial, color and frame exports');
 }catch(error){console.error(error,win?.__testErrors);if(win?.page)console.log(await win.page.locator('.studio-dialog').textContent().catch(()=>''));process.exitCode=1;}
 finally{win?.destroy();app.exit(process.exitCode||0);}
})();
