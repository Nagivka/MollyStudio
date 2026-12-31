import {textureDimensions} from '../core/TextureHeader.mjs';
import {access} from '../core/StudioStore.mjs';
import {normalizeShortcutBindings} from '../core/Shortcuts.mjs';
import {kit} from './StudioKit.js';
import {validateProjectDocument} from '../core/ProjectValidation.mjs';

export function extras(app,ui){
    const {dialog,make,field,input,number,select,action,row,show,tr,signal,status,save}=kit(app,ui);
    const settings=app.settingsManager;
    function profiles(){
        const name=input('Название'),accent=input('Акцент','color',/^#[0-9a-f]{6}$/i.test(settings.get('accentColor'))?settings.get('accentColor'):'#4488ff');
        const density=select('Плотность',{normal:'Стандартная',compact:'Компактная',large:'Крупная'},localStorage.getItem('studio-size')||(document.documentElement.classList.contains('studio-compact')?'compact':'normal'));
        const automatic=input('Авто','checkbox');automatic.checked=settings.get('accentColor')==='auto';
        accent.oninput=()=>{automatic.checked=false;};
        let saved=[];
        try{
            const profiles=JSON.parse(localStorage.getItem('studio-profiles')||'[]');
            if(Array.isArray(profiles))saved=profiles.filter(x=>typeof x?.name==='string'&&x.settings);
        }catch{status.textContent=tr('Некорректный профиль');}
        const state=()=>({version:1,theme:settings.get('theme'),liquidGlassEnabled:settings.get('liquidGlassEnabled'),shortcutBindings:settings.get('shortcutBindings'),accentColor:automatic.checked?'auto':accent.value,density:density.value});
        const apply=data=>{
            if(data?.version!==1||!['normal','compact','large'].includes(data.density)||settings.normalizeTheme(data.theme)!==data.theme||typeof data.liquidGlassEnabled!=='boolean'||(data.accentColor!=='auto'&&!/^#[0-9a-f]{6}$/i.test(data.accentColor))||!data.shortcutBindings||typeof data.shortcutBindings!=='object'||Array.isArray(data.shortcutBindings))throw Error(tr('Некорректный профиль'));
            const keys=normalizeShortcutBindings(data.shortcutBindings);
            if(Object.keys(data.shortcutBindings).some(id=>keys[id]!==data.shortcutBindings[id]))throw Error(tr('Конфликт клавиш'));
            for(const key of ['theme','liquidGlassEnabled','accentColor','shortcutBindings'])settings.set(key,data[key]);
            ui.size(data.density);dialog.close();
        };
        const store=items=>{localStorage.setItem('studio-profiles',JSON.stringify(items));profiles();};
        const file=input('Импорт','file');file.accept='.json';
        const read=action('Импорт',async()=>{
            const source=file.files[0];if(!source||source.size>65536)throw Error(tr('Выберите JSON до 64 КБ'));
            const data=JSON.parse(await source.text());signal.throwIfAborted();apply(data);
        });
        const list=saved.map((p,i)=>row(action(p.name,()=>apply(p.settings)),action('Удалить',()=>store(saved.filter((_,j)=>j!==i)))));
        show('Профили и оформление',row(field('Акцент',accent),field('Авто',automatic),density,action('Применить',()=>apply(state()),true)),
            row(name,action('Сохранить',()=>{
                const title=name.value.trim();if(!title||title.length>60||saved.some(p=>p.name===title))throw Error(tr('Выберите другое название'));
                store([...saved,{name:title,settings:state()}]);
            })),...list,action('Экспорт профиля',()=>save(new TextEncoder().encode(JSON.stringify(state(),null,2)),'json','MollyStudio')),row(file,read));
    }
    async function resources(){
        const find=input('Поиск'),collection=input('Коллекция'),file=input('Текстуры','file');file.multiple=true;file.accept='image/png,image/webp,image/jpeg';
        const list=make('div','studio-list');
        let generation=0;
        const refresh=async()=>{
            const seq=++generation;
            const all=await access('readonly',index=>index.getAll());
            if(seq!==generation||signal.aborted)return;
            list.replaceChildren();
            for(const item of all.filter(i=>i.kind==='resource'&&(i.name+' '+i.collection).toLowerCase().includes(find.value.toLowerCase())).sort((a,b)=>Number(!!b.star)-Number(!!a.star))){
                const img=make('img','suite-thumb');img.alt='';img.src=item.thumb;img.loading='lazy';
                list.append(row(img,action(item.collection+' · '+item.name,async()=>{
                    const blob=await access('readonly',(_,docs)=>docs.get(item.id));signal.throwIfAborted();
                    if(await app.importImage(blob,{name:item.name,position:'item'}))dialog.close();
                }),action(item.star?'★':'☆',async()=>{await access('readwrite',index=>index.put({...item,star:!item.star}));await refresh();}),
                action('Удалить',async()=>{await access('readwrite',(index,docs)=>{docs.delete(item.id);return index.delete(item.id);});await refresh();})));
            }
            if(!list.childElementCount)list.append(make('p','',tr('Пока пусто')));
        };
        const add=action('Добавить',async()=>{
            if(!file.files.length||file.files.length>32)throw Error(tr('Выберите от 1 до 32 файлов'));
            for(const blob of Array.from(file.files)){
                signal.throwIfAborted();
                if(blob.size>16777216||!['image/png','image/jpeg','image/webp'].includes(blob.type))throw Error(tr('Текстура до 16 МБ'));
                textureDimensions(new Uint8Array(await blob.arrayBuffer()),blob.type);
                signal.throwIfAborted();
                const bmp=await createImageBitmap(blob);
                try{
                    signal.throwIfAborted();
                    if(Math.max(bmp.width,bmp.height)>4096)throw Error('4096 px');
                    const c=make('canvas');c.width=c.height=64;const ctx=c.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.drawImage(bmp,0,0,64,64);
                    const meta={id:crypto.randomUUID(),kind:'resource',name:blob.name.slice(0,96),collection:collection.value.trim().slice(0,60)||tr('Текстуры'),thumb:c.toDataURL()};
                    await access('readwrite',(index,docs)=>{docs.add(blob,meta.id);return index.add(meta);});
                }finally{bmp.close();}
            }
            file.value='';await refresh();
        },true);
        find.oninput=()=>refresh().catch(e=>status.textContent=e.message);
        show('Мои ресурсы',row(file,collection,add),find,list);await refresh();
    }
    function tutorial(){
        let step=0;
        const lessons=[['Холст','Создайте отдельный учебный проект. Ваш документ останется открыт.'],['Кисть','Выберите кисть в панели слева. Нажим и симметрия находятся в команде «Динамика кисти».'],['Слои','Переключайте слои справа. Экспериментируйте с непрозрачностью и видимостью.'],['Экспорт','Нажмите Ctrl+K и найдите «Анимация и экспорт». Каждый слой станет кадром.']];
        const page=()=>{
            const [title,desc]=lessons[step];
            const illustration=make('canvas','suite-screen');illustration.width=illustration.height=16;
            const ctx=illustration.getContext('2d');
            const draw=i=>{
                ctx.clearRect(0,0,16,16);ctx.fillStyle='#233451';ctx.fillRect(2,2,12,12);
                ctx.fillStyle=['#51e2c0','#e0b858','#7485ff'][i];ctx.fillRect(4,4,8,8);ctx.fillStyle='white';ctx.fillRect(5+i,5,2,2);
            };
            draw(step%3);
            show('Обучение',make('h3','',(step+1)+' / 4 · '+tr(title)),illustration,make('p','',tr(desc)),
                row(action('Назад',()=>{if(step){step--;page();}}),action(step===3?'Создать пример':'Далее',async()=>{
                    if(step<3){step++;page();return;}
                    const data={name:tr('Пример'),type:'canvas',mollyVersion:2,config:{width:16,height:16},layers:[0,1,2].map(i=>{draw(i);return {id:'demo'+i,type:'bitmap',name:tr('Кадр')+' '+(i+1),frameTicks:5,dataUrl:illustration.toDataURL()};})};
                    validateProjectDocument(data);
                    const copy=await app.projectManager.deserializeProject(data,'');
                    if(copy){app.projectManager.savedFingerprints.delete(copy.id);app.projectManager.queueAutosave(copy.id);dialog.close();}
                },true)));
        };page();
    }
    function changes(){
        show('Что нового в 1.5.0',...[
            'Цветовой круг · HSV, HSL, OKLCH',
            'Анимация · GIF, APNG, PNG, .mcmeta',
            'Векторный экспорт SVG и растровый WebP',
            'Профили клавиш, темы и плотность интерфейса',
            'Шаблоны, ветви истории и автоматические версии'
        ].map(item=>make('p','',tr(item))),action('Обучение',tutorial,true));
    }
    return {profiles,resources,tutorial,changes};
}
