const path=require('node:path'),fs=require('node:fs/promises'),assert=require('node:assert/strict');
const {app,root,ready,makeWindow,settle}=require('./lib/electron-harness.cjs');
(async()=>{
 let win;
 try{
  await ready();win=makeWindow(1280,800);
  await win.loadFile(path.join(root,'src/renderer/editor.html'),{query:{new:'true',type:'canvas',width:'32',height:'32',name:'Studio'}});
  await win.showInactive();await settle(win);
  const page=win.page;page.setDefaultTimeout(10000);
  const dialog=page.locator('.studio-dialog');
  const run=async id=>{
    await page.keyboard.press('Control+k');
    await dialog.locator('[data-studio="'+id+'"]').click();
  };
  const snap=async file=>{await settle(win);await fs.writeFile(path.join(root,'.test-output',file+'.png'),await page.screenshot());};
  const apply=async()=>{await dialog.getByText('Применить',{exact:true}).click();await dialog.waitFor({state:'hidden'});};
  await run('ink');
  await dialog.locator('input[type=number]').fill('60');
  await dialog.locator('input[type=checkbox]').check();
  await dialog.locator('select').first().selectOption('4');
  await dialog.locator('select').last().selectOption('custom');
  await dialog.locator('.studio-stamp button').nth(19).click();await snap('ink');await apply();
  assert.deepEqual(await page.evaluate(()=>{
    const a=mollyEditor,t=a.tools.tools.brush;
    return [a.tools.ink.smooth,a.tools.ink.tip[19],t.strokeSize(12,{pointerType:'pen',pressure:.25}),t.getSymmetryPoints(4,4,1,32,32).length];
  }),[60,'1',3,4]);
  await page.evaluate(()=>{
    const a=mollyEditor,m=a.layerManager,l=m.addLayer('Base');
    l.ctx.fillStyle='#ff0000';l.ctx.fillRect(6,5,12,12);l.invalidateSource();
    const upper=m.addLayer('Top');upper.ctx.fillStyle='#0000ff';upper.ctx.fillRect(12,10,15,17);upper.invalidateSource();a.bus.emit('CANVAS_UPDATED');
  });
  const pixel=(x,y)=>page.evaluate(([x,y])=>{const a=mollyEditor;a.renderer.render();return [...a.renderer.ctx.getImageData(x,y,1,1).data];},[x,y]);
  await run('clip');assert.deepEqual(await pixel(13,11),[0,0,255,255]);assert.equal((await pixel(20,20))[3],0);
  await page.evaluate(()=>mollyEditor.history.undo());assert.equal((await pixel(20,20))[3],255);
  await page.evaluate(()=>mollyEditor.history.redo());
  await page.evaluate(()=>{const m=mollyEditor.layerManager;m.selectedLayerIds=new Set(m.layers.slice(-2).map(l=>l.id));});
  await run('links');
  assert.equal(await page.evaluate(()=>{const a=mollyEditor,m=a.layerManager;m.selectedLayerIds.clear();return a.tools.tools.move.getMoveTargets(m.getActiveLayer()).length;}),2);
  await run('smart');
  await run('warp');
  await dialog.locator('input').first().fill('32.5');
  await dialog.locator('input').nth(1).fill('20');
  await dialog.locator('input').nth(2).fill('30');
  await snap('warp');await apply();
  await page.evaluate(()=>mollyEditor.history.undo());
  await run('adjustment');await dialog.locator('select').selectOption('invert');await dialog.locator('input').fill('100');await apply();
  assert.deepEqual(await pixel(13,11),[255,255,0,255]);
  await page.evaluate(async()=>{
    const a=mollyEditor,m=a.projectManager;
    await m.prepareProjectForSave(a.getActiveProject());
    await m.deserializeProject(structuredClone(m.serializeProject()),'');
  });
  assert.deepEqual(await pixel(13,11),[255,255,0,255]);
  assert.equal(await page.evaluate(()=>mollyEditor.layerManager.layers.some(l=>l.smart&&l.link&&l.clipped)),true);
  await run('layout');await dialog.locator('[data-dock="tab"]').first().click();
  await dialog.locator('[data-dock="tab"]').first().click();
  await dialog.locator('[data-dock="float"]').nth(2).click();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.dock-tabs button').count(),2);
  await page.locator('.dock-tabs button').first().click();
  await page.evaluate(()=>mollyEditor.settingsManager.set('liquidGlassEnabled',true));
  await snap('docks');
  const floating=page.locator('.dock-float');
  const initial=await floating.boundingBox();
  await page.mouse.move(initial.x+130,initial.y+14);await page.mouse.down();
  await page.mouse.move(initial.x+280,initial.y+48,{steps:6});await page.mouse.up();
  assert.ok((await floating.boundingBox()).x>initial.x+100);
  await run('layout');
  const pop=page.context().waitForEvent('page');
  await dialog.locator('[data-dock="external"]').nth(1).click();
  await settle(win);
  const child=await pop;child.setDefaultTimeout(8000);
  await child.waitForURL('molly://app/panel.html',{timeout:8000});
  await child.locator('#dock-surface .layer-item').first().waitFor();
  const count=await page.evaluate(()=>mollyEditor.layerManager.layers.filter(l=>l.visible).length);
  await child.locator('.layer-vis-btn').first().click();
  await page.waitForFunction(n=>mollyEditor.layerManager.layers.filter(l=>l.visible).length===n-1,count);
  await child.close();
  await run('layout');
  const next=page.context().waitForEvent('page');
  await dialog.locator('[data-dock="external"]').nth(2).click();
  const colorWindow=await next;
  colorWindow.setDefaultTimeout(9000);
  const picker=colorWindow.locator('#picker-sb-canvas');
  await picker.waitFor();
  await picker.click();
  const result=await page.evaluate(()=>[mollyEditor.colorPicker.sat,mollyEditor.colorPicker.val]);
  assert.ok(Math.abs(result[0]-50)<2&&Math.abs(result[1]-50)<2);
  await colorWindow.close();
  assert.equal(await dialog.locator('canvas').count(),0);

  assert.deepEqual(win.__testErrors,[]);
  console.log('PASS brush, clipping, history, links, warp, adjustments, MLST, dock tabs and secondary window');
 }catch(error){console.error(error,win?.__testErrors);process.exitCode=1;}
 finally{win?.destroy();app.exit(process.exitCode||0);}
})();

