import {panelDock} from './PanelDock.js';
import {cleanInk} from '../tools/InkSettings.mjs';
import {translate as tr, bindAttribute, bindText} from '../core/Locale.mjs';
import {SHORTCUT_COMMANDS,shortcutKeys,displayChord} from '../core/Shortcuts.mjs';

const storageName='molly-workbench-v1';
const sizes=[
    ['molly_panel_width','--md-panel-width',216,520],
    ['molly_generator_width','--custom-generator-width',260,580],
    ['molly_tab_width','--custom-tab-width',110,340],
    ['molly_layers_height','--custom-layers-height',96,640]
];
function read(){
    try{
        const data=JSON.parse(localStorage.getItem(storageName));
        if(Array.isArray(data))return data.filter(x=>typeof x?.name==='string'&&x.data&&['layout','brush'].includes(x.kind));
    }catch{}
    return [];
}
function save(entries){
    localStorage.setItem(storageName,JSON.stringify(entries));
}

function make(tag,cls,text){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!=null)node.textContent=text;
    return node;
}

export function installWorkbench(app){
    const root=document.documentElement;
    const sidebar=document.querySelector('#main-right-panel');
    const panels=()=>[...sidebar.querySelectorAll(':scope > .md-panel')];
    const original=panels().map(panel=>panel.id);
    const tools=app.tools;
    const normal=()=>['canvas','gui'].includes(app.getActiveProject()?.type);
    const fail=err=>app.showToast(err.message,'error');
    const button=(text,run,cls='md-btn tonal')=>{
        const node=make('button',cls,text);
        node.type='button';
        node.addEventListener('click',()=>Promise.resolve().then(run).catch(fail));
        return node;
    };
    const dialog=make('dialog','studio-dialog');
    const heading=make('h2');heading.id='studio-heading';
    dialog.setAttribute('aria-labelledby',heading.id);
    const head=make('header'),body=make('div','studio-body');
    head.append(heading,button('×',()=>dialog.close(),'md-icon-btn'));
    bindAttribute(head.lastChild,'aria-label','Закрыть');
    dialog.append(head,body);document.body.append(dialog);
    dialog.addEventListener('keydown',event=>{
        if(event.key==='Escape'&&!head.lastChild.disabled){
            event.preventDefault();event.stopPropagation();
            document.activeElement?.blur();
            dialog.close();
        }
    });
    // close is queued by the browser. Do not clear an immediately reopened
    // subdialog, but release the old warp buffer and project references.
    dialog.addEventListener('close',()=>{
        if(dialog.open)return;
        if(body.querySelector('.suite-status')){session?.abort();session=null;}
        for(const preview of body.querySelectorAll('canvas'))preview.width=preview.height=1;
        body.replaceChildren();heading.textContent='';
    });
    let session;
    function size(value){
        const large=value==='large';
        localStorage.setItem('studio-size',value);
        root.classList.toggle('studio-large',large);compact(value==='compact');
    }
    async function suite(key){
        const controller=new AbortController();session?.abort();session=controller;
        const ui={show,button,make,dialog,size,signal:controller.signal};
        if(key==='frames')return (await import('./FrameStudio.js')).frameStudio(app,ui);
        if(['profiles','resources','tutorial','changes'].includes(key))return (await import('./StudioExtras.js')).extras(app,ui)[key]();
        return (await import('./CreativeStudio.js')).creative(app,ui)[key]();
    }
    const show=(title,...nodes)=>{
        heading.textContent=tr(title);body.replaceChildren(...nodes);
        if(!dialog.open)dialog.showModal();
        body.querySelector('input,button')?.focus();
    };
    async function advanced(key){
        const {studioTools}=await import('./StudioTools.js');
        return studioTools(app,{show,dialog,make,button})[key]();
    }
    try{tools.ink=cleanInk(JSON.parse(localStorage.getItem('studio-ink'))||{});}catch{tools.ink=cleanInk();}
    tools.snapThirds=localStorage.getItem('studio-thirds')==='1';
    const dock=panelDock(app.colorPicker,panels,remember);
    function focusMode(){
        const active=root.classList.toggle('studio-focus');
        exit.hidden=!active;
        app.autoLayout.scheduleUpdate();
        if(active)exit.focus();
    }
    const exit=button('',focusMode,'md-btn tonal studio-exit');
    bindText(exit,'Esc · Вернуть панели');
    document.addEventListener('molly-language-changed',()=>{
        if(!dialog.open){heading.textContent='';body.replaceChildren();}
    });
    exit.hidden=true;document.body.append(exit);
    window.addEventListener('keydown',event=>{
        if(event.key==='Escape'&&!event.defaultPrevented&&!exit.hidden&&!document.querySelector('dialog[open],.modal-overlay.show,.menu-dropdown.show'))focusMode();
    });
    const compact=on=>{
        root.classList.toggle('studio-compact',on);
        localStorage.setItem('molly-compact',on?'1':'0');
        app.autoLayout.scheduleUpdate();
    };
    root.classList.toggle('studio-large',localStorage.getItem('studio-size')==='large');
    root.classList.toggle('studio-compact',localStorage.getItem('molly-compact')==='1');

    // Reorder live nodes so existing controls, observers and focus survive.
    let dragging=null;
    function order(parent,selector,commit){
        const shift=(node,target)=>{
            if(!node||!target||target===node||node.classList.contains('studio-pinned')||target.classList.contains('studio-pinned'))return;
            const items=[...parent.querySelectorAll(selector)];
            if(items.indexOf(node)<items.indexOf(target))target.after(node);else target.before(node);
            commit();
        };
        parent.addEventListener('keydown',e=>{
            if(!e.altKey||!e.shiftKey||e.ctrlKey||e.metaKey||!e.target.matches('[data-studio-drag]'))return;
            const keys=parent===sidebar?['ArrowUp','ArrowDown']:['ArrowLeft','ArrowRight'];
            if(!keys.includes(e.key))return;
            e.preventDefault();e.stopPropagation();
            const node=e.target.closest(selector),items=[...parent.querySelectorAll(selector)];
            shift(node,items[items.indexOf(node)+(keys[0]===e.key?-1:1)]);
            e.target.focus();
        },true);
        parent.addEventListener('dragstart',e=>{
            const node=e.target.closest(selector);
            if(!node||!e.target.matches('[data-studio-drag]'))return;
            dragging=node;e.dataTransfer.effectAllowed='move';
            e.dataTransfer.setData('application/x-molly-panel',node.id);
        });
        parent.addEventListener('dragover',e=>{
            if(dragging?.parentElement!==parent)return;
            e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='move';
        });
        parent.addEventListener('drop',e=>{
            if(dragging?.parentElement!==parent)return;
            e.stopPropagation();e.preventDefault();
            const target=e.target.closest(selector),node=dragging;dragging=null;
            shift(node,target);
        });
        parent.addEventListener('dragend',()=>{dragging=null;});
    }
    const tabs=document.getElementById('doc-tab-container');
    order(tabs,'.doc-tab',()=>{
        const byId=new Map(app.projects.map(p=>['doc-tab-'+p.id,p]));
        const sorted=[...tabs.querySelectorAll('.doc-tab')].map(node=>byId.get(node.id));
        if(sorted.length===app.projects.length&&sorted.every(Boolean))app.projects.splice(0,sorted.length,...sorted);
        app.autoLayout.updateTabsLayout();
    });
    function pin(panel,on){
        panel.classList.toggle('studio-pinned',on);
        panel.querySelector('.md-panel-header').draggable=!on;
        if(on)sidebar.prepend(panel);
    }
    function layout(){
        return {panels:panels().map(p=>({...dock.save(p),id:p.id,expanded:p.classList.contains('expanded'),pinned:p.classList.contains('studio-pinned')})),
            sizes:sizes.map(([key])=>Number(localStorage.getItem(key))),compact:root.classList.contains('studio-compact')};
    }
    function remember(){
        localStorage.setItem('molly-panel-order',JSON.stringify(layout().panels));
    }
    function arrange(items,expand){
        if(!Array.isArray(items))return;
        for(const item of items){
            if(!original.includes(item?.id))continue;
            const panel=document.getElementById(item.id);
            sidebar.append(panel);
            pin(panel,item.pinned===true);
            if(expand&&panel.classList.contains('expanded')!==!!item.expanded)panel.querySelector('.md-panel-header').click();
        }
        dock.restore(items);
        for(const item of [...items].reverse())if(item?.pinned&&original.includes(item.id))sidebar.prepend(document.getElementById(item.id));
    }
    for(const panel of panels()){
        const header=panel.querySelector('.md-panel-header');
        header.draggable=true;header.dataset.studioDrag='';
        header.setAttribute('aria-keyshortcuts','Alt+Shift+ArrowUp Alt+Shift+ArrowDown');
        bindAttribute(header,'title','Перетащите панель. Правой кнопкой — закрепить или открепить.');
        header.addEventListener('contextmenu',e=>{
            e.preventDefault();pin(panel,!panel.classList.contains('studio-pinned'));remember();
        });
    }
    order(sidebar,'.md-panel',remember);
    try{arrange(JSON.parse(localStorage.getItem('molly-panel-order')),false);}catch{}
    function applyLayout(data){
        arrange(data.panels,true);remember();compact(!!data.compact);
        sizes.forEach(([key,prop,min,max],i)=>{
            const value=data.sizes?.[i];
            if(Number.isFinite(value)&&value>=min&&value<=max){
                localStorage.setItem(key,value);root.style.setProperty(prop,value+'px');
            }else{localStorage.removeItem(key);root.style.removeProperty(prop);}
        });
        app.autoLayout.scheduleUpdate();
    }
    function brush(){
        const pencil=tools.currentToolId==='pencil';
        return {pencil,ink:tools.ink,size:tools.size,x:tools.symmetryX,y:tools.symmetryY,
            mode:document.getElementById('brush-mode').value,dither:document.getElementById('brush-dither').value,
            perfect:document.getElementById('pencil-pixel-perfect').checked};
    }
    function applyBrush(data){
        if(!normal())return;
        tools.ink=cleanInk(data.ink);
        tools.setTool(data.pencil?'pencil':'brush');
        tools.setSize(Math.min(data.pencil?32:64,Math.max(1,Math.round(data.size)||1)));
        tools.symmetryX=!!data.x;tools.symmetryY=!!data.y;tools.syncSymmetryUI();
        for(const [id,value] of [['brush-mode',data.mode],['brush-dither',data.dither],['pencil-pixel-perfect',data.perfect]]){
            const control=document.getElementById(id);
            if(control.type==='checkbox')control.checked=!!value;
            else if([...control.options].some(option=>option.value===value))control.value=value;
            control.dispatchEvent(new Event('change',{bubbles:true}));
        }
    }
    function presets(kind){
        const isLayout=kind==='layout',title=isLayout?'Компоновки панелей':'Наборы кистей';
        const name=make('input','md-input');name.placeholder=tr('Название');name.maxLength=60;
        name.setAttribute('aria-label',name.placeholder);
        const form=make('form','studio-row');
        const add=make('button','md-btn primary',tr('Сохранить'));
        form.append(name,add);name.required=true;
        form.onsubmit=e=>{
            e.preventDefault();
            try{
                if(!name.value.trim())return;
                const items=read();
                if(items.some(x=>x.kind===kind&&x.name===name.value.trim()))throw Error(tr('Выберите другое название'));
                items.push({kind,name:name.value.trim(),data:isLayout?layout():brush()});
                save(items);presets(kind);
            }catch(err){fail(err);}
        };
        const entries=read().filter(x=>x.kind===kind).map(item=>{
            const row=make('div','studio-row');
            row.append(button(item.name,()=>{dialog.close();if(isLayout)applyLayout(item.data);else applyBrush(item.data);},'studio-choice'),
                button(tr('Удалить'),()=>{save(read().filter(x=>x.kind!==kind||x.name!==item.name));presets(kind);},'md-btn text'));
            return row;
        });
        if(isLayout){
            entries.push(button(tr('Стандартная компоновка'),()=>{dialog.close();applyLayout({panels:original.map(id=>({id,expanded:true}))});}));
            for(const p of panels()){
                const row=make('div','studio-row');
                const title=p.querySelector('.md-panel-title')?.textContent.trim()||p.id;
                row.append(button((p.classList.contains('studio-pinned')?tr('Открепить'):tr('Закрепить'))+' · '+title,()=>{
                    pin(p,!p.classList.contains('studio-pinned'));remember();presets(kind);
                },'studio-choice'));
                for(const [state,label] of [['float','Плавающая'],['tab','Во вкладку'],['','В панель'],['external','В окно']]){
                    const current=dock.save(p).dock;
                    if(state===current)continue;
                    const option=button(tr(label),()=>{
                        if(state==='external'){dock.external(p);dialog.close();return;}
                        pin(p,false);dock.mode(p,state,64+panels().indexOf(p)*46,124+panels().indexOf(p)*36);
                        remember();presets(kind);
                    },'md-btn text');
                    option.setAttribute('aria-label',title+' · '+tr(label));
                    option.dataset.dock=state;row.append(option);
                }
                entries.push(row);
            }
        }else if(!['pencil','brush'].includes(tools.currentToolId)){
            form.replaceChildren(button(tr('Выбрать кисть'),()=>{dialog.close();tools.setTool('brush');}));
        }
        show(title,form,...entries);
    }

    function guides(){
        const w=app.workspace,{width,height}=app.config;
        const controls=[];
        for(const [axis,max,label] of [['vertical',width,'Вертикальная'],['horizontal',height,'Горизонтальная']]){
            const row=make('form','studio-row'),input=make('input','md-input');
            input.type='number';input.required=true;input.min=0;input.max=max;input.value=Math.round(max/2);
            input.setAttribute('aria-label',tr(label));
            row.append(make('span','',tr(label)),input,make('button','md-btn tonal',tr('Добавить')));
            const change=next=>{
                w.guides[axis]=[...new Set(next)].sort((a,b)=>a-b);
                w.toggleGuides(true);app.projectManager.queueAutosave();guides();
            };
            row.onsubmit=e=>{e.preventDefault();if(w.guides[axis].length<512)change([...w.guides[axis],input.valueAsNumber]);};
            const chips=make('div','studio-chips');
            for(const n of w.guides[axis])chips.append(button(n+' px ×',()=>change(w.guides[axis].filter(x=>x!==n)),'md-chip-btn'));
            controls.push(row,chips);
        }
        controls.push(button(tr('Сетка третей'),()=>{
            for(const [axis,max] of [['vertical',width],['horizontal',height]]){
                w.guides[axis]=[...new Set([...w.guides[axis],Math.round(max/3),Math.round(2*max/3)])].slice(0,512).sort((a,b)=>a-b);
            }
            w.toggleGuides(true);app.projectManager.queueAutosave();guides();
        }));
        controls.push(button(tr('Привязка к третям')+' · '+tr(tools.snapThirds?'Вкл.':'Выкл.'),()=>{
            tools.snapThirds=!tools.snapThirds;localStorage.setItem('studio-thirds',tools.snapThirds?'1':'0');guides();
        }));
        const settings=app.settingsManager;
        controls.push(button(tr('Привязка')+' · '+tr(settings.get('snapEnabled')?'Вкл.':'Выкл.'),()=>{
            settings.set('snapEnabled',!settings.get('snapEnabled'));guides();
        }));
        show('Точные направляющие',...controls);
    }
    function position(){
        const move=tools.tools.move,marquee=move.getActiveSelection(),layer=move.getEditableLayer();
        const box=marquee?.selection||move.getNumericBox(layer);
        if(!box)return app.showToast(tr('Выберите объект'));
        const text=!marquee&&layer.type==='text'&&!move.isBatchTarget(layer);
        const row=make('form','studio-row');
        const fields=['x','y'].map(key=>{
            const input=make('input','md-input');input.type='number';input.min=-100000;input.max=100000;input.required=true;
            input.value=Math.round(text?layer.textData[key]:box[key]);input.setAttribute('aria-label',key.toUpperCase());
            row.append(make('span','',key.toUpperCase()),input);return input;
        });
        row.append(make('button','md-btn primary',tr('Применить')));
        row.onsubmit=e=>{
            e.preventDefault();const values=fields.map(f=>f.valueAsNumber);
            dialog.close();
            if(marquee)marquee.setSelectionPosition(...values);
            else move.setBoxPosition(...values);
        };
        const chips=make('div','studio-chips');
        for(const [dx,dy,label] of [[-1,0,'←'],[1,0,'→'],[0,-1,'↑'],[0,1,'↓']]){
            chips.append(button(label+' 1 px',()=>{fields[0].stepUp(dx);fields[1].stepUp(dy);}));
        }
        show('Положение в пикселях',row,chips);
    }
    function selectRelated(){
        const manager=app.layerManager,active=manager.getActiveLayer();
        if(!active)return;
        const ids=manager.getLayers().filter(l=>!l.isBase&&
            (active.isGroup?l.groupId===active.id:l.type===active.type&&l.groupId===active.groupId)&&manager.isInIsolation(l.id)).map(l=>l.id);
        if(!ids.length)return;
        manager.selectedLayerIds=new Set(ids);
        manager.setActive(ids.includes(active.id)?active.id:ids.at(-1));
        app.bus.emit('LAYER_SELECTION_CHANGED',ids);
    }
    async function library(){
        const {openLibrary}=await import('./StudioLibrary.js');
        await openLibrary(app,{dialog,show,make,button,fail});
    }
    function open(){
        if(dialog.open)return;
        app.menuBar.closeAll();
        const search=make('input','md-input');
        search.type='search';search.placeholder=tr('Найти команду или проект');search.setAttribute('aria-label',search.placeholder);
        const list=make('div','studio-list');
        const choices=[];
        const add=(label,run,tag='',id='')=>choices.push({label,run,tag,id});
        add(tr('Версии, шаблоны и восстановление'),library,'','library');
        add(tr('Компоновки панелей'),()=>presets('layout'),'','layout');
        add(tr(exit.hidden?'Фокус на холсте':'Вернуть панели'),focusMode,'','focus');
        add(tr(root.classList.contains('studio-compact')?'Стандартная плотность':'Компактная плотность'),()=>size(root.classList.contains('studio-compact')?'normal':'compact'),'','compact');
        if(normal()){
            const active=app.layerManager.getActiveLayer();
            for(const [key,label] of [['ink','Динамика кисти'],['warp','Свободная деформация'],
                ['clip',active?.clipped?'Снять обтравочную маску':'Обтравочная маска'],
                ['links',active?.link?'Разъединить слои':'Связать слои'],['adjustment','Корректирующий слой'],
                ['smart',active?.smart?'Растрировать смарт-объект':'Создать смарт-объект']]){
                add(tr(label),()=>advanced(key),'',key);
            }
            add(tr('Наборы кистей'),()=>presets('brush'),'','brush');
            add(tr('Точные направляющие'),guides,'','guides');
            add(tr('Положение в пикселях'),position,'','position');
            add(tr('Выбрать однотипные слои или содержимое группы'),selectRelated,'','related');
        }
        const entries=[['profiles','Профили и оформление'],['tutorial','Обучение'],['changes','Что нового в 1.5.0']];
        if(normal())entries.unshift(['color','Цветовой круг'],['frames','Анимация и экспорт'],['textStyle','Оформление текста'],['resources','Мои ресурсы'],['inventory','Проверка инвентаря']);
        if(app.getActiveProject()?.type==='title')entries.unshift(['lighting','Камера и освещение']);
        for(const [key,title] of entries)add(tr(title),()=>suite(key),'',key);
        for(const p of app.projects)add(p.name,()=>app.switchProject(p.id),tr('Проект'));
        const seen=new Set(['studio-commands']);
        const overrides=app.settingsManager.get('shortcutBindings')||{};
        for(const item of document.querySelectorAll('.menu-dropdown [data-action]')){
            const id=item.dataset.action;
            if(seen.has(id)||item.hidden||item.style.display==='none'||item.getAttribute('aria-disabled')==='true')continue;
            if(!normal()&&/^(layer-|transform-|select-|image-|tools-|edit-clear-layer|file-template)/.test(id))continue;
            seen.add(id);
            add(item.querySelector('span:not(.shortcut)')?.textContent.trim()||id,()=>app.menuBar.handleAction(id),item.querySelector('.shortcut')?.textContent||'',id);
        }
        for(const command of SHORTCUT_COMMANDS){
            if(seen.has(command.id)||!normal())continue;
            const key=shortcutKeys(command,overrides)[0];
            add(tr(command.label),()=>app.menuBar.handleAction(command.id),key?displayChord(key):'',command.id);
        }
        function render(){
            const terms=search.value.toLowerCase().trim().split(/\s+/);
            list.replaceChildren();
            const keywords={warp:'перспектива изгиб наклон поворот rotate perspective bend shear',ink:'нажим перо симметрия стабилизация кисть pen pressure radial brush stabilization',frames:'GIF APNG WebP SVG .mcmeta спрайт атлас',color:'HSV HSL OKLCH палитра',profiles:'импорт настройки клавиши shortcuts',layout:'окно монитор вкладки monitor window dock tabs',adjustment:'яркость контраст насыщенность инверсия brightness contrast saturation invert'};
            for(const {label,run,tag,id} of choices){
                if(!terms.every(term=>(label+' '+tag+' '+id+' '+(keywords[id]||'')).toLowerCase().includes(term)))continue;
                const node=button(label,()=>{node.blur();dialog.close();return run();},'studio-choice');
                node.dataset.studio=id;
                if(tag)node.append(make('small','',tag));
                list.append(node);
            }
            if(!list.childElementCount)list.append(make('p','',tr('Ничего не найдено')));
        }
        search.oninput=render;
        const keys=e=>{
            if(e.key==='Enter'&&e.target===search){e.preventDefault();list.querySelector('button')?.click();}
            if(!['ArrowUp','ArrowDown'].includes(e.key))return;
            e.preventDefault();
            const options=[search,...list.querySelectorAll('button')];
            options[(options.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)+options.length)%options.length].focus();
        };
        search.onkeydown=list.onkeydown=keys;
        render();show('Палитра команд',search,list);
    }
    const quick=make('div','suite-quick');quick.hidden=true;
    for(const [label,action] of [['Копировать','select-copy'],['Вырезать','select-cut'],['Снять выделение','select-deselect']]){
        const control=button('',()=>{quick.hidden=true;app.menuBar.handleAction(action);},'md-btn tonal');
        bindText(control,label);quick.append(control);
    }
    document.body.append(quick);
    const hide=()=>{quick.hidden=true;};
    window.addEventListener('pointerdown',e=>{if(!quick.contains(e.target))hide();},true);
    window.addEventListener('keydown',e=>{if(e.key==='Escape'||(e.key!=='Tab'&&!quick.contains(e.target)))hide();});
    window.addEventListener('resize',hide);window.addEventListener('wheel',hide,{passive:true});
    window.addEventListener('pointerup',e=>{
        if(!normal()||!e.target.closest?.('.canvas-area')||e.button!==0||!tools.tools.move.getActiveSelection()?.selection)return;
        quick.hidden=false;
        quick.style.left=Math.max(4,Math.min(innerWidth-quick.offsetWidth-4,e.clientX+12))+'px';
        quick.style.top=(e.clientY+quick.offsetHeight+26<innerHeight?e.clientY+14:e.clientY-quick.offsetHeight-14)+'px';
    });
    document.addEventListener('molly-language-changed',hide);
    return {open};
}

