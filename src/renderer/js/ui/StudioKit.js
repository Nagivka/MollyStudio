import {translate as tr} from '../core/Locale.mjs';
import {safeFileStem} from '../core/FileNames.mjs';
export function kit(app,ui){
    const {make,dialog,button}=ui,signal=ui.signal;
    function row(...children){const node=make('div','studio-row');node.append(...children);return node;}
    function field(label,node){const el=make('label','studio-row');el.append(tr(label),node);return el;}
    function input(label,type='text',value=''){
        const node=make('input','md-input');Object.assign(node,{type,value});
        node.placeholder=tr(label);node.setAttribute('aria-label',tr(label));return node;
    }
    function number(label,value,min,max,step=1){
        return Object.assign(input(label,'number',value),{min,max,step,required:true});
    }
    function select(label,options,value){
        const node=make('select','md-select');node.setAttribute('aria-label',tr(label));
        for(const [key,text] of Object.entries(options))node.add(new Option(tr(text),key));
        if(value!=null)node.value=value;
        return node;
    }
    function action(label,fn,main=false){
        const node=button(tr(label),async()=>{
            if(node.disabled)return;
            node.disabled=true;
            try{await fn();}catch(err){if(!signal.aborted)status.textContent=err.message;}finally{node.disabled=false;}
        },main?'md-btn primary':'md-btn tonal');
        return node;
    }
    const status=make('p','suite-status');status.setAttribute('role','status');
    const show=(title,...items)=>ui.show(title,...items,status);
    const save=async(bytes,extension,name=app.getActiveProject().name)=>{
        signal.throwIfAborted();
        if(app.exportPanel.writing||app.exportPanel.busy)return;
        app.exportPanel.create();app.exportPanel.cancelled=false;
        const file=await app.exportPanel.saveBytes(bytes,safeFileStem(name)+'.'+extension,extension);
        status.textContent=file||tr('Отмена');
    };
    return {...ui,row,input,number,select,action,field,status,show,save,tr};
}
