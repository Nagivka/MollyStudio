// Non-destructive edge shading. Read alpha from the original bitmap to avoid
// feeding the generated outline or shadow back into the next evaluation.
export function relief(ctx,source,style){
    const w=source.width,h=source.height;
    const rgba=source.getContext('2d').getImageData(0,0,w,h).data;
    const result=ctx.getImageData(0,0,w,h),out=result.data;
    const depth=Math.max(1,Math.min(12,Math.round(Number(style.width)||1)));
    const strength=Math.min(100,Math.max(0,Number(style.amount)||0))/100;
    const rgb=hex=>[1,3,5].map(i=>parseInt((/^#[0-9a-f]{6}$/i.test(hex)?hex:'#ffffff').slice(i,i+2),16));
    const start=rgb(style.top),end=rgb(style.bottom);
    const alpha=(x,y)=>x<0||y<0||x>=w||y>=h?0:rgba[(x+y*w)*4+3]/255;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const i=4*(x+y*w),a=rgba[i+3]/255;
        if(a){
            const hi=1-alpha(x-depth,y-depth),lo=1-alpha(x+depth,y+depth);
            const shade=style.mode==='bevel'?hi-lo:style.mode==='inner'?-hi:0;
            if(shade)for(let k=0;k<3;k++)out[i+k]+=(shade>0?255-out[i+k]:out[i+k])*shade*strength;
        }else if(style.mode==='glow'||style.mode==='stroke'){
            let edge=0;
            for(let r=1;r<=depth;r++){
                const m=Math.max(alpha(x-r,y),alpha(x+r,y),alpha(x,y-r),alpha(x,y+r),alpha(x-r,y-r),alpha(x+r,y-r),alpha(x-r,y+r),alpha(x+r,y+r));
                edge=Math.max(edge,m*(style.mode==='glow'?1-r/(depth+1):1));
                if(edge>=1)break;
            }
            if(!edge)continue;
            const t=y/Math.max(1,h-1),over=edge*strength,under=out[i+3]/255*(1-over);
            for(let k=0;k<3;k++)out[i+k]=((start[k]*(1-t)+end[k]*t)*over+out[i+k]*under)/(over+under);
            out[i+3]=(over+under)*255;
        }
    }
    ctx.putImageData(result,0,0);
}
