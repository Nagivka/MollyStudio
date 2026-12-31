import {translate as tr} from './Locale.mjs';
// Keep the listing independent of document size. A transaction always updates
// the index and the corresponding MLST together, including on quota failure.
function database(){
    return new Promise((resolve,reject)=>{
        const request=indexedDB.open('molly-studio-library',1);
        request.onupgradeneeded=()=>{
            request.result.createObjectStore('index',{keyPath:'id'});
            request.result.createObjectStore('documents');
        };
        request.onsuccess=()=>resolve(request.result);
        request.onerror=()=>reject(request.error);
    });
}
export async function access(mode,operation){
    const db=await database();
    try{
        return await new Promise((resolve,reject)=>{
            const tx=db.transaction(['index','documents'],mode);
            tx.onabort=()=>reject(tx.error||Error(tr('Не удалось обновить библиотеку')));
            try{
                const request=operation(tx.objectStore('index'),tx.objectStore('documents'));
                tx.oncomplete=()=>resolve(request.result);
            }catch(error){tx.abort();reject(error);}
        });
    }finally{db.close();}
}


const lastVersion=new Map();
export async function autoVersion(data){
    if(!globalThis.indexedDB||localStorage.getItem('studio-auto-versions')!=='1'||!data.draftId)return;
    const key=data.draftId,time=Date.now();
    if(time-(lastVersion.get(key)||0)<300000)return;
    lastVersion.set(key,time);
    try{
        const snapshot=structuredClone(data);
        const meta={id:crypto.randomUUID(),kind:'version',project:data.name,name:tr('Автоверсия'),auto:key,time};
        await access('readwrite',(index,docs)=>{
            const old=index.getAll();
            old.onsuccess=()=>{
                const rows=old.result.filter(r=>r.auto).sort((a,b)=>b.time-a.time);
                for(const v of [...rows.filter(r=>r.auto===key).slice(4),...rows.slice(49)]){docs.delete(v.id);index.delete(v.id);}
            };
            docs.add(snapshot,meta.id);return index.add(meta);
        });
    }catch(error){lastVersion.delete(key);throw error;}
}
