import {TextDataCommand} from '../core/Commands.js';
import {titleMaterials} from '../core/TitleDocument.mjs';
import {kit} from './StudioKit.js';

export function creative(app,ui){
    const {show,action,field,number,select,input,make,row,dialog,tr,status,signal}=kit(app,ui);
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
    return {textStyle,lighting};
}
