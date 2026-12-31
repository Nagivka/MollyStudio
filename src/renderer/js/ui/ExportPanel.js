import {numberFieldHTML,switchHTML,numberValue} from './Controls.mjs';
import {fileErrorMessage} from '../core/FileErrors.mjs';
import {recordFailure} from '../core/Performance.mjs';
import {bindAttribute, bindText} from '../core/Locale.mjs';
import {drawLayers} from '../graphics/LayerCompositing.js';
import {getExportRegion,prepareExportCanvas} from '../graphics/ExportImage.js';
import {safeFileStem} from '../core/FileNames.mjs';
import {createExportArchive} from '../graphics/ExportArchive.mjs';
import {inspectExportLayers} from '../graphics/ExportDiagnostics.mjs';
import {paintFittedPixelPreview,alignPixelPreview,watchPixelRatio} from '../graphics/PixelPreview.mjs';

const frame=()=>new Promise(resolve=>setTimeout(resolve,0));
const blobOf=canvas=>new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Не удалось закодировать PNG.')),'image/png'));
const base64=bytes=>{let text='';for(let i=0;i<bytes.length;i+=24576)text+=String.fromCharCode(...bytes.subarray(i,i+24576));return btoa(text);};

export default class ExportPanel {
    constructor(app){this.app=app;this.options=null;this.busy=false;this.previewGeneration=0;this.titleOptions=new WeakMap();}

    create(){
        if(this.dialog)return;
        const dialog=document.createElement('dialog');dialog.className='export-dialog';dialog.setAttribute('aria-labelledby','export-heading');
        dialog.innerHTML=`<header><h2 id="export-heading"><!--i18n-->Экспорт изображений</h2><button type="button" class="md-icon-btn" data-export="close" aria-label="Закрыть экспорт" data-i18n-aria-label="%D0%97%D0%B0%D0%BA%D1%80%D1%8B%D1%82%D1%8C%20%D1%8D%D0%BA%D1%81%D0%BF%D0%BE%D1%80%D1%82"><i class="material-symbols-rounded" aria-hidden="true">close</i></button></header>
        <div class="export-body"><section class="export-controls" aria-label="Параметры экспорта" data-i18n-aria-label="%D0%9F%D0%B0%D1%80%D0%B0%D0%BC%D0%B5%D1%82%D1%80%D1%8B%20%D1%8D%D0%BA%D1%81%D0%BF%D0%BE%D1%80%D1%82%D0%B0">
        <label class="prop-field-block"><span><!--i18n-->Что экспортировать</span><select class="md-select" data-export="source"><option value="project"><!--i18n-->Весь проект</option><option value="molly-layers"><!--i18n-->Слои для MollyPrefixes (ZIP)</option></select></label>
        <div data-export="title-fields" hidden>
            <div class="export-fields">${numberFieldHTML({label:'Ширина PNG',attribute:'data-export',attributeValue:'titleResolution',min:1,max:16384,value:2048})}
            <label class="prop-field-block"><span><!--i18n-->Форма изображения</span><select class="md-select" data-export="titleOutput"><option value="auto"><!--i18n-->По надписи</option><option value="square"><!--i18n-->Квадрат</option><option value="custom"><!--i18n-->Свой размер</option></select></label></div>
            <div data-export="title-height" hidden>${numberFieldHTML({label:'Высота PNG',attribute:'data-export',attributeValue:'titleHeight',min:1,max:16384,value:1152})}</div>
        </div>
        <div class="export-fields" data-export="format-fields"><label class="prop-field-block"><span><!--i18n-->Масштаб PNG</span><select class="md-select" data-export="scale">${[1,2,3,4,8,16].map(n=>`<option value="${n}">${n}×</option>`).join('')}</select></label></div>
        ${switchHTML("data-export","Обрезать прозрачные поля",false,"trim")}
        </section><section class="export-preview" aria-label="Предпросмотр результата" data-i18n-aria-label="%D0%9F%D1%80%D0%B5%D0%B4%D0%BF%D1%80%D0%BE%D1%81%D0%BC%D0%BE%D1%82%D1%80%20%D1%80%D0%B5%D0%B7%D1%83%D0%BB%D1%8C%D1%82%D0%B0%D1%82%D0%B0"><div class="export-image-box"><canvas data-export="canvas"></canvas></div><output data-export="dimensions" role="status"></output><p class="prop-help-text" data-export="description"></p><ol data-export="files" aria-label="Примеры имён файлов" data-i18n-aria-label="%D0%9F%D1%80%D0%B8%D0%BC%D0%B5%D1%80%D1%8B%20%D0%B8%D0%BC%D1%91%D0%BD%20%D1%84%D0%B0%D0%B9%D0%BB%D0%BE%D0%B2"></ol></section></div>
        <p data-export="error" class="export-error" role="alert" hidden></p><div data-export="progress-panel" hidden><progress data-export="progress" max="1" value="0"></progress><p data-export="status" role="status"></p></div>
        <footer><button type="button" class="md-btn outlined" data-export="cancel"><!--i18n-->Закрыть</button><button type="button" class="md-btn primary" data-export="save"><i class="material-symbols-rounded" aria-hidden="true">download</i><!--i18n--> Сохранить</button></footer>`;
        document.body.append(dialog);this.dialog=dialog;
        const imageBox=dialog.querySelector('.export-image-box');let layoutKey='';
        const resized=()=>{
            const key=[imageBox.clientWidth,devicePixelRatio,innerWidth<=640].join(':');
            if(key===layoutKey)return;layoutKey=key;
            if(dialog.open&&this.context&&!this.busy){clearTimeout(this.previewTimer);this.previewTimer=setTimeout(()=>this.preview(),80);}
        };
        this.previewObserver=new ResizeObserver(resized);this.previewObserver.observe(imageBox);watchPixelRatio(resized);
        dialog.addEventListener('scroll',()=>alignPixelPreview(this.get('canvas')),{capture:true,passive:true});
        this.warnings=document.createElement('ul');this.warnings.className='export-warnings';bindAttribute(this.warnings, "aria-label", 'Проверка перед экспортом');this.warnings.hidden=true;
        this.get('error').before(this.warnings);
        this.get('close').addEventListener('click',()=>this.close());this.get('cancel').addEventListener('click',()=>this.close());
        this.get('save').addEventListener('click',()=>this.run());
        dialog.addEventListener('cancel',event=>{event.preventDefault();this.close();});
        dialog.addEventListener('close',()=>{if(dialog.open)return;clearTimeout(this.previewTimer);this.previewGeneration++;this.context=null;const canvas=this.get('canvas');canvas.width=canvas.height=1;this.returnFocus?.isConnected&&this.returnFocus.focus({preventScroll:true});});
        dialog.addEventListener('input',()=>{clearTimeout(this.previewTimer);this.previewTimer=setTimeout(()=>this.preview(),90);});
        dialog.addEventListener('change',()=>{clearTimeout(this.previewTimer);this.preview();});
    }

    get(key){return this.dialog.querySelector(`[data-export="${key}"]`);}

    async open(source='project',repeat=false){
        if(this.busy)return false;
        if(this.app.tools.finishDocument({preserveSelection:true})===false||this.app.prefixEditor?.commitPendingEdit?.()===false)return false;
        this.create();const project=this.app.getActiveProject();if(!project)return false;
        try {
            // Export composites the live layers, so it does not need MLST PNG caches.
            await this.app.projectManager.prepareProject(project, {encodeImages: false});
        } catch (error) {
            this.app.showToast(error.message, 'error');
            return false;
        }
        if (this.app.getActiveProject() !== project || this.busy) return false;
        // The user can start another gesture while the template or fonts load.
        if (this.app.tools.finishDocument({preserveSelection: true}) === false ||
            this.app.prefixEditor?.commitPendingEdit?.() === false) return false;
        this.context={id:project.id,revision:this.app.projectManager.getRevision(project.id),name:project.name,type:project.type,layers:[...this.app.layerManager.getLayers()],config:{...this.app.config},prefixData:project.type==='prefix'?structuredClone(project.prefixData):null,titleData:project.type==='title'?structuredClone(project.titleData):null};
        const controls=this.get('source');
        controls.querySelector('[value="molly-layers"]').hidden=project.type!=='prefix';
        const defaults={source,scale:project.type==='title'?1:this.app.settingsManager.get('exportScale')||1,trim:this.app.settingsManager.get('exportTrim')===true,
            titleResolution:project.titleData?.resolution||2048,titleHeight:project.titleData?.outputHeight||1152,titleOutput:project.titleData?.output||'auto',titlePadding:project.titleData?.padding??24,...this.titleOptions.get(project)};
        const options=repeat&&this.last?{...defaults,...this.last}:defaults;
        options.source=project.type==='prefix'&&options.source==='molly-layers'?'molly-layers':'project';
        if(project.type==='title'){options.scale=1;options.trim=false;}
        for(const [key,value] of Object.entries(options)){const control=this.get(key);if(control)control.type==='checkbox'?control.checked=value:control.value=String(value);}
        this.dialog.classList.toggle('title-export',project.type==='title');
        this.get('title-fields').hidden=project.type!=='title';
        this.get('scale').closest('label').hidden=project.type==='title';
        this.get('source').closest('label').hidden=project.type!=='prefix';
        this.get('trim').closest('label').hidden=project.type==='title';
        this.returnFocus=document.activeElement;this.get('error').hidden=true;this.get('progress-panel').hidden=true;
        if(!this.dialog.open)this.dialog.showModal();
        this.get(project.type==='title'?'titleResolution':project.type==='prefix'?'source':'scale').focus();
        await this.preview();return true;
    }

    read(){
        const split=this.context?.type==='prefix'&&this.get('source').value==='molly-layers';
        const result={source:split?'molly-layers':'project',format:split?'zip':'png',scale:Number(this.get('scale').value),trim:this.get('trim').checked};
        if(result.source==='molly-layers'){result.scale=1;result.trim=false;}
        if(this.context?.type!=='title'&&![1,2,3,4,8,16].includes(result.scale))throw Error('Проверьте числовые параметры экспорта.');
        if(this.context?.type==='title'){
            result.source='project';result.scale=1;result.trim=false;
            result.titleResolution=numberValue(this.get('titleResolution'));result.titleOutput=this.get('titleOutput').value;
            result.titleHeight=result.titleOutput==='custom'?numberValue(this.get('titleHeight')):1152;
            result.titlePadding=24;
            if(result.titleResolution===null||result.titleHeight===null||!['auto','square','custom'].includes(result.titleOutput))throw Error('Проверьте числовые параметры экспорта.');
        }
        return result;
    }

    entries(options){
        const context=this.context;
        if(options.source==='molly-layers')return [{name:'background',layer:'background'},{name:'text',layer:'text'}];
        return [{name:context.name}];
    }

    source(entry,options,preview=false){
        this.assertContext();
        const c=this.context;
        if(c.type==='title'){
            const result=this.app.titleEditor.renderer.render({...c.titleData,
                resolution:options.titleResolution??c.titleData.resolution,outputHeight:options.titleHeight??c.titleData.outputHeight,output:options.titleOutput??c.titleData.output,padding:options.titlePadding??c.titleData.padding},{maxSize:preview?640:null});
            result.canvas.dataset.exportWidth=String(result.width);result.canvas.dataset.exportHeight=String(result.height);return result.canvas;
        }
        if(options.source==='molly-layers'){
            const {canvas}=this.app.prefixEditor.renderer.render(c.prefixData,entry.layer);
            if(canvas.width>256||canvas.height>256){
                canvas.width=canvas.height=1;
                throw Error('Слои MollyPrefixes должны помещаться на холсте 256 × 256.');
            }
            const pixels=canvas.getContext('2d',{willReadFrequently:true}).getImageData(0,0,canvas.width,canvas.height).data;
            if(!pixels.some((value,index)=>index%4===3&&value!==0)){
                canvas.width=canvas.height=1;
                throw Error(entry.layer==='text'?'Введите текст префикса.':'Включите фон или рамку префикса.');
            }
            return canvas;
        }
        const canvas=document.createElement('canvas');canvas.width=c.config.width;canvas.height=c.config.height;
        try { drawLayers(canvas.getContext('2d',{willReadFrequently:true}),c.layers);return canvas; }
        catch (error) { canvas.width=canvas.height=1;throw error; }
    }

    assertContext(){
        if(!this.context||this.app.activeProjectId!==this.context.id||this.app.projectManager.getRevision(this.context.id)!==this.context.revision)throw Error('Проект изменился. Закройте и откройте экспорт заново.');
    }

    async preview(){
        if(!this.context||this.busy)return;
        const generation=++this.previewGeneration;this.get('error').hidden=true;this.get('save').disabled=true;
        this.get('title-height').hidden=this.context.type!=='title'||this.get('titleOutput').value!=='custom';
        let previewSource=null;
        try{
            const options=this.read(),entries=this.entries(options);
            const diagnostics=this.context.type==='title'?[]:inspectExportLayers(this.context.layers,this.context.config);
            if(this.context.type!=='title'&&this.app.layerManager.isolatedLayerId)diagnostics.unshift('Включена изоляция. Экспорт учитывает обычную видимость всех слоёв проекта.');
            this.warnings.replaceChildren(...diagnostics.map(message=>{const li=document.createElement('li');bindText(li,message);return li;}));
            this.warnings.hidden=!diagnostics.length;
            const split=options.source==='molly-layers';
            this.get('trim').closest('label').hidden=split||this.context.type==='title';
            this.get('scale').closest('label').hidden=split||this.context.type==='title';
            if(split)await this.app.prefixEditor.renderer.load();
            if(generation!==this.previewGeneration||!this.context)return;
            const source=previewSource=this.source(entries[0],options,true);
            if(split){
                const text=this.source(entries[1],options,true);
                try{source.getContext('2d').drawImage(text,0,0);}
                finally{text.width=text.height=1;}
            }
            const region=getExportRegion(source,options.trim),width=(Number(source.dataset.exportWidth)||region.width)*options.scale,height=(Number(source.dataset.exportHeight)||region.height)*options.scale;
            if(width>16384||height>16384||width*height>64*1024*1024)throw Error('Результат слишком велик. Уменьшите масштаб.');
            const preview=this.get('canvas'),box=this.dialog.querySelector('.export-image-box'),boxStyle=getComputedStyle(box);
            const maxWidth=Math.max(1,Math.min(parseFloat(boxStyle.getPropertyValue('--layout-preview-width'))||400,box.clientWidth-parseFloat(boxStyle.paddingLeft)-parseFloat(boxStyle.paddingRight))),maxHeight=parseFloat(boxStyle.getPropertyValue('--layout-preview-height'))||270;
            if(this.context.type==='title'){
                const fit=Math.min(maxWidth/source.width,maxHeight/source.height),ratio=devicePixelRatio||1;
                preview.width=Math.max(1,Math.round(source.width*fit*ratio));preview.height=Math.max(1,Math.round(source.height*fit*ratio));
                const ctx=preview.getContext('2d');ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(source,0,0,preview.width,preview.height);
                preview.style.width=preview.width/ratio+'px';preview.style.height=preview.height/ratio+'px';alignPixelPreview(preview);
            }else paintFittedPixelPreview(preview,source,{region,maxWidth,maxHeight});
            source.width=source.height=1;preview.style.aspectRatio=preview.width+'/'+preview.height;
            Promise.allSettled(this.dialog.getAnimations().map(animation=>animation.finished)).then(()=>{if(this.dialog.open)alignPixelPreview(preview);});
            bindText(this.get('dimensions'),entries.length>1?'{0} × {1} px · {2} изображений':'{0} × {1} px',{0:width,1:height,2:entries.length});
            bindText(this.get('description'), split?'ZIP содержит фон и белый текст на одинаковых прозрачных холстах. Цвет фона задаётся в MollyPrefixes.':'PNG сохраняет прозрачность; шахматный фон в файл не входит.');
            const names=entries.map(entry=>safeFileStem(entry.name)+'.png'),list=this.get('files');list.replaceChildren();
            for(const name of names){const li=document.createElement('li');li.textContent=name;list.append(li);}
            this.get('save').disabled=false;
            if(this.context.type==='title')this.titleOptions.set(this.app.getActiveProject(),{titleResolution:options.titleResolution,titleHeight:this.get('titleHeight').value,titleOutput:options.titleOutput,titlePadding:options.titlePadding});
        }catch(error){
            if(generation===this.previewGeneration){
                const preview=this.get('canvas');
                preview.width=preview.height=1;
                for(const key of ['dimensions','description','files'])this.get(key).replaceChildren();
                bindText(this.get('error'), error.message);this.get('error').hidden=false;
            }
        }
        finally{if(previewSource)previewSource.width=previewSource.height=1;}
    }

    close(){if(this.writing)return;if(this.busy){this.cancelled=true;bindText(this.get('status'), 'Отмена после текущего изображения…');return;}this.dialog.close();}

    assertRunning(){
        if(this.cancelled)throw new DOMException('Экспорт отменён.','AbortError');
        this.assertContext();
    }

    async run(){
        if(this.busy||!this.context)return false;
        this.busy=true;this.cancelled=false;this.previewGeneration++;this.get('error').hidden=true;
        const controls=[...this.dialog.querySelectorAll('input,select,textarea,[data-export="save"]')],disabled=controls.map(c=>c.disabled);controls.forEach(c=>c.disabled=true);
        bindText(this.get('cancel'), 'Отменить');this.get('progress-panel').hidden=false;
        try{
            const options=this.read(),entries=this.entries(options),names=entries.map(entry=>safeFileStem(entry.name)+'.png'),files=[],manifest={version:1,images:[]};
            let payloadBytes=0;
            for(let index=0;index<entries.length;index++){
                this.assertRunning();
                bindText(this.get('status'), "Подготовка {0} из {1}: {2}", {0: index+1, 1: entries.length, 2: names[index]});this.get('progress').value=index/entries.length;await frame();
                this.assertRunning();
                const source=this.source(entries[index],options);let output;
                try{
                    const region=getExportRegion(source,options.trim);output=prepareExportCanvas(source,{scale:options.scale,region});
                    source.width=source.height=1;
                    const blob=await blobOf(output);this.assertRunning();payloadBytes+=blob.size;
                    if(payloadBytes>96*1024*1024)throw Error('Набор превышает 96 МБ. Экспортируйте меньшими частями.');
                    manifest.images.push({file:names[index],width:output.width,height:output.height,sourceX:region.x,sourceY:region.y});
                    files.push({name:names[index],data:new Uint8Array(await blob.arrayBuffer())});
                }finally{source.width=source.height=1;if(output)output.width=output.height=1;}
            }
            let bytes,extension;
            if(options.format==='zip'){bytes=createExportArchive([...files,{name:'manifest.json',data:JSON.stringify(manifest,null,2)}]);extension='zip';}
            else{bytes=files[0].data;extension='png';}
            this.assertRunning();
            bindText(this.get('status'), 'Выберите место сохранения');this.get('progress').value=1;
            const filename=extension==='png'?names[0]:safeFileStem(this.context.name)+'_export.zip';
            const saved=await this.saveBytes(bytes,filename,extension);
            if(!saved){bindText(this.get('status'), 'Сохранение отменено. Файл не записан.');return false;}
            this.last={...options};bindText(this.get('status'), "Сохранено {0} изображений: {1}", {0: entries.length, 1: saved});this.app.showToast('Экспорт завершён','check_circle');return {file:saved,count:entries.length,manifest};
        }catch(error){bindText(this.get('status'), error.name==='AbortError'?'Экспорт отменён.': 'Экспорт не завершён.');if(error.name!=='AbortError'){bindText(this.get('error'), error.message);this.get('error').hidden=false;}return false;}
        finally{this.busy=false;this.writing=false;controls.forEach((c,index)=>c.disabled=disabled[index]);bindText(this.get('cancel'), 'Закрыть');}
    }

    async saveBytes(bytes,name,extension){
        const api=window.desktopAPI;
        if(api){
            const result=await api.showSaveDialog({title:'Экспорт изображений',defaultPath:name,filters:[{name:extension==='png'?'Изображение PNG':extension==='zip'?'Архив ZIP':extension.toUpperCase(),extensions:[extension]}]});
            if(result.canceled||!result.filePath||this.cancelled)return false;
            this.writing=true;
            try{bindText(this.get('status'), 'Запись файла…');await api.writeFile(result.filePath,base64(bytes),'base64');return result.filePath.split(/[\\/]/).pop();}
            catch(error){recordFailure('export',error);throw new Error(fileErrorMessage(error,'export'));}
            finally{this.writing=false;}
        }
        const url=URL.createObjectURL(new Blob([bytes],{type:({svg:'image/svg+xml',zip:'application/zip',json:'application/json'})[extension]||'image/'+extension}));
        try{const a=document.createElement('a');a.href=url;a.download=name;a.click();return name;}
        finally{setTimeout(()=>URL.revokeObjectURL(url),30000);}
    }
}
