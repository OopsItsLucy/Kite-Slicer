'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const setup=fs.readFileSync(require.resolve('../setup/setup.js'),'utf8')
const fixture=async(lang='de')=>{
  const ui={},progress=[],commands=[]
  const installer={
    onProgress:f=>progress.push(f),onUpdate(){},
    run(command){
      commands.push(command)
      if(command==='info')return {lang,items:[
        {key:'cp',size:256e6,file:'Creality.zip'},
        {key:'orca',size:182e6,file:'OrcaSlicer.dmg'}
      ]}
      if(command==='cancel')return
      return new Promise((resolve,reject)=>Object.assign(installer,{resolve,reject}))
    }
  }
  await vm.runInNewContext(setup,{document:{documentElement:{},getElementById:id=>ui[id]??={
    parentElement:{},setAttribute(name,val){this[name]=val},removeAttribute(name){delete this[name]}}},installer})
  function check(){
    const visible=Object.values(ui).map(el=>el.textContent).join(' ')
    assert.doesNotMatch(visible,/creality|orca|\.zip|\.dmg/i)
  }
  function report(phase,completed,key='cp'){
    progress[0]({phase,completed:completed*1e6,total:438e6,key})
    check()
  }
  check()
  return {ui,report,commands,installer,check}
}
test('Kite setup shows one download total and one installation across all files',async()=>{
  for(const lang of ['de','en']){
    const {ui,report,installer,check}=await fixture(lang)
    const running=ui.start.onclick()
    const title=lang==='de'?'Kite Slicer wird heruntergeladen':'Downloading Kite Slicer'
    assert.equal(ui.title.textContent,title)
    assert.ok(ui.details.parentElement.hidden)
    for(const [phase,n,part] of [['download',0],['download',111],['unpack',256],['download',256,'orca'],['download',412,'orca']]){
      report(phase,n,part)
      assert.equal(ui.title.textContent,title)
      assert.equal(ui.bar.value,n/438)
      assert.equal(ui.bytes.textContent,n+' MB / 438 MB')
    }
    for(const phase of ['download','unpack','prepare']){
      report(phase,438,'orca')
      assert.equal(ui.title.textContent,lang==='de'?'Kite Slicer wird installiert':'Installing Kite Slicer')
      assert.equal(ui.bar.value,undefined)
      assert.equal(ui.bytes.textContent,'')
    }
    installer.resolve()
    await running
    check()
  }
})
test('Kite setup offers a private offline folder and a clear retry after an interrupted download',async()=>{
  const {ui,commands,report,installer,check}=await fixture()
  const failed=ui.start.onclick()
  report('download',27)
  installer.resolve({error:'NETWORK',items:[{size:438e6}]})
  await failed
  assert.match(ui.error.textContent,/Internetverbindung/)
  assert.equal(ui.start.textContent,'Erneut versuchen')
  assert.equal(ui.details.parentElement.hidden,false)
  const offline=ui.offline.onclick()
  report('download',1)
  assert.equal(ui.title.textContent,'Kite Slicer wird installiert')
  ui.lang.onclick()
  check()
  assert.equal(ui.title.textContent,'Installing Kite Slicer')
  ui.later.onclick()
  installer.resolve({error:'CANCEL',items:[{size:438e6}]})
  await offline
  assert.equal(ui.start.hidden,false)
  assert.ok(ui.error.hidden)
  assert.deepEqual(commands,['info','online','offline','cancel'])
  const attempt=ui.start.onclick()
  installer.reject(Error('Rejected Orca.zip'))
  await attempt
  check()
  assert.equal(ui.start.hidden,false)
  assert.equal(ui.error.hidden,false)
})
