let installed = false;

export function installLiquidGlassMotion() {
    if (installed || typeof window === 'undefined' || typeof document.addEventListener !== 'function') return;
    installed = true;
    let target = null, point = null, frame = 0;
    const preferences = ['prefers-reduced-motion: reduce', 'prefers-reduced-transparency: reduce', 'prefers-contrast: more', 'forced-colors: active'].map(query => matchMedia(`(${query})`));
    const allowed = () => document.documentElement.hasAttribute('data-liquid-glass')
        && !document.documentElement.dataset.theme?.includes('minecraft')
        && !document.documentElement.classList.contains('no-animations')
        && !preferences.some(preference => preference.matches);
    function lens(){
        const root=document.documentElement;
        if(!allowed()){root.style.removeProperty('--studio-lens');return;}
        if(!document.getElementById('studio-refraction')){
            const map=document.createElement('canvas');map.width=map.height=128;
            const ctx=map.getContext('2d'),data=ctx.createImageData(128,128);
            const edge=n=>128+Math.round(116*Math.sign(64-n)*Math.max(0,1-Math.min(n,127-n)/11)**2);
            for(let y=0;y<128;y++)for(let x=0;x<128;x++)data.data.set([edge(x),edge(y),128,255],4*(y*128+x));
            ctx.putImageData(data,0,0);
            const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
            svg.setAttribute('width','0');svg.setAttribute('height','0');svg.style.position='absolute';svg.setAttribute('aria-hidden','true');
            svg.innerHTML='<filter id="studio-refraction" color-interpolation-filters="sRGB" x="0%" y="0%" width="100%" height="100%"><feImage preserveAspectRatio="none" result="normal"/><feDisplacementMap in="SourceGraphic" in2="normal" scale="22" xChannelSelector="R" yChannelSelector="G"/></filter>';
            svg.querySelector('feImage').setAttribute('href',map.toDataURL());
            document.body.append(svg);
        }
        root.style.setProperty('--studio-lens','url("#studio-refraction") blur(9px)');
    }
    lens();
    const clear = () => {
        cancelAnimationFrame(frame);
        frame = 0;
        point = null;
        if (target) {
            for (const property of ['--glass-light-x', '--glass-light-y']) target.style.removeProperty(property);
            target = null;
        }
    };
    const update = () => {
        frame = 0;
        if (!allowed() || !target?.isConnected) { clear(); return; }
        const rect = target.getBoundingClientRect();
        target.style.setProperty('--glass-light-x', `${Math.round(Math.max(0, Math.min(rect.width, point.x - rect.left)))}px`);
        target.style.setProperty('--glass-light-y', `${Math.round(Math.max(0, Math.min(rect.height, point.y - rect.top)))}px`);
    };
    document.addEventListener('pointermove', event => {
        if (!target && !document.documentElement.hasAttribute('data-liquid-glass')) return;
        if (event.pointerType === 'touch' || event.buttons || !allowed()) { clear(); return; }
        const next = event.target.closest?.('.md-btn,.m3-btn,.md-icon-btn,.doc-tab,.settings-tab-btn,.m3-recent-card,.studio-dialog,.dock-float,.menu-dropdown');
        if (!next || next.disabled || next.closest('[inert]')) { clear(); return; }
        if (next !== target) { clear(); target = next; }
        point = {x: event.clientX, y: event.clientY};
        if (!frame) frame = requestAnimationFrame(update);
    }, {passive: true});
    document.addEventListener('pointerout', event => { if (target && !target.contains(event.relatedTarget)) clear(); });
    document.addEventListener('scroll', clear, {capture: true, passive: true});
    window.addEventListener('blur', clear);
    window.addEventListener('pagehide', clear);
    document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });
    new MutationObserver(() => { lens();if (!allowed()) clear(); }).observe(document.documentElement, {
        attributes: true, attributeFilter: ['class', 'data-theme', 'data-liquid-glass']
    });
    for (const preference of preferences) preference.addEventListener('change', ()=>{clear();lens();});
}
