import {coordinates,toHex} from '../core/typed/StudioColor.mjs';
import {TextDataCommand} from '../core/Commands.js';
import {titleMaterials} from '../core/TitleDocument.mjs';
import {kit} from './StudioKit.js';
import {drawLayers} from '../graphics/LayerCompositing.js';

export function creative(app,ui){
    const {show,action,field,number,select,input,make,row,dialog,tr,status,signal}=kit(app,ui);
    function color(){
        const picker=app.colorPicker;
        const wheel=make('button','suite-wheel'),hex=input('HEX','color',picker.getColor());
        wheel.setAttribute('aria-label',tr('Цветовой круг'));
        const model=select('Модель',{HSV:'HSV',HSL:'HSL',OKLCH:'OKLCH'});
        const values=['H','S','V'].map(x=>number(x,0,0,360,.001)),labels=values.map(v=>field('',v));
        const sync=()=>{
            const space=model.value,axes=space==='OKLCH'?['H°','C','L%']:['H°','S%',space==='HSV'?'V%':'L%'];
            coordinates(hex.value,space).forEach((n,i)=>{
                labels[i].firstChild.textContent=axes[i];values[i].setAttribute('aria-label',axes[i]);
                values[i].max=i===0?360:i===1&&space==='OKLCH'?0.5:100;
                values[i].value=Number(n.toFixed(3));
            });
            wheel.style.setProperty('--chosen',hex.value);status.textContent=hex.value.toUpperCase();
        };
        const update=()=>{
            if(!values.every(v=>v.checkValidity()))return;
            hex.value=toHex(model.value,...values.map(v=>v.valueAsNumber));
            wheel.style.setProperty('--chosen',hex.value);status.textContent=hex.value.toUpperCase();
        };
        wheel.onclick=e=>{
            const rect=wheel.getBoundingClientRect(),x=e.clientX-rect.left-rect.width/2,y=e.clientY-rect.top-rect.height/2;
            if(!e.detail){values[0].value=(+values[0].value+15)%360;update();return;}
            hex.value=toHex('HSV',Math.atan2(x,-y)*180/Math.PI,Math.min(100,Math.hypot(x,y)*200/rect.width),100);sync();
        };
        for(const v of values)v.oninput=update;
        model.onchange=hex.oninput=sync;sync();
        const swatches=make('div','studio-chips');
        for(const item of new Set([...picker.history,...picker.customPalette])){
            if(!/^#[a-f0-9]{6}$/i.test(item))continue;
            const b=make('button','suite-swatch');b.title=item;b.setAttribute('aria-label',item);b.style.backgroundColor=item;
            b.onclick=()=>{hex.value=item;sync();};swatches.append(b);
        }
        const use=()=>{if(!values.every(v=>v.reportValidity()))throw Error(tr('Цветовой круг'));picker.setColorFromHex(hex.value.toUpperCase());picker.addToHistory(hex.value);};
        show('Цветовой круг',row(wheel,model,hex),row(...labels),swatches,row(action('В палитру',()=>{use();picker.addCurrentColorToCustomPalette();color();}),action('Применить',()=>{use();dialog.close();},true)));
    }
    function textStyle(){
        const layer=app.layerManager.getActiveLayer(),tool=app.tools.tools.text;
        if(!tool.canEditText(layer))throw Error(tr('Выберите текстовый слой'));
        const d=layer.textData;
        const fields=[['letterSpacing','Интервал',-8,64],['shearX','Наклон',-1,1,.05],['rotation','Поворот, °',-360,360],['outlinePx','Контур, px',0,4]];
        const controls=fields.map(([key,label,min,max,step])=>number(label,d[key]||0,min,max,step));
        const start=input('A','color',d.gradientColors?.[0]||d.color||'#ffffff'),end=input('B','color',d.gradientColors?.at(-1)||'#4488ff');
        const stroke=input('Контур','color',d.outlineHex||'#000000');
        const gradient=input('Градиент','checkbox');gradient.checked=d.colorMode==='gradient';
        show('Оформление текста',...fields.map((f,i)=>field(f[1],controls[i])),row(field('Контур',stroke),field('Градиент',gradient),start,end),
            action('Применить',()=>{
                if(!controls.every(c=>c.reportValidity()))return;
                const next=structuredClone(d);
                fields.forEach(([key],i)=>next[key]=controls[i].valueAsNumber);
                next.outlineHex=stroke.value;next.colorMode=gradient.checked?'gradient':'solid';
                if(gradient.checked)next.gradientColors=[start.value,...(d.gradientColors||[]).slice(1,-1),end.value];else next.color=start.value;
                const cmd=new TextDataCommand(layer,d,next,app.bus);cmd.execute();app.history.push(cmd);tool.syncUIWithLayer(layer);dialog.close();
            },true));
    }
    function lighting(){
        const d=app.getActiveProject().titleData;
        const fields=[['yaw','Поворот, °',-180,180],['pitch','Высота камеры',-80,80],['depth','Глубина',0,48],['brightness','Яркость',0,200],['contrast','Контраст',0,200],['saturation','Насыщенность',0,200]];
        const values=fields.map(([key,label,min,max])=>number(label,d[key]??d.appearance[key],min,max,.01));
        const material=select('Материал',Object.fromEntries(titleMaterials(d.font).map(v=>[v,v])),d.texture);
        const side=input('Тень','color',d.side),top=input('Свет','color',d.top);
        const preset=(name,yaw,pitch,light,shade)=>action(name,()=>{values[0].value=yaw;values[1].value=pitch;top.value=light;side.value=shade;});
        show('Камера и освещение',row(preset('Студия',0,-20,'#fff5da','#3d3555'),preset('Лунный свет',22,-30,'#aee7ff','#202654'),preset('Закат',-18,-15,'#ffd288','#631c48')),
            row(material,field('Свет',top),field('Тень',side)),...fields.map((f,i)=>field(f[1],values[i])),
            action('Применить',()=>{
                if(!values.every(c=>c.reportValidity()))return;
                if(app.titleEditor.change(data=>{
                    data.originalColors=false;data.top=top.value;data.side=side.value;data.texture=material.value;
                    fields.forEach(([key],i)=>{(i<3?data:data.appearance)[key]=values[i].valueAsNumber;});
                }))dialog.close();
            },true));
    }
    function inventory(){
        const grid=make('div','suite-slots'),preview=make('canvas','suite-screen');
        preview.width=app.config.width;preview.height=app.config.height;drawLayers(preview.getContext('2d'),app.layerManager.layers);
        const source=[...app.itemsPanel.items].sort((a,b)=>Number(app.itemsPanel.favorites.has(b.id))-Number(app.itemsPanel.favorites.has(a.id)));
        const search=input('Поиск'),choices=make('div','suite-strip'),carried=make('span');
        let hand=null;
        function icon(item){const img=make('img');img.src='assets/'+(item.folder||'items_minecraft')+'/'+item.file;img.alt=item.name||item.id;img.width=img.height=24;return img;}
        const take=item=>{hand=item;carried.replaceChildren(item?icon(item):tr('Пусто'));};
        const refresh=()=>{
            choices.replaceChildren();
            for(const item of source.filter(i=>(i.id+' '+i.name+' '+i.en).toLowerCase().includes(search.value.toLowerCase())).slice(0,36)){
                const b=make('button');b.append(icon(item));b.onclick=()=>take(item);choices.append(b);
            }
        };
        for(let i=0;i<36;i++){
            const slot=make('button');slot.setAttribute('aria-label',tr('Слот')+' '+(i+1));let content;
            slot.onclick=()=>{const prior=content;content=hand;take(prior);slot.replaceChildren(...(content?[icon(content)]:[]));};
            grid.append(slot);
        }
        take(null);refresh();search.oninput=refresh;
        const board=make('div','suite-board');board.append(preview,grid);
        show('Проверка инвентаря',row(search,carried,action('Сбросить',inventory)),choices,board,make('small','',tr('Выберите предмет и нажмите на слот. Тест не меняет проект.')));
    }
    return {color,textStyle,lighting,inventory};
}
