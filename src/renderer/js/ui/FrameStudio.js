import {kit} from './StudioKit.js';
import {buildTimeline} from '../core/typed/Timeline.mjs';
import {sequenceBytes,rasterBytes,svgPixels} from '../graphics/FrameExport.mjs';
import {drawLayers} from '../graphics/LayerCompositing.js';
import {safeFileStem} from '../core/FileNames.mjs';
import {AddLayerCommand} from '../core/Commands.js';

// A plain copy loses prototype methods. Keep the renderer, otherwise effects and
// the raster mask silently disappear from the preview and from exported frames.
export const frameLayer=(layer,changes)=>({...layer,...changes,getRenderCanvas:()=>layer.getRenderCanvas()});

export function frameStudio(app,ui){
    const {make,field,action,row,number,select,show,signal,status,save,dialog,tr}=kit(app,ui);
    const project=app.getActiveProject(),manager=app.layerManager,{width,height}=app.config;
    const layers=manager.layers.filter(l=>!l.isBase&&!l.isGroup&&!l.adjustment&&!l.clipped);
    let selected=layers.includes(manager.getActiveLayer())?manager.getActiveLayer():layers[0];
    let model=buildTimeline(layers),timer;
    const list=make('div','frame-tracks'),view=make('canvas','suite-screen');
    const factor=Math.min(1,500/width,180/height);
    view.width=Math.max(1,Math.round(width*factor));view.height=Math.max(1,Math.round(height*factor));
    const ticks=number('Тики',2,1,1200),gap=number('Пауза до кадра',0,0,1200);
    const track=select('Дорожка',{}),position=make('output','suite-hint');
    const hint=make('p','suite-hint');
    const format=select('Формат',{apng:'APNG',gif:'GIF',sheet:'PNG · Спрайт-лист',minecraft:'ZIP · PNG + .mcmeta',webp:'WebP',svg:'SVG'});
    const play=action('Воспроизвести',()=>timer?stop():advance(0));
    const previous=ui.button(tr('Раньше'),()=>move(-1)),next=ui.button(tr('Позже'),()=>move(1));
    const edit=action('Редактировать кадр',()=>{
        if(selected){dialog.close();manager.setActive(selected.id);app.tools.setTool('pencil');}
    });
    const add=action('Новый кадр',()=>{
        stop();
        const layer=manager.addLayer(tr('Кадр')+' '+(layers.length+1));if(!layer)return;
        layer.frameTrack=selected?.frameTrack||1;
        app.history.push(new AddLayerCommand(manager,layer));dialog.close();app.tools.setTool('pencil');
    });
    const duplicate=action('Копия кадра',()=>{if(selected){stop();app.layerPanel.duplicateLayer(selected);dialog.close();}});
    const buttons=new Map();
    function render(frame){
        const c=make('canvas');c.width=width;c.height=height;
        const ctx=c.getContext('2d',{willReadFrequently:true});
        if(!frame)drawLayers(ctx,manager.layers);
        else {
            const stack=[];
            for(const source of frame.stack){
                stack.push(frameLayer(source,{visible:true,groupId:null}));
                const group=manager.layers.filter(l=>l.groupId==source.groupId);
                for(const layer of group.slice(group.indexOf(source)+1)){
                    if(!layer.clipped)break;
                    stack.push(frameLayer(layer,{groupId:null}));
                }
            }
            drawLayers(ctx,stack);
        }
        return c;
    }
    function preview(frame){
        const ctx=view.getContext('2d');ctx.clearRect(0,0,view.width,view.height);ctx.imageSmoothingEnabled=false;
        const src=render(frame);ctx.drawImage(src,0,0,view.width,view.height);src.width=src.height=1;
        position.textContent=frame?(frame.start+' / '+model.duration+' · '+tr('Тики')):'';
        for(const [layer,node] of buttons)node.classList.toggle('is-playing',!!frame?.stack.includes(layer));
    }
    function stop(){
        clearTimeout(timer);timer=0;play.textContent=tr('Воспроизвести');
    }
    signal.addEventListener('abort',stop,{once:true});
    function advance(i){
        if(!model.frames.length||signal.aborted)return;
        play.textContent=tr('Пауза');
        const frame=model.frames[i];preview(frame);
        timer=setTimeout(()=>advance((i+1)%model.frames.length),frame.ticks*50);
    }
    function choose(layer){
        stop();selected=layer;
        const id=layer?.frameTrack||1,items=model.tracks.get(id)||[];
        track.value=String(id);ticks.value=layer?.frameTicks||2;gap.value=layer?.frameGap||0;
        previous.disabled=items.indexOf(layer)<=0;next.disabled=items.indexOf(layer)>=items.length-1;
        for(const node of [edit,duplicate,track,ticks,gap,play])node.disabled=!layer;
        for(const [item,node] of buttons)node.setAttribute('aria-pressed',String(item===layer));
        buttons.get(layer)?.scrollIntoView({block:'nearest',inline:'nearest'});
        preview(model.frames.find(frame=>frame.start===model.starts.get(layer))||{stack:[],start:0});
    }
    function refresh(){
        model=buildTimeline(layers);
        list.replaceChildren();track.replaceChildren();buttons.clear();
        for(const id of model.ids){
            const name=tr('Дорожка')+' '+id;
            track.add(new Option(name,id));
            const strip=make('div','suite-strip');
            strip.setAttribute('role','group');strip.setAttribute('aria-label',name);
            strip.append(make('strong','',String(id)));
            for(const layer of model.tracks.get(id)){
                const label=layer.name+' · '+(layer.frameTicks||2);
                const node=make('button','md-btn tonal',label);
                node.type='button';node.onclick=()=>choose(layer);
                if(layer.frameGap)strip.append(make('span','suite-hint','+'+layer.frameGap));
                buttons.set(layer,node);strip.append(node);
            }
            list.append(strip);
        }
        const free=Array.from({length:32},(_,i)=>i+1).find(id=>!model.tracks.has(id));
        if(free&&model.ids.length)track.add(new Option(tr('Новая дорожка'),free));
        choose(selected);
    }
    function change(name,edits){
        const changes=edits.filter(([layer,key,value])=>layer[key]!==value)
            .map(([layer,key,value])=>({layer,key,value,old:layer[key]}));
        if(!changes.length)return;
        function apply(field){
            for(const item of changes)item.layer[item.key]=item[field];
            app.bus.emit('CANVAS_UPDATED');
        }
        const command={name:tr(name),icon:'edit',execute:()=>apply('value'),undo:()=>apply('old')};
        command.execute();app.history.push(command);refresh();
    }
    function move(direction){
        if(!selected)return;
        const items=[...model.tracks.get(selected.frameTrack||1)],i=items.indexOf(selected);
        if(!items[i+direction])return;
        items.splice(i,1);items.splice(i+direction,0,selected);
        change('Порядок кадров',items.map((layer,index)=>[layer,'frameOrder',index]));
    }
    track.onchange=()=>change('Дорожка',[[selected,'frameTrack',Number(track.value)],[selected,'frameOrder',undefined]]);
    for(const [control,key,label] of [[ticks,'frameTicks','Длительность кадра'],[gap,'frameGap','Пауза до кадра']]){
        control.onchange=()=>{stop();if(selected&&control.reportValidity())change(label,[[selected,key,control.valueAsNumber]]);};
    }
    const controls=[list,row(play,position,previous,next),row(track,field('Тики',ticks),field('Пауза до кадра',gap)),row(add,duplicate,edit)];
    format.onchange=()=>{
        stop();status.textContent='';const still=['webp','svg'].includes(format.value);
        for(const control of controls)control.hidden=still;
        hint.textContent=tr(still?'Весь холст с видимыми слоями':'Дорожки идут одновременно. 20 тиков = 1 с. Верхняя дорожка имеет больший номер.');
        if(still)preview();else refresh();
    };
    const write=action('Экспорт',async()=>{
        stop();const type=format.value;
        if(['webp','svg'].includes(type)){
            const canvas=render();
            try{await save(type==='svg'?svgPixels(canvas.getContext('2d').getImageData(0,0,width,height)):await rasterBytes(canvas,'image/webp'),type);}
            finally{canvas.width=canvas.height=1;}
            return;
        }
        if(!model.frames.length)throw Error(tr('Добавьте кадр'));
        if(!ticks.reportValidity()||!gap.reportValidity())return;
        status.textContent=tr('Загрузка…');
        const frames=model.frames.map(f=>({...f,width,height}));
        const bytes=await sequenceBytes(type,safeFileStem(project.name).slice(0,100),frames,render,signal);
        await save(bytes,({sheet:'png',minecraft:'zip'})[type]||type);
    },true);
    show('Анимация и экспорт',hint,view,...controls,row(format,write));
    format.onchange();
}
