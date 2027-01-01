import test from 'node:test';
import assert from 'node:assert/strict';
import TitleRenderer from '../../src/renderer/js/graphics/TitleRenderer.js';

test('camera panning uses the visible PNG frame rather than its surrounding letterbox',()=>{
 for(const perspective of [false,true])for(const frame of [{x:0,y:200,width:800,height:200},{x:300,y:0,width:200,height:600}]){
  const plan={width:800,height:600,frame,ratio:frame.width/frame.height,halfHeight:2,perspective,distance:10,tangent:.2};
  const renderer={lastPlan:plan,unturn:value=>value},dx=40/800,dy=30/600;
  const delta=TitleRenderer.prototype.screenDelta.call(renderer,dx,dy);
  assert.ok(Math.abs(delta[0]-40/frame.width*4*plan.ratio)<1e-8);
  assert.ok(Math.abs(delta[1]+30/frame.height*4)<1e-8);
 }
});

test('an axis query outside the PNG frame has no intersection',()=>{
 assert.equal(TitleRenderer.prototype.axisParameter.call({screenRay:()=>null},0,0,[0,0,0],0),null);
});
