export function cleanInk(data={}){
    data??={};
    return {smooth:Math.min(90,Math.max(0,Math.round(data.smooth)||0)),pressure:!!data.pressure,
        spokes:[2,3,4,6,8,12].includes(data.spokes)?data.spokes:1,
        tip:data.tip==='round'||typeof data.tip==='string'&&/^[01]{64}$/.test(data.tip)?data.tip:''};
}
