import { bindAttribute, bindText } from '../core/Locale.mjs';

export function showToast(message, icon = 'info', duration = 2800, actions = [], values = {}) {
    let toastContainer = document.getElementById('toast-container');
    if (!toastContainer) {
        toastContainer = document.createElement('div');
        toastContainer.id = 'toast-container';
        toastContainer.className = 'toast-container';
        document.body.appendChild(toastContainer);
    }

    const toast = document.createElement('div');
    toast.className = 'md-toast';
    const iconElement = document.createElement('i');
    iconElement.className = 'material-symbols-rounded toast-icon';
    iconElement.setAttribute('aria-hidden','true');
    iconElement.textContent = icon;
    const messageElement = document.createElement('span');
    messageElement.className = 'toast-message';
    messageElement.setAttribute('role',icon === 'error' ? 'alert' : 'status');
    messageElement.setAttribute('aria-atomic','true');
    toast.append(iconElement, messageElement);
    if (actions.length) {
        toast.classList.add('toast-with-actions');
        const controls=document.createElement('div');controls.className='toast-actions';
        for(const action of actions){
            const button=document.createElement('button');button.type='button';button.className='md-btn outlined';
            bindText(button,action.label);
            button.addEventListener('click',async()=>{
                for(const control of controls.querySelectorAll('button'))control.disabled=true;
                try { if(await action.run()!==false)toast.remove(); }
                catch(error){showToast(error.message,'error');}
                finally {for(const control of controls.querySelectorAll('button'))control.disabled=false;}
            });
            controls.append(button);
        }
        const dismiss=document.createElement('button');dismiss.type='button';dismiss.className='md-icon-btn';
        bindAttribute(dismiss,'aria-label','Закрыть уведомление');
        dismiss.innerHTML='<i class="material-symbols-rounded" aria-hidden="true">close</i>';
        dismiss.addEventListener('click',()=>toast.remove());controls.append(dismiss);toast.append(controls);
    }

    toastContainer.appendChild(toast);
    bindText(messageElement, message, values);
    requestAnimationFrame(() => {
        toast.classList.add('show');
    });

    if (duration > 0) {
        let timer;
        const schedule = () => {
            clearTimeout(timer);
            if (toast.matches(':hover, :focus-within')) return;
            timer = setTimeout(() => {
                toast.classList.remove('show');
                setTimeout(() => toast.remove(), 220);
            }, duration);
        };
        toast.addEventListener('pointerenter', () => clearTimeout(timer));
        toast.addEventListener('pointerleave', schedule);
        toast.addEventListener('focusin', () => clearTimeout(timer));
        toast.addEventListener('focusout', () => queueMicrotask(schedule));
        schedule();
    }
    return toast;
}
