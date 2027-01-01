'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {backend}=require('../core/solid.mjs')
const {wheelPair,wheel,wheelOutline,rackOutline,flankAngle}=require('../core/cad-gears.mjs')
const standard={module:1.5,teeth:20,mate:40,backlash:.18,pressure:20}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' ≠ '+b)
test('reference, addendum, dedendum and pitch line backlash for unshifted gears',()=>{
 const {first:a,second:b,center,ratio,contact}=wheelPair(standard)
 near(center,45);near(ratio,2);near(a.r,15);near(a.a,16.5);near(a.f,13.125)
 near(a.b,15*Math.cos(20*Math.PI/180))
 near(2*a.r*flankAngle(a,a.r),a.thickness)
 near(a.pitch-a.thickness-b.thickness,.18)
 assert.ok(contact>1.5&&contact<1.8)
 assert.equal(a.undercut,false)
 assert.equal(wheel(standard,12).undercut,true)
 assert.throws(()=>wheel(standard,19.5))
 assert.throws(()=>wheel({...standard,backlash:-1},30))
 assert.throws(()=>wheel({...standard,module:0},30))
})
test('spur pairs mesh through one complete pitch, including odd tooth counts',async()=>{
 const m=await backend()
 for(const [teeth,mate] of [[20,40],[19,31],[18,18],[50,23],[80,120]]){
  const pair=wheelPair({...standard,teeth,mate})
  const {first,second,center,phase}=pair
  function overlap(t,phaseError=0){
   const a=new m.CrossSection(wheelOutline(first,t*first.step))
   const b=new m.CrossSection(wheelOutline(second,phase+(phaseError-t)*second.step).map(([x,y])=>[x+center,y]))
   const cut=a.intersect(b)
   try{return cut.area()}finally{a.delete();b.delete();cut.delete()}
  }
  for(let i=0;i<=24;i++)near(overlap(i/24),0)
  assert.ok(overlap(0,.5)>.1,'incorrect phasing must collide')
 }
})
test('rack has the requested pitch and matching pinion in both directions',async()=>{
 const m=await backend(),g=wheel(standard,20)
 const p=rackOutline({...standard,base:4})
 near(p[1][0]-p[0][0],g.pitch*20)
 const rack=new m.CrossSection(p)
 try{
  for(let k=-12;k<=12;k++){
   const pin=new m.CrossSection(wheelOutline(g,-Math.PI/2-k*g.step/12).map(([x,y])=>[x+g.pitch*k/12,y+g.r]))
   const cut=rack.intersect(pin)
   try{near(cut.area(),0)}finally{cut.delete();pin.delete()}
  }
 }finally{rack.delete()}
})
