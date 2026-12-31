import {translate as tr} from '../core/Locale.mjs';

export function panelDock(picker,panels,remember){
    const bar=document.createElement('nav');
    bar.className='dock-tabs';bar.hidden=true;
    const windows=new Map();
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
    function position(p,x,y){
        p.style.setProperty('--dock-x',Math.round(Math.max(0,Math.min(innerWidth-p.offsetWidth,x)))+'px');
        p.style.setProperty('--dock-y',Math.round(Math.max(36,Math.min(innerHeight-60,y)))+'px');
    }
    function mode(p,state,x=80,y=120){
        p.classList.toggle('dock-float',state==='float');
        p.classList.toggle('dock-tab',state==='tab');
        p.querySelector('.md-panel-header').draggable=state!=='float'&&!p.classList.contains('studio-pinned');
        if(state==='float')position(p,x,y);
        tabs(state==='tab'?p:null);
    }
    for(const p of panels()){
        const h=p.querySelector('.md-panel-header');
        h.addEventListener('dragstart',e=>{
            if(!p.classList.contains('dock-float'))return;
            e.preventDefault();
        });
        h.addEventListener('pointerdown',e=>{
            if(e.button!==0||!p.classList.contains('dock-float')||e.target.closest('button,input,select'))return;
            const r=p.getBoundingClientRect();
            const drag=ev=>{
                if(Math.hypot(e.clientX-ev.clientX,e.clientY-ev.clientY)<3)return;
                position(p,r.left+ev.clientX-e.clientX,r.top+ev.clientY-e.clientY);
                moved=true;
            };
            let moved=false;
            const end=()=>{
                h.removeEventListener('pointermove',drag);
                if(!moved)return;
                const cancel=ev=>{ev.preventDefault();ev.stopImmediatePropagation();};
                h.addEventListener('click',cancel,true);
                setTimeout(()=>h.removeEventListener('click',cancel,true),0);
                remember();
            };
            h.setPointerCapture(e.pointerId);
            h.addEventListener('pointermove',drag);
            h.addEventListener('lostpointercapture',end,{once:true});
        });
    }
    window.addEventListener('resize',()=>{
        for(const p of panels())if(p.classList.contains('dock-float'))position(p,p.offsetLeft,p.offsetTop);
    });
    window.addEventListener('molly-language-changed',()=>tabs());
    window.addEventListener('pagehide',()=>{for(const child of windows.values())child.close();});
    function external(p){
        if(windows.get(p)&&!windows.get(p).closed)return windows.get(p).focus();
        const child=window.open('panel.html','studio-'+p.id,'popup,width=360,height=650');
        if(!child)throw Error(tr('Не удалось открыть окно'));
        windows.set(p,child);
        // The secondary display owns no model or project bridge. Relay controls
        // to their live counterparts and only refresh a changed panel.
        const deadline=performance.now()+15000;
        const ready=setInterval(()=>{
            if(performance.now()>deadline){clearInterval(ready);child.close();windows.delete(p);return;}
            if(child.closed){clearInterval(ready);windows.delete(p);return;}
            const doc=child.document;
            if(!doc.getElementById('dock-surface'))return;
            clearInterval(ready);
            const panelRoot=doc.getElementById('dock-surface');
            let sources=new WeakMap(),frame=0,dirty=true,dragging=false;
            function render(){
                frame=0;
                if(child.closed||!dirty||dragging)return;
                if(doc.activeElement?.matches('input,select,textarea')&&sources.get(doc.activeElement)?.isConnected)return;
                dirty=false;
                const root=document.documentElement;
                for(const key of ['lang','class','style','data-theme','data-liquid-glass']){
                    if(root.hasAttribute(key))doc.documentElement.setAttribute(key,root.getAttribute(key));
                    else doc.documentElement.removeAttribute(key);
                }
                doc.title=title(p)+' · MollyStudio';
                const copy=p.cloneNode(true);
                copy.classList.remove('dock-away','dock-tab','dock-float');
                copy.classList.add('expanded');
                const originals=[p,...p.querySelectorAll('*')];
                sources=new WeakMap();
                [copy,...copy.querySelectorAll('*')].forEach((el,i)=>{
                    const from=originals[i];sources.set(el,from);
                    if(el.matches('select,input:not([type=file]),textarea'))el.value=from.value;
                    if(from===picker.cursor){el.style.left=picker.sat+'%';el.style.top=(100-picker.val)+'%';}
                    if(el.matches('canvas')&&from.width&&from.height)el.getContext('2d')?.drawImage(from,0,0);
                });
                const scrollers=[...panelRoot.querySelectorAll('*')].map(el=>el.scrollTop);
                panelRoot.replaceChildren(copy);
                [...panelRoot.querySelectorAll('*')].forEach((el,i)=>{if(scrollers[i])el.scrollTop=scrollers[i];});
            }
            function schedule(){dirty=true;if(!frame)frame=requestAnimationFrame(render);}
            const watch=new MutationObserver(schedule);
            watch.observe(p,{subtree:true,childList:true,attributes:true,characterData:true});
            watch.observe(document.documentElement,{attributes:true});
            for(const type of ['input','change','click','dblclick','keydown','pointerdown','pointermove','pointerup','pointercancel']){
                panelRoot.addEventListener(type,e=>{
                    const src=sources.get(e.target);
                    if(!src?.isConnected||src.disabled||document.querySelector('dialog[open],.modal-overlay.show'))return;
                    if(type==='input'||type==='change'){
                        if(src.type==='file')return;
                        src.value=e.target.value;if(src.type==='checkbox')src.checked=e.target.checked;
                        src.dispatchEvent(new Event(type,{bubbles:true}));schedule();
                    }else if(type.startsWith('pointer')){
                        if(src!==picker.canvas)return;
                        if(type==='pointerdown'&&e.button===0){
                            dragging=true;e.target.setPointerCapture(e.pointerId);
                        }
                        if(!dragging)return;
                        if(type==='pointercancel'){dragging=false;schedule();return;}
                        const rect=e.target.getBoundingClientRect();
                        if(!rect.width||!rect.height){dragging=false;return;}
                        picker.sat=Math.min(100,Math.max(0,100*(e.clientX-rect.left)/rect.width));
                        picker.val=Math.min(100,Math.max(0,100*(rect.bottom-e.clientY)/rect.height));
                        picker.updateColor();
                        const marker=picker.cursor&&doc.getElementById(picker.cursor.id);
                        if(marker){marker.style.left=picker.sat+'%';marker.style.top=(100-picker.val)+'%';}
                        if(type==='pointerup'){
                            dragging=false;picker.addToHistory(picker.activeTarget==='fg'?picker.fgColor:picker.bgColor);schedule();
                        }
                    }else if(type==='keydown'){
                        if(src!==picker.canvas&&!src.matches('input,select,textarea'))return;
                        const key=new KeyboardEvent('keydown',{key:e.key,code:e.code,shiftKey:e.shiftKey,cancelable:true});
                        if(!src.dispatchEvent(key))e.preventDefault();
                        if(['Enter','Escape'].includes(e.key))e.target.blur();
                    }else if(!src.closest('input,select,textarea,.md-panel-header')){
                        src.dispatchEvent(new MouseEvent(type,{bubbles:true,cancelable:true,shiftKey:e.shiftKey,ctrlKey:e.ctrlKey,metaKey:e.metaKey}));
                    }
                });
            }
            panelRoot.addEventListener('focusout',schedule);
            child.addEventListener('pagehide',()=>{cancelAnimationFrame(frame);watch.disconnect();windows.delete(p);},{once:true});
            render();
        },80);
    }
    return {mode,external,tabs,
        save:p=>({dock:p.classList.contains('dock-tab')?'tab':p.classList.contains('dock-float')?'float':'',active:!p.classList.contains('dock-away'),x:p.offsetLeft,y:p.offsetTop}),
        restore(items){
            for(const p of panels()){
                const saved=items.find(item=>item?.id===p.id);
                mode(p,saved?.dock,Number(saved?.x)||0,Number(saved?.y)||80);
            }
            tabs(panels().find(p=>items.some(item=>item?.id===p.id&&item.dock==='tab'&&item.active)));
        }};
}
