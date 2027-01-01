import {normalizeShortcutBindings} from '../core/Shortcuts.mjs';
import {kit} from './StudioKit.js';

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
        const state=()=>({version:1,layout:ui.layout(),theme:settings.get('theme'),liquidGlassEnabled:settings.get('liquidGlassEnabled'),shortcutBindings:settings.get('shortcutBindings'),accentColor:automatic.checked?'auto':accent.value,density:density.value});
        const apply=data=>{
            if(data?.version!==1||!['normal','compact','large'].includes(data.density)||settings.normalizeTheme(data.theme)!==data.theme||typeof data.liquidGlassEnabled!=='boolean'||(data.accentColor!=='auto'&&!/^#[0-9a-f]{6}$/i.test(data.accentColor))||!data.shortcutBindings||typeof data.shortcutBindings!=='object'||Array.isArray(data.shortcutBindings))throw Error(tr('Некорректный профиль'));
            if(data.layout!=null){
                const {panels,sizes,compact}=data.layout;
                const current=ui.layout();
                if(!Array.isArray(panels)||panels.length>32||new Set(panels.map(p=>p?.id)).size!==panels.length||
                    !panels.every(p=>current.panels.some(c=>c.id===p?.id)&&['','float','tab'].includes(p.dock)&& [p.active,p.expanded,p.pinned].every(v=>typeof v==='boolean'))||
                    !Array.isArray(sizes)||sizes.length!==current.sizes.length||!sizes.every(n=>n==null||Number.isFinite(n))||
                    typeof compact!=='boolean')throw Error(tr('Некорректный профиль'));
            }
            const keys=normalizeShortcutBindings(data.shortcutBindings);
            if(Object.keys(data.shortcutBindings).some(id=>keys[id]!==data.shortcutBindings[id]))throw Error(tr('Конфликт клавиш'));
            for(const key of ['theme','liquidGlassEnabled','accentColor','shortcutBindings'])settings.set(key,data[key]);
            if(data.layout)ui.applyLayout(data.layout);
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
    return {profiles};
}
