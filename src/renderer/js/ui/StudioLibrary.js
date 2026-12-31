import {translate as tr} from '../core/Locale.mjs';
import {validateProjectDocument} from '../core/ProjectValidation.mjs';
import {listRecoveryDrafts,readRecoveryDraft} from '../core/RecoveryDraftStore.mjs';
import {createProjectThumbnail} from './ProjectThumbnail.js';

import {access} from '../core/StudioStore.mjs';
export async function openLibrary(app,{dialog,show,make,button}){
    const manager=app.projectManager,project=app.getActiveProject();
    if(!project)return;
    const title='Версии, шаблоны и восстановление';
    const list=make('div','studio-list');
    const status=make('p');status.setAttribute('role','status');
    const input=make('input','md-input');
    input.maxLength=90;input.value=project.name.slice(0,90);input.setAttribute('aria-label',tr('Название'));
    const actions=make('div','studio-row');
    let busy=false;
    const guard=fn=>async()=>{
        if(busy)return;
        busy=true;status.textContent=tr('Загрузка…');
        const cancel=e=>e.preventDefault();
        dialog.addEventListener('cancel',cancel);
        dialog.querySelector('header button').disabled=true;
        try{await fn();status.textContent='';}
        catch(err){status.textContent=err.message||tr('Не удалось обновить библиотеку');}
        finally{busy=false;dialog.removeEventListener('cancel',cancel);dialog.querySelector('header button').disabled=false;}
    };
    async function capture(){
        if(app.getActiveProject()!==project||app.prefixEditor?.commitPendingEdit?.()===false||
           app.titleEditor?.commitPendingEdit?.()===false||!await manager.prepareProjectForSave(project)||
           app.getActiveProject()!==project)throw Error(tr('Завершите редактирование и попробуйте снова'));
        const data=structuredClone(manager.serializeProject(project.id));
        validateProjectDocument(data);
        return data;
    }
    async function store(kind){
        const name=input.value.trim();
        if(!name){input.focus();throw Error(tr('Введите название'));}
        const data=await capture(),meta={id:crypto.randomUUID(),kind,name,project:project.name,time:Date.now(),parent:project.versionParent||null};
        meta.thumb=(await createProjectThumbnail(data)).dataUrl;
        await access('readwrite',(index,docs)=>{docs.add(data,meta.id);return index.add(meta);});
        if(kind==='version')project.versionParent=meta.id;
        await refresh();
    }
    async function openCopy(data,parent){
        if(!data||app.getActiveProject()!==project)throw Error(tr('Откройте библиотеку заново'));
        const copy=await manager.deserializeProject({...data,name:data.name+' · '+tr('Копия')},'');
        if(!copy)throw Error(tr('Не удалось открыть копию'));
        copy.versionParent=parent;manager.savedFingerprints.delete(copy.id);
        manager.queueAutosave(copy.id);
        dialog.close();
    }
    async function comparison(item){
        const current=await capture(),old=await access('readonly',(_,docs)=>docs.get(item.id));
        const before=await createProjectThumbnail(old),after=await createProjectThumbnail(current);
        const frame=make('div','studio-comparison'),range=make('input');
        range.type='range';range.value='50';range.setAttribute('aria-label',tr('Сравнить'));
        for(const [data,alt] of [[before,item.name],[after,project.name]]){
            const image=make('img');image.src=data.dataUrl;image.alt=alt;frame.append(image);
        }
        range.oninput=()=>frame.style.setProperty('--split',range.value+'%');
        const info=make('p','',item.name+' · '+before.width+' × '+before.height+'    /    '+project.name+' · '+after.width+' × '+after.height);
        list.replaceChildren(info,frame,range,button(tr('Назад'),guard(refresh)));
        range.focus();
    }
    async function refresh(){
        const items=await access('readonly',index=>index.getAll());
        const drafts=await listRecoveryDrafts(localStorage);
        list.replaceChildren();
        for(const [key,label] of [['version','Версии'],['template','Шаблоны'],['draft','Аварийные копии']]){
            list.append(make('h3','',tr(label)));
            const rows=key==='draft'?drafts:items.filter(x=>x.kind===key).sort((a,b)=>b.time-a.time);
            if(!rows.length)list.append(make('small','',tr('Пока пусто')));
            for(const item of rows){
                const row=make('div','studio-row');
                const label=make('div','studio-record',item.name||item.draft?.project?.name||tr('Проект'));
                label.append(make('small','',(item.project?item.project+' · ':'')+new Date(item.time||item.timestamp).toLocaleString()));
                if(item.thumb){const img=make('img','suite-thumb');img.alt='';img.src=item.thumb;img.loading='lazy';row.append(img);}
                if(item.parent)label.append(make('small','',tr('Ветка')+' · '+(items.find(v=>v.id===item.parent)?.name||'…')));
                row.append(label,button(tr('Открыть копию'),guard(async()=>{
                    const data=key==='draft'?(item.draft.summary?(await readRecoveryDraft(localStorage,item.draftId))?.draft.project:item.draft.project)
                        :await access('readonly',(_,docs)=>docs.get(item.id));
                    await openCopy(data,item.id);
                })));
                if(key!=='draft'){
                    const remove=button(tr('Удалить'),()=>{
                        const confirm=button(tr('Подтвердить'),guard(async()=>{
                            await access('readwrite',(index,docs)=>{docs.delete(item.id);return index.delete(item.id);});
                            await refresh();
                        }),'md-btn danger');
                        remove.replaceWith(confirm,button(tr('Отмена'),guard(refresh)));confirm.focus();
                    },'md-btn text');
                    row.append(button(tr('Сравнить'),guard(()=>comparison(item)),'md-btn text'),remove);
                }
                list.append(row);
            }
        }
    }
    actions.append(button(tr('Сохранить версию'),guard(()=>store('version')),'md-btn primary'),
        button(tr('Создать шаблон'),guard(()=>store('template'))));
    const automatic=make('input');automatic.type='checkbox';automatic.checked=localStorage.getItem('studio-auto-versions')==='1';
    automatic.onchange=()=>localStorage.setItem('studio-auto-versions',automatic.checked?'1':'0');
    const option=make('label','studio-row');option.append(automatic,tr('Автоверсии при изменениях · до 5 на проект'));
    show(title,input,actions,option,status,list);
    await guard(refresh)();
}
