const test=require('node:test'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events');
const {Windows}=require('../../src/main/windows.cjs');
function create(t,showOnReady=true){
 t.mock.timers.enable({apis:['setTimeout']});
 class BrowserWindow extends EventEmitter{
  constructor(){super();this.id=1;this.shown=0;this.webContents=Object.assign(new EventEmitter(),{setWindowOpenHandler(){}});}
  setMenu(){} isDestroyed(){return !!this.destroyed;} show(){this.shown++;} loadURL(){return Promise.resolve();}
 }
 return new Windows({BrowserWindow},{showOnReady}).create('main');
}
test('a loaded window appears even when the compositor never reports its first frame',t=>{
 const window=create(t);window.webContents.emit('did-finish-load');assert.equal(window.shown,0);
 t.mock.timers.tick(2000);assert.equal(window.shown,1);
 window.emit('ready-to-show');assert.equal(window.shown,1,'A late frame must not raise the window again');
});
test('a normal first frame shows the window once, and closed or hidden windows stay hidden',t=>{
 const window=create(t);window.emit('ready-to-show');window.webContents.emit('did-finish-load');t.mock.timers.tick(2000);assert.equal(window.shown,1);
});
test('a window closed while loading or created for checks is never shown',t=>{
 const closed=create(t);closed.webContents.emit('did-finish-load');closed.destroyed=true;t.mock.timers.tick(2000);assert.equal(closed.shown,0);
});
test('hidden check windows ignore the fallback',t=>{
 const hidden=create(t,false);hidden.webContents.emit('did-finish-load');t.mock.timers.tick(2000);assert.equal(hidden.shown,0);
});
