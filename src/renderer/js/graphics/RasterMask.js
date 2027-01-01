// Mask canvases are immutable document data. Only their alpha channel is used.
function surface(width,height){
    return Object.assign(document.createElement('canvas'),{width,height});
}

export function resizeMask(mask,width,height,offset){
    const canvas=surface(width,height),ctx=canvas.getContext('2d');
    ctx.imageSmoothingEnabled=false;
    if(offset){
        const [x,y]=offset;
        if(mask.background===255){
            ctx.fillRect(0,0,width,height);
            ctx.clearRect(x,y,mask.canvas.width,mask.canvas.height);
        }
        ctx.drawImage(mask.canvas,x,y);
    }else ctx.drawImage(mask.canvas,0,0,width,height);
    return {...mask,canvas};
}

export function applyMask(ctx,mask){
    if(!mask||mask.disabled)return;
    ctx.save();
    try{
        ctx.globalAlpha=1;
        ctx.globalCompositeOperation='destination-in';
        ctx.drawImage(mask.canvas,0,0);
    }finally{ctx.restore();}
}
