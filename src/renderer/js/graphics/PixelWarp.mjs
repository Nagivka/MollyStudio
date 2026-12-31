// Inverse-map destination pixel centres to the original RGBA grid.
// Perspective uses a homogeneous divisor. Bending and shear precede rotation.
export function warpPixels(src,dst,box,{angle=0,perspective=0,bend=0,shear=0}={}){
    const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    const hw=box.w/2,hh=box.h/2,cx=box.x+hw,cy=box.y+hh;
    const p=perspective/100,b=bend/100,k=shear/100;
    const radius=Math.ceil(Math.hypot(hw*(1+Math.abs(k)+Math.abs(b)),hh)/(1-Math.abs(p)));
    const left=Math.max(0,Math.floor(cx-radius)),right=Math.min(dst.width,Math.ceil(cx+radius));
    const bottom=Math.min(dst.height,Math.ceil(cy+radius));
    for(let y=Math.max(0,Math.floor(cy-radius));y<bottom;y++){
        const dy=y+.5-cy;
        for(let x=left;x<right;x++){
            const dx=x+.5-cx,Y=(dy*c-dx*s)/hh,q=1-p*Y;
            if(q<=0)continue;
            const v=Y/q;
            if(v< -1||v>=1)continue;
            const u=(dx*c+dy*s)/(hw*q)-k*v-b*(1-v*v);
            if(u< -1||u>=1)continue;
            const i=(Math.floor((v+1)*src.height/2)*src.width+Math.floor((u+1)*src.width/2))*4;
            const j=(y*dst.width+x)*4;
            dst.data[j]=src.data[i];dst.data[j+1]=src.data[i+1];dst.data[j+2]=src.data[i+2];dst.data[j+3]=src.data[i+3];
        }
    }
    return dst;
}
