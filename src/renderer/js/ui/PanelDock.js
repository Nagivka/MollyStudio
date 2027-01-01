// Inspector panels can share one place as tabs. Floating panels and separate
// windows from earlier versions fall back to the normal column.
export function panelDock(panels,remember){
    const bar=document.createElement('nav');
    bar.className='dock-tabs';bar.hidden=true;
    const title=p=>p.querySelector('.md-panel-title').textContent.trim();
    function tabs(active){
        const group=panels().filter(p=>p.classList.contains('dock-tab'));
        if(!group.includes(active))active=group.find(p=>!p.classList.contains('dock-away'))||group[0];
        bar.replaceChildren();bar.hidden=!group.length;
        for(const panel of panels()){
            panel.classList.toggle('dock-away',group.includes(panel)&&panel!==active);
            if(!group.includes(panel))continue;
            const button=document.createElement('button');
            button.textContent=title(panel);button.className='md-btn tonal';
            button.setAttribute('aria-pressed',String(panel===active));
            button.onclick=()=>{tabs(panel);remember();bar.querySelector('[aria-pressed=true]').focus();};
            bar.append(button);
        }
        if(group.length)group[0].before(bar);
        else bar.remove();
    }
    function mode(p,state){
        p.classList.toggle('dock-tab',state==='tab');
        tabs(state==='tab'?p:null);
    }
    document.addEventListener('molly-language-changed',()=>tabs());
    return {mode,
        save:p=>({dock:p.classList.contains('dock-tab')?'tab':'',active:!p.classList.contains('dock-away')}),
        restore(items){
            for(const p of panels())mode(p,items.find(item=>item?.id===p.id)?.dock);
            tabs(panels().find(p=>items.some(item=>item?.id===p.id&&item.dock==='tab'&&item.active)));
        }};
}
