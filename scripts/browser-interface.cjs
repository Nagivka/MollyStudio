const {chromium,firefox,webkit}=require('playwright-core');
const path=require('node:path'),fs=require('node:fs/promises');
// Run with node scripts/browser-interface.cjs [chrome firefox webkit].
const root=path.resolve(__dirname,'../src/renderer'),out=path.resolve(__dirname,'../.test-output/web-qa');
// Exercise only browser features. Native file dialogs and IPC are tested in Electron.
// All URLs are fulfilled from renderer assets, with no local server or network access.
const pages=['index','settings','new-project','buttons','canvas','prefix','gui','title'];
async function check(engine){
 const browser=await ({chrome:chromium,firefox,webkit})[engine].launch(engine==='chrome'?{channel:'chrome'}:{});
 const report=[];
 try{
 for(const name of pages){
 const page=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce'});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message.slice(0,160)));
 await page.route('**/*',async route=>{
   const url=new URL(route.request().url()),file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
   if(url.origin!=='https://molly.test'||!file.startsWith(root+path.sep))return route.abort();
   try{await route.fulfill({path:file,...(/\.m?js$/.test(file)?{contentType:'application/javascript'}:{})});}catch{await route.abort().catch(()=>{});}
 });
 const editor=pages.indexOf(name)>=4;
 try{
 await page.goto('https://molly.test/'+(editor?'editor.html?new=true&type='+name+'&width=32&height=32&name=QA':name+'.html'),{timeout:30000});
 await page.evaluate(async()=>{
   const {default:Settings}=await import(new URL('./js/core/SettingsManager.js', location.href).href);
   window.qa=window.mollyEditor?.settingsManager||new Settings();qa.set('animationsEnabled',false);
   await document.fonts.ready;
 });
 if(editor)await page.waitForFunction(()=>window.mollyEditor?.getActiveProject?.(),null,{timeout:5000});
 if(editor) await page.evaluate(async()=>{
   const project=mollyEditor.getActiveProject();
   await Promise.all([project.prefixLoadPromise,project.templateLoadPromise]);
 });
 for (const [theme,glass,width,height] of [['dark',false,1280,800],['dark',true,1280,800],['light',true,880,620],['light',false,880,620]]){
  await page.setViewportSize({width,height});
  await page.evaluate(async({theme,glass})=>{
   qa.set('theme',theme);qa.set('liquidGlassEnabled',glass);
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  },{theme,glass});
  await page.evaluate(()=>document.fonts.ready);
  const metrics=await page.evaluate(()=>{
   const doc=document.documentElement,visible=[...document.querySelectorAll('button,input,select,textarea')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility==='visible');
   const unlabelled=visible.filter(e=>!e.labels?.length&&!e.title&&!e.getAttribute('aria-label')&&!e.getAttribute('aria-labelledby')&&!e.textContent.trim()&&!e.placeholder).map(e=>e.id||e.className);
   return {theme:doc.dataset.theme,glass:doc.hasAttribute('data-liquid-glass'),width:innerWidth,overflow:doc.scrollWidth-innerWidth,controls:visible.length,unlabelled,filtered:[...document.querySelectorAll('canvas')].filter(e=>getComputedStyle(e).filter!=='none').length};
  });
  if(theme!==metrics.theme||glass!==metrics.glass||metrics.overflow>2||!metrics.controls||metrics.filtered||metrics.unlabelled.length)errors.push(JSON.stringify(metrics));
  report.push({name,...metrics});
  if(name==='canvas'){
   const handle=page.locator('#right-panel-resizer');
   await handle.press('Home',{timeout:2500});
   if(await handle.getAttribute('aria-valuenow')!==await handle.getAttribute('aria-valuemin'))errors.push('Home on inspector failed');
   await handle.press('Enter');
   await page.evaluate(async()=>{
    const app=window.mollyEditor;
    const toast=app.showToast('QA','error',0);
    if(!toast.querySelector('[role="alert"]'))throw Error('Missing error announcement');
    toast.remove();
   });
  }
  if(name==='settings'){
   await page.locator('#settings-tab-effects').click({timeout:3000});
   await page.locator('#settings-tab-effects').press('Home');
   if(!await page.locator('[role="tab"][aria-selected="true"]').count())errors.push('No active settings tab');
  }
  if(name==='prefix'){
   await page.waitForFunction(()=>document.querySelectorAll('#prefix-editor .bitmap-font-sample[data-preview-scale]').length===4,null,{timeout:5000});
   const fits=await page.evaluate(()=>[...document.querySelectorAll('#prefix-editor .bitmap-font-sample')].every(canvas=>{
    const box=canvas.getBoundingClientRect(),button=canvas.parentElement.getBoundingClientRect();
    return box.left>=button.left && box.right<=button.right && Math.abs(box.width*devicePixelRatio-canvas.width)<.1;
   }));
   if(!fits)errors.push('Bitmap font samples overflow or have been resampled');
  }
  if(name==='title'){
   await page.waitForFunction(()=>window.mollyEditor.titleEditor.renderer.count>0,null,{timeout:10000});
   const scene=page.locator('.title-webgl-canvas');
   const {PNG}=require('pngjs');
   const {data,width,height}=PNG.sync.read(await scene.screenshot({timeout:10000}));
   // Check the compositor, not just WebGL readPixels. The default title spans
   // the centre of the viewport and contrasts with the stage in either theme.
   let foreground=0;
   for(let y=Math.floor(height*.35);y<height*.65;y++){
    for(let x=Math.floor(width*.15);x<width*.85;x++){
     if(Math.abs(data[(y*width+x)*4]-data[0])>30)foreground++;
    }
   }
   if(foreground<width)errors.push('Empty 3D viewport in '+theme);
  }
  if(glass)await page.screenshot({path:path.join(out,[engine,name,theme].join('-')+'.png'),timeout:10000});
 }
 if(name==='canvas'){
  const failures=await page.evaluate(async()=>{
   const app=window.mollyEditor, manager=app.layerManager;
   const layer=manager.addLayer('PNG test');
   layer.ctx.fillStyle='#ac2f1380';
   layer.ctx.fillRect(3,4,8,9);
   layer.invalidateSource();
   manager.addGroup('QA');
   const png=app.renderer.exportToPNG(),source=layer.canvas.toDataURL(),failures=[];
   if(!png?.startsWith('data:image/png;'))throw Error('No PNG');
   for(const theme of ['dark','oled','midnight','forest','amethyst','light','light-nord','light-warm','light-rose','light-mint','minecraft','light-minecraft']){
    for(const glass of [false,true]){
     qa.set('theme',theme);
     qa.set('liquidGlassEnabled',glass);
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
     if(document.documentElement.hasAttribute('data-liquid-glass')!==(glass&&!theme.includes('minecraft')) ||
        source!==layer.canvas.toDataURL() || png!==app.renderer.exportToPNG()) failures.push('Theme or PNG mismatch '+theme+' '+glass);
    }
   }
   return failures;
  });
  errors.push(...failures);
 }
 }catch(e){errors.push(e.message.slice(0,260))}
 finally{console.log(engine,name,JSON.stringify([...new Set(errors)]).slice(0,450));if(errors.length)process.exitCode=1;report.push({name,errors});await page.close();}
 }
 }finally{await fs.writeFile(path.join(out,engine+'.json'),JSON.stringify(report,null,2));await browser.close();}
}
(async()=>{await fs.mkdir(out,{recursive:true});const engines=process.argv.slice(2);for(const engine of engines.length?engines:['chrome','firefox','webkit'])await check(engine)})().catch(e=>{console.error(e);process.exitCode=1});

