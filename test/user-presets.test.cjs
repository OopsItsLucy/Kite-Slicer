'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {migrate}=require('../tools/migrate-presets.cjs')
const {savedPresets,localChoices}=require('../core/user-presets.cjs')
test('Private machine presets persist outside an update, without moving printer access or executable settings', t=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'kite-preset-test-'))
 t.after(()=>fs.rmSync(temp,{recursive:true,force:true}))
 const home=path.join(temp,'data'),old=path.join(temp,'legacy')
 fs.mkdirSync(home)
 const machines=path.join(old,'user','machine')
 fs.mkdirSync(machines,{recursive:true})
 const matrix=Array.from({length:16},(_,i)=>i*100).join('|')
 const colors='#212121,#41A595,#FFCC22,#BB8800'
 fs.writeFileSync(path.join(old,'device.json'),JSON.stringify({
  ip:'test-device',saved:[{machine:'K1 custom',process:'Standard',access:'example',filament_colors:colors,flush_volumes_matrix:matrix}]
 }))
 fs.writeFileSync(path.join(machines,'unit.json'),JSON.stringify({name:'K1 custom',inherits:'Creality K1 0.4 nozzle',printer_notes:'Millimetres',
   machine_start_gcode:'ignored',post_process:'ignored',secret:'ignored'}))
 assert.equal(savedPresets(home),null)
 assert.deepEqual(migrate(old,home),{presets:1,choices:1})
 const p=savedPresets(home)
 assert.deepEqual(p.saved,[{machine:'K1 custom',process:'Standard',filament_colors:colors,flush_volumes_matrix:matrix}])
 assert.equal(fs.existsSync(path.join(p.dir,'device.json')),false)
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(p.dir,'user','machine','1.json'),'utf8')),
   {name:'K1 custom',inherits:'Creality K1 0.4 nozzle',printer_notes:'Millimetres'})
 assert.throws(()=>migrate(old,home),/Existing/)
 assert.equal(fs.existsSync(path.join(machines,'unit.json')),true)
 assert.deepEqual(savedPresets(home),p)
})
test('Legacy profile files exclude credentials and drop invalid colour and flush arrays',()=>{
 assert.deepEqual(localChoices([{name:'missing'},{machine:'A',ip:'example',filament_colors:'unknown',flush_volumes_matrix:'0|-1|NaN'}]),[{machine:'A'}])
 assert.deepEqual(localChoices({}),[])
})
