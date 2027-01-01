import {isObjectLocked} from '../core/ObjectProperties.mjs';
import {getLanguage} from '../core/Locale.mjs';
import {DrawCommand} from '../core/Commands.js';

const t=(ru,en)=>getLanguage()==='en'?en:ru;
export const label=i=>t(i.name,i.en)||i.id;
const canvas=(width,height=width)=>Object.assign(document.createElement('canvas'),{width,height});
async function decode(url){
    const image=new Image();image.src=url;await image.decode();return image;
}
const node=(tag,text='',className='')=>Object.assign(document.createElement(tag),{textContent:text,className});
function button(text,fn,primary=false){
    const b=node('button',text,'md-btn '+(primary?'primary':'tonal'));b.type='button';
    b.onclick=async()=>{
        if(b.disabled)return;
        b.disabled=true;
        try{await fn();}catch(err){
            if(err.name!=='AbortError'){
                const status=b.closest('dialog')?.querySelector('[role=status]');
                if(status)status.textContent=err.message;else window.mollyEditor.showToast(err.message,'error');
            }
        }finally{b.disabled=false;}
    };
    return b;
}
function select(entries,value){
    const n=node('select','','md-select');
    for(const [key,name] of entries)n.add(new Option(name,key));
    n.value=String(value);
    return n;
}
function field(name,control){
    const l=node('label',name);l.append(control);return l;
}
function row(...children){
    const el=node('div','','resource-row');el.append(...children);return el;
}
function modal(name){
    const dialog=node('dialog','','resource-editor'),heading=node('h2',name);
    const status=node('p');status.setAttribute('role','status');
    dialog.setAttribute('aria-label',name);
    const close=button(t('Закрыть','Close'),()=>dialog.close());
    const body=node('div','','resource-body');
    dialog.append(row(heading,close),body,status);document.body.append(dialog);
    dialog.onclose=()=>dialog.remove();
    dialog.addEventListener('keydown',e=>e.stopPropagation());
    dialog.showModal();
    return {body,dialog,status};
}
function fit(image,size){
    const scale=size/Math.max(image.width,image.height);
    const dest=canvas(Math.max(1,Math.round(image.width*scale)),Math.max(1,Math.round(image.height*scale)));
    const ctx=dest.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.drawImage(image,0,0,dest.width,dest.height);
    return dest;
}
function replaceImage(app,image,layer){
    if(!layer||layer!==app.layerManager.getActiveLayer()||layer.isBase||isObjectLocked(layer,app.layerManager.layers)||!app.layerManager.isInIsolation(layer.id)||layer.isGroup||layer.type!=='bitmap'||layer.buttonData||app.tools.finishDocument({preserveSelection:true})===false)throw Error(t('Выберите незаблокированный растровый слой','Select an unlocked bitmap layer'));
    const box=layer.sourceRect||layer.getBounds();
    if(!box)throw Error(t('Пустой слой','Empty layer'));
    const before=layer.getImageData();
    const mapping=layer.sourceCanvas?.resourceMatrix;
    const src=mapping?canvas(layer.sourceCanvas.width,layer.sourceCanvas.height):canvas(image.width,image.height);
    const ctx=src.getContext('2d');ctx.imageSmoothingEnabled=false;
    if(mapping){ctx.setTransform(...mapping);src.resourceMatrix=mapping.slice();}
    ctx.drawImage(image,0,0,mapping?1:src.width,mapping?1:src.height);
    try{
        layer.clear(false);layer.ctx.imageSmoothingEnabled=false;
        layer.ctx.drawImage(src,box.x,box.y,box.w??box.width,box.h??box.height);
        layer.setMasterSource(src,box);
        app.history.push(new DrawCommand(layer,before,layer.getImageData(),t('Замена ресурса','Replace resource'),'category'));
    }catch(err){layer.putImageData(before);throw err;}
    app.bus.emit('CANVAS_UPDATED');app.bus.emit('LAYER_ACTIVE_CHANGED',layer);
}
export function installPreview(panel){
    document.addEventListener('molly-language-changed',()=>{panel.renderCategories();panel.renderItems();});
    const preview=node('div','','resource-hover'),img=node('img'),caption=node('span');
    preview.append(img,caption);preview.hidden=true;preview.setAttribute('aria-hidden','true');document.body.append(preview);
    let timer;
    const hide=()=>{clearTimeout(timer);preview.hidden=true;};
    panel.gridElement.addEventListener('pointerover',e=>{
        const card=e.target.closest('.md-item-card');if(!card||e.pointerType==='touch')return;
        hide();timer=setTimeout(()=>{
            if(!card.isConnected||!card.matches(':hover'))return;
            const item=panel.itemsById.get(card.dataset.id),r=card.getBoundingClientRect();
            img.src=panel.url(item);caption.textContent=label(item)+t(' · ПКМ для настройки',' · Right click to edit');
            preview.style.left=Math.max(0,r.left-182)+'px';preview.style.top=Math.max(0,Math.min(innerHeight-208,r.top))+'px';preview.hidden=false;
        },380);
    });
    for(const event of ['pointerout','pointerdown','dragstart','contextmenu'])panel.gridElement.addEventListener(event,hide);
    panel.gridElement.parentElement.addEventListener('scroll',hide);
}
export async function inspectResource(panel,item){
    const {body,status,dialog}=modal(label(item)),app=window.mollyEditor;
    const target=app.layerManager.getActiveLayer(),project=app.getActiveProject();
    const resourceKey=item.minecraftId||item.id.replace(/^painting_|^effect_/,'');
    const id=resourceKey.includes(':')?resourceKey:'minecraft:'+resourceKey;
    body.append(row(node('code',id),button(t('Копировать ID','Copy ID'),async()=>{await navigator.clipboard.writeText(id);status.textContent=t('Скопировано','Copied');}),
        button(panel.favorites.has(item.id)?t('Из избранного','Unfavorite'):t('В избранное','Favorite'),()=>{panel.toggleFavorite(item.id);dialog.close();})));
    try{
        const original=await decode(panel.url(item));
        if(!dialog.open)return;
        const stage=node('div','','resource-stage'),natural=Math.max(original.width,original.height);
        const sizes=select([[natural,t('Исходный','Original')+' · '+natural+' px'],...[64,128,256,512].filter(n=>n!==natural).map(n=>[n,n+' px'])],natural);
        const redraw=()=>stage.replaceChildren(fit(original,+sizes.value));
        sizes.onchange=redraw;redraw();
        const apply=async replace=>{
            if(project!==app.getActiveProject())throw Error(t('Вкладка изменилась','Project changed'));
            const image=fit(original,+sizes.value);
            if(replace)replaceImage(app,image,target);
            else if(!await panel.addItemToCanvas(item,null,null,image.toDataURL()))return;
            dialog.close();
        };
        body.append(stage,field(t('Размер','Size'),sizes),
            row(button(t('Заменить слой','Replace layer'),()=>apply(true)),button(t('Вставить','Insert'),()=>apply(false),true)));
    }catch(error){status.textContent=error.message;}
}
