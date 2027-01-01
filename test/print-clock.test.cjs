'use strict'
const {test}=require('node:test')
const A=require('node:assert/strict')
const {PrintClock,layerClock}=require('../core/print-clock.mjs')
const {summarize}=require('../core/motion.mjs')
const make=(count=100,seconds=1400)=>Array.from({length:count},(_,i)=>';TIME_ELAPSED:'+(120+(seconds-120)*(i+1)/count).toFixed(3)).join('\n')
const printer={id:'mock',profile:'reference',hardware:''}
const plan={id:'one',device:'mock',profile:'reference',filename:'part.gcode',seconds:1400,layers:100,timing:layerClock(make(),100,1280)}
const status={file:'part.gcode',jobId:'a',state:'printing',active:true,online:true,elapsed:1260,layers:100,layer:90,percent:90,left:7}
function create(entry=plan){
 const c=new PrintClock()
 c.configure({plans:[entry]})
 return c
}
test('A complete series of actual layer time markers takes precedence over a model-only header',()=>{
 const code='; total layer number: 100\n; estimated printing time (normal mode) = 21m 20s\n'+make()+'\n;TIME_ELAPSED:1400.001\n'
 const stats=summarize(code)
 A.equal(stats.seconds,1400)
 A.equal(stats.timing.header,1280)
 A.equal(stats.timing.ticks.at(-1),1400)
 A.ok(stats.timing.ticks.length<=96)
 A.equal(summarize(code.replaceAll('\n','\r\n')).seconds,1400)
})
test('Partial, regressing and implausible series leave the original summary alone',()=>{
 for(const bad of [make(90),make()+'\n;TIME_ELAPSED:1403',make(100,99999),make().replace('145.600','3'),';TIME_ELAPSED:1']){
  A.equal(layerClock(bad,100,1280),null)
 }
 A.equal(layerClock('',Infinity),null)
})
test('A premature single-digit countdown at 90 percent becomes a bounded estimate, even without history',()=>{
 const guess=create().update(printer,status)
 A.ok(guess.conflict&&guess.range&&guess.curve)
 A.equal(guess.raw,7)
 A.ok(guess.low>=80&&guess.low<140&&guess.high>140&&guess.high<220)
 A.ok(new PrintClock().update(printer,status).seconds>90)
 A.equal(new PrintClock().update(printer,{...status,elapsed:0}).phase,'updating')
})
test('Progress and layer counters must agree before the layer curve is trusted',()=>{
 const s={...status,percent:35,layer:72,elapsed:420,left:800}
 const guess=create().update(printer,s)
 A.equal(guess.curve,false)
 A.ok(guess.seconds>550)
 const wrong=create().update(printer,{...s,layers:77})
 A.equal(wrong.plan,false)
 A.equal(create().update({...printer,hardware:'custom'},s).plan,false)
 A.equal(create().update(printer,{...s,file:'different.gcode'}).plan,false)
})
test('Stalls, pauses, connection loss, controller acknowledgement and new jobs do not share countdowns',()=>{
 const c=create()
 c.update(printer,status,0)
 const pause=c.update(printer,{...status,state:'paused'},1000)
 A.deepEqual(pause,{phase:'paused'})
 A.equal(c.update(printer,{...status,percent:100},2000).phase,'finishing')
 A.equal(c.current(printer.id,{...status,jobId:'b'}),null)
 A.equal(c.update(printer,{...status,online:false},4000),null)
 A.equal(c.current(printer.id,status),null)
 A.equal(c.update(printer,{...status,state:'finished',active:false}),null)
 const idle={...status,jobId:'next',elapsed:1200}
 for(let i=0;i<200;i++)c.update(printer,idle,i*1000)
 A.equal(c.current(printer.id,idle).phase,'updating')
})
test('Recent speed, valid previous jobs and printer estimates are independent inputs',()=>{
 const c=create()
 const jobs=Array.from({length:4},(_,i)=>({device:printer.id,plan:'p'+i,seconds:1450,start:i,state:'finished',wasPaused:i===0}))
 c.configure({jobs,plans:[plan,...jobs.map((j,i)=>({...plan,id:j.plan,filename:i+'.gcode'}))]})
 let result
 for(let i=0;i<11;i++){
  result=c.update(printer,{...status,percent:60+i,elapsed:840+i*14,layer:60+i,left:560-i*14},i*14000)
 }
 A.ok(result.learned&&result.pace)
 A.ok(result.seconds>=350&&result.seconds<=520)
 A.equal(result.conflict,false)
 A.equal(c.update(printer,{...status,jobId:'restart',percent:5},155000).pace,false)
})
