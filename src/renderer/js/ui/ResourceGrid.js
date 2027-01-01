// Maintain a bounded number of live cards, including two overscan rows.
export function resourceGrid(grid){
    const scroller=grid.parentElement;
    let items=[],create,columns=1,step=46,focus=0,previous='';
    function paint(force=false){
        const width=grid.clientWidth;
        columns=Math.max(1,Math.floor((width+6)/step));
        const rows=Math.ceil(items.length/columns);
        const from=Math.max(0,Math.min(rows-1,Math.floor(scroller.scrollTop/step)-2));
        const end=Math.min(rows,Math.ceil((scroller.scrollTop+scroller.clientHeight)/step)+3);
        const key=[from,end,columns,step].join('/');
        if(!force&&previous===key)return;
        previous=key;
        const hadFocus=grid.contains(document.activeElement);
        grid.style.gridTemplateColumns='repeat('+columns+', '+(step-6)+'px)';
        grid.style.paddingBlock=from*step+'px '+Math.max(0,(rows-end)*step)+'px';
        const start=from*columns,limit=Math.min(items.length,end*columns);
        if(focus<start||focus>=limit)focus=Math.min(items.length-1,start+2*columns);
        if(focus>=limit)focus=start;
        const fragment=document.createDocumentFragment();
        for(let i=start;i<limit;i++){
            const cell=create(items[i]);cell.dataset.index=String(i);
            cell.tabIndex=i===focus?0:-1;
            fragment.append(cell);
        }
        grid.replaceChildren(fragment);
        if(hadFocus)grid.querySelector('[tabindex="0"]')?.focus({preventScroll:true});
    }
    scroller.addEventListener('scroll',()=>paint(),{passive:true});
    new ResizeObserver(()=>paint()).observe(scroller);
    grid.addEventListener('focusin',e=>{
        if(e.target.dataset.index==null)return;
        focus=Number(e.target.dataset.index);
        for(const el of grid.children)el.tabIndex=el===e.target?0:-1;
    });
    return {
        show(list,factory,size,reset){
            items=list;create=factory;step=size+6;
            grid.style.setProperty('--resource-size',size+'px');
            if(reset){focus=0;scroller.scrollTop=0;}
            paint(true);
        },
        move(index,key){
            const offset={ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns};
            focus=Math.max(0,Math.min(items.length-1,key==='Home'?0:key==='End'?items.length-1:index+offset[key]));
            const top=Math.floor(focus/columns)*step;
            if(top<scroller.scrollTop)scroller.scrollTop=top;
            else if(top+step>scroller.scrollTop+scroller.clientHeight)scroller.scrollTop=top+step-scroller.clientHeight;
            paint(true);
        }
    };
}
