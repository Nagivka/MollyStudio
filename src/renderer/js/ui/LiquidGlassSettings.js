import {bindText} from '../core/Locale.mjs';

export function renderLiquidGlassSettings(container,settings) {
    const row=document.createElement('section');
    row.className='settings-group studio-style';
    row.innerHTML=`<h3 class="settings-group-title"></h3>
        <div class="style-options">
          <label><input type="radio" name="studio-style" value="material">
            <span class="style-sample sample-material" aria-hidden="true"><i></i><i></i><i></i></span>
            <strong>Material 3 Expressive</strong></label>
          <label><input type="radio" name="studio-style" value="glass" id="setting-liquid-glass" aria-describedby="liquid-glass-description">
            <span class="style-sample sample-glass" aria-hidden="true"><i></i><i></i><i></i></span>
            <strong>Liquid Glass</strong></label>
        </div><p class="settings-group-desc" id="liquid-glass-description"></p>`;
    container.prepend(row);
    bindText(row.querySelector('h3'),'Стиль интерфейса');
    const [material,glass]=row.querySelectorAll('input');
    const update=()=>{
        const pixel=settings.get('theme').includes('minecraft');
        glass.disabled=material.disabled=pixel;
        glass.checked=!pixel&&settings.get('liquidGlassEnabled');
        material.checked=!pixel&&!glass.checked;
        bindText(row.querySelector('p'),pixel?'Liquid Glass недоступен в темах Minecraft.':
            glass.checked?'Полупрозрачные панели, мягкое размытие фона и стеклянные блики.':'Тональные панели и выразительные формы элементов управления.');
    };
    row.addEventListener('change',()=>{settings.set('liquidGlassEnabled',glass.checked);update();});
    const observer=new MutationObserver(update);
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','data-liquid-glass']});
    window.addEventListener('molly-language-changed',update);
    update();
    return ()=>{observer.disconnect();window.removeEventListener('molly-language-changed',update);};
}
