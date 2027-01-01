'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {normalizeLayout,normalizeLayouts,encodeLayout,decodeLayout,nightActive,activeScheme,accentFor,contrast,templates,maxLayouts}=require('../core/workspace-style.mjs')
const {normalizeTools}=require('../core/toolkit.mjs')
const clean=x=>normalizeTools(x,['bores','ears','tool/paint','diagnosis'],new Set(['Ctrl+Shift+R']))
const date=(h,m=0)=>new Date(2026,1,7,h,m,0)
const bytes=s=>new TextEncoder().encode(s)
test('System mode and local night hours work across midnight including boundaries',()=>{
 const c=normalizeLayout({theme:'light',systemTheme:true,nightSchedule:true,nightStart:'20:05',nightEnd:'06:00'},clean)
 assert.equal(activeScheme(c,true,date(20,4)),'dark')
 assert.equal(activeScheme(c,false,date(20,4)),'light')
 for(const d of [date(20,5),date(23,59),date(0),date(5,59)])assert.equal(activeScheme(c,false,d),'night')
 assert.equal(activeScheme(c,false,date(6)),'light')
 c.nightStart='03:00'
 assert.equal(nightActive(c,date(2,59)),false)
 assert.equal(nightActive(c,date(3)),true)
 assert.equal(nightActive(c,date(5,59)),true)
 assert.equal(nightActive(c,date(6)),false)
 c.nightEnd=c.nightStart
 assert.equal(nightActive(c,date(3)),false)
 assert.equal(normalizeLayout(c,clean).nightSchedule,false)
})
test('Custom accents remain legible on controls and on the primary button',()=>{
 for(const [scheme,surface] of Object.entries({dark:'#252c36',light:'#edf1f5',night:'#201f23'})){
  for(const sample of ['#000000','#ffffff','#999999','#ff0000','#00ff00','#0000ff','#fe9d11','#121212','#a14ccc','#556677','#78ccea','url(a)',null]){
   const {accent,on}=accentFor(sample,scheme)
   assert.ok(contrast(accent,surface)>=4.5,[scheme,sample,accent])
   assert.ok(contrast(accent,on)>=4.5,[scheme,sample,on])
  }
 }
})
test('Workspace sharing carries display settings but excludes operational or private data',()=>{
 const dirty={theme:'night',mode:'expert',accent:'#AB78aD',device:'deviceABC',profile:'abc',autosave:false,logJobs:false,lastSetup:{path:'personal'},hiddenTools:['select','cut','cut','nope'],toolbox:{pins:['bores','someInjectedAction','ears'],recent:['bores'],bindings:{bores:'Ctrl+2',ears:'Ctrl+Shift+R','someInjectedAction':'Ctrl+5'}},layouts:[{name:'not shared'}],inventory:{spools:[]}}
 const file=encodeLayout(' Werkbank \u2066 ',dirty,clean)
 assert.doesNotMatch(file,/deviceABC|autosave|logJobs|lastSetup|personal|not shared|inventory|recent|someInjectedAction/)
 const {name,style}=decodeLayout(bytes(file),clean)
 assert.equal(name,'Werkbank')
 assert.equal(style.theme,'night')
 assert.equal(style.accent,'#ab78ad')
 assert.equal(style.mode,'expert')
 assert.deepEqual(style.toolbox.bindings,{bores:'Ctrl+2'})
 assert.deepEqual(style.toolbox.pins,['bores','ears'])
 assert.deepEqual(style.hiddenTools,['cut'])
 assert.equal(encodeLayout(name,style,clean),file)
})
test('Broken files, oversized content and unknown versions are rejected',()=>{
 for(const x of [new Uint8Array(0),new Uint8Array(131073),Uint8Array.of(0xff),bytes('bad'),bytes('null'),bytes('{"format":"Kite Workspace","version":2}'),bytes('{"format":"Kite Workspace","version":1,"name":"X","style":{}}')])assert.throws(()=>decodeLayout(x,clean))
 const x=JSON.parse('{"theme":"<div>","density":"bad","railSide":"url(x)","accent":"<svg>","railWidth":4000,"nightStart":"32:40","__proto__":{"unsafe":true}}')
 const c=normalizeLayout(x,clean)
 assert.equal(c.density,'normal')
 assert.equal(c.railSide,'left')
 assert.equal(c.railWidth,0)
 assert.equal(c.nightStart,'21:00')
 assert.equal(c.theme,'dark')
 assert.equal(c.accent,null)
 assert.equal(c.unsafe,undefined)
})
test('Templates round-trip, normalized names are unique, and the list is bounded',()=>{
 const list=templates.map(t=>({name:t.name,style:normalizeLayout(t.style,clean)}))
 assert.deepEqual(normalizeLayouts(list,clean),list)
 const many=Array.from({length:50},(_,i)=>({name:'Layout '+i,style:{}}))
 assert.equal(normalizeLayouts(many,clean).length,maxLayouts)
 assert.equal(normalizeLayouts([{name:'Müller',style:{}},{name:'Mu\u0308ller',style:{}},{name:'MÜLLER',style:{}},{name:'',style:{}},null],clean).length,1)
})
