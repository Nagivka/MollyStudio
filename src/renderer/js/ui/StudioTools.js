import {translate as tr} from '../core/Locale.mjs';
import {AddLayerCommand,LayerPropertyCommand,CompoundCommand,DrawCommand} from '../core/Commands.js';
import {warpPixels} from '../graphics/PixelWarp.mjs';

import {cleanInk} from '../tools/InkSettings.mjs';
export function studioTools(app,{show,dialog,make,button}){
    const {tools,layerManager:manager,history,bus}=app,move=tools.tools.move;
    const row=(...items)=>{const el=make('div','studio-row');el.append(...items);return el;};
    function field(title,value,min,max,step=1){
        const input=make('input','md-input');
        Object.assign(input,{type:'number',value,min,max,step});
        input.required=true;input.setAttribute('aria-label',tr(title));
        return {input,row:row(make('span','',tr(title)),input)};
    }
    function options(title,values,current){
        const select=make('select','md-select');
        select.setAttribute('aria-label',tr(title));
        for(const [key,label] of Object.entries(values))select.add(new Option(tr(label),key));
        select.value=current;
        return select;
    }
    function ink(){
        const data=cleanInk(tools.ink);
        const smooth=field('Стабилизация, %',data.smooth,0,90);
        const pen=make('input');pen.type='checkbox';pen.checked=data.pressure;
        const pressure=make('label','studio-row');pressure.append(pen,tr('Нажим пера меняет размер'));
        const spokes=options('Лучи симметрии',{1:'1',2:'2',3:'3',4:'4',6:'6',8:'8',12:'12'},data.spokes);
        const tip=options('Форма кисти',{square:'Квадрат',round:'Круг',custom:'Своя маска 8 × 8'},data.tip.length===64?'custom':data.tip||'square');
        const grid=make('div','studio-stamp');
        for(let i=0;i<64;i++){
            const cell=make('button');
            cell.type='button';cell.setAttribute('aria-label',(i%8+1)+' × '+(1+(i>>3)));
            cell.setAttribute('aria-pressed',String(data.tip.length===64?data.tip[i]==='1':[27,28,35,36].includes(i)));
            cell.onclick=()=>cell.setAttribute('aria-pressed',String(cell.getAttribute('aria-pressed')!=='true'));
            grid.append(cell);
        }
        tip.onchange=()=>grid.hidden=tip.value!=='custom';tip.onchange();
        show('Динамика кисти',smooth.row,pressure,row(tr('Лучи симметрии'),spokes),row(tr('Форма кисти'),tip),grid,
            button(tr('Применить'),()=>{
                if(!smooth.input.reportValidity())return;
                const mask=Array.from(grid.children,c=>c.getAttribute('aria-pressed')==='true'?'1':'0').join('');
                if(!grid.hidden&&!mask.includes('1'))throw Error(tr('Заполните маску'));
                tools.ink=cleanInk({smooth:smooth.input.valueAsNumber,spokes:Number(spokes.value),pressure:pen.checked,tip:grid.hidden?tip.value:mask});
                localStorage.setItem('studio-ink',JSON.stringify(tools.ink));
                dialog.close();tools.setTool('brush');
            },'md-btn primary'));
    }
    function properties(items,key,value,label){
        const batch=new CompoundCommand(items.map(layer=>new LayerPropertyCommand(layer,key,layer[key],value,null)));
        batch.name=tr(label);batch.icon='edit';
        batch.execute();history.push(batch);
        manager.setActive(manager.activeLayerId);bus.emit('LAYER_ORDER_CHANGED');dialog.close();
    }
    function active(){
        const layer=manager.getActiveLayer();
        if(!layer||layer.isBase||layer.isGroup||!manager.isEditable(layer))throw Error(tr('Выберите доступный слой'));
        return layer;
    }
    function links(){
        const layer=active();
        if(layer.link){
            properties(manager.layers.filter(l=>l.link===layer.link),'link',null,'Разъединить слои');
        }else{
            const items=manager.getSelectedLayers().filter(l=>!l.isBase&&!l.isGroup&&!l.adjustment&&manager.isEditable(l));
            if(items.length<2)throw Error(tr('Выберите несколько слоёв'));
            properties(items,'link',crypto.randomUUID(),'Связать слои');
        }
    }
    function clip(){
        const layer=active();
        const below=manager.layers.slice(0,manager.layers.indexOf(layer)).reverse().find(l=>l.groupId==layer.groupId&&!l.clipped);
        if(layer.adjustment||!layer.clipped&&(!below||below.adjustment||below.isGroup))throw Error(tr('Нужен слой под маской'));
        properties([layer],'clipped',!layer.clipped,'Обтравочная маска');
    }
    function adjustment(){
        const layer=manager.getActiveLayer(),prior=layer?.adjustment;
        const types={brightness:'Яркость',contrast:'Контраст',saturation:'Насыщенность',invert:'Инверсия'};
        const mode=options('Коррекция',types,prior?.mode||'brightness');
        const intensity=field('Интенсивность, %',prior?.value??20,-100,100);
        mode.onchange=()=>{intensity.input.min=mode.value==='invert'?0:-100;};
        mode.onchange();
        show('Корректирующий слой',mode,intensity.row,button(tr('Применить'),()=>{
            if(!intensity.input.reportValidity())return;
            const value={mode:mode.value,value:intensity.input.valueAsNumber};
            if(prior)return properties([active()],'adjustment',value,'Коррекция');
            const created=manager.addLayer(tr('Коррекция')+' · '+tr(types[value.mode]),layer?manager.layers.indexOf(layer)+1:null);
            if(!created)throw Error(tr('Недостаточно памяти'));
            created.groupId=layer?.groupId||null;created.adjustment=value;
            history.push(new AddLayerCommand(manager,created));manager.setActive(created.id);dialog.close();
        },'md-btn primary'));
    }
    function bitmap(){
        const layer=active();
        if(layer.type!=='bitmap'||layer.adjustment||layer.buttonData)throw Error(tr('Выберите растровый слой'));
        return layer;
    }
    function smart(){
        const layer=bitmap();
        if(layer.smart)return properties([layer],'smart',null,'Растрировать смарт-объект');
        const src=move.ensureSourceCanvas(layer);
        if(!src||!manager.canAllocateLayers(0,src.width*src.height))throw Error(tr('Проверьте размер слоя'));
        properties([layer],'smart',{id:crypto.randomUUID(),png:src.toDataURL(),w:src.width,h:src.height},'Создать смарт-объект');
    }
    async function warp(){
        const layer=bitmap(),revision=layer.contentRevision,smart=layer.smart;
        let box=layer.sourceRect||move.getLayerBoundingBox(layer);
        if(!box&&!smart)throw Error(tr('Выберите объект'));
        if(!box)box={x:0,y:0,w:smart.w,h:smart.h};
        let src;
        if(smart){
            const image=new Image();image.src=smart.png;await image.decode();
            src=make('canvas');src.width=smart.w;src.height=smart.h;src.getContext('2d').drawImage(image,0,0);
        }else src=move.ensureSourceCanvas(layer);
        if(!src||layer!==manager.getActiveLayer())throw Error(tr('Выберите объект'));
        const pixels=src.getContext('2d').getImageData(0,0,src.width,src.height);
        const fields={angle:field('Поворот, °',0,-360,360,.1),perspective:field('Перспектива, %',0,-70,70),
            bend:field('Изгиб, %',0,-100,100),shear:field('Наклон, %',0,-100,100)};
        const params=()=>Object.fromEntries(Object.entries(fields).map(([k,f])=>[k,f.input.valueAsNumber||0]));
        const preview=make('canvas','studio-warp');preview.width=360;preview.height=156;
        const ctx=preview.getContext('2d');
        function refresh(){
            const values=params();
            const spread=1+(Math.abs(values.bend)+Math.abs(values.shear))/100;
            const scale=140*Math.max(.3,1-Math.abs(values.perspective)/100)/Math.hypot(box.w*spread,box.h);
            const miniature={x:180-box.w*scale/2,y:78-box.h*scale/2,w:box.w*scale,h:box.h*scale};
            ctx.putImageData(warpPixels(pixels,ctx.createImageData(360,156),miniature,values),0,0);
        }
        for(const field of Object.values(fields))field.input.oninput=refresh;
        refresh();
        const apply=restore=>{
            if(layer!==active()||revision!==layer.contentRevision)throw Error(tr('Выберите объект'));
            if(!restore&&!Object.values(fields).every(f=>f.input.reportValidity()))return;
            const before=layer.getImageData(),next=layer.ctx.createImageData(layer.width,layer.height);
            const rect=smart?{x:Math.round(box.x+(box.w-src.width)/2),y:Math.round(box.y+(box.h-src.height)/2),w:src.width,h:src.height}:box;
            warpPixels(pixels,next,rect,restore?{}:params());
            layer.ctx.putImageData(next,0,0);layer.shapeData=null;layer.invalidateSource();
            history.push(new DrawCommand(layer,before,layer.getImageData(),tr('Свободная деформация'),'open_with'));
            bus.emit('CANVAS_UPDATED');dialog.close();
        };
        show('Свободная деформация',preview,...Object.values(fields).map(f=>f.row),
            row(button(tr('Применить'),()=>apply(false),'md-btn primary'),...(smart?[button(tr('Восстановить оригинал'),()=>apply(true))]:[])));
    }
    return {ink,links,clip,adjustment,smart,warp};
}
