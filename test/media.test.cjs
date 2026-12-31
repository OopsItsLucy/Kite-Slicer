'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path')
const {createHash}=require('node:crypto')
const {PlateStore}=require('../core/plates.cjs')
const {MediaCopy,location,simpleName,validProof}=require('../core/media.cjs')
const {reviewQueued,equipment}=require('../core/output-review.cjs')
const hash=value=>createHash('sha256').update(value).digest('hex')

async function testMedia(t,{fallback=false}={}){
 const home=await fs.mkdtemp(path.join(os.tmpdir(),'slicer-media-'))
 const folder=path.join(home,'USB')
 await fs.mkdir(folder)
 const store=new PlateStore(home)
 t.after(async()=>{store.close();await fs.rm(home,{recursive:true,force:true})})
 const state={progress:[],ok:true,select:folder,proof:null}
 const media=new MediaCopy({store,
  choose:async kind=>kind==='folder'?state.select:state.proof,
  confirm:async rows=>{state.rows=rows;return state.ok},
  progress:p=>{state.progress.push(p);state.notice?.(p)},
  options:fallback?{link:()=>{throw Object.assign(Error('no hardlinks'),{code:'ENOTSUP'})}}:{}
 })
 const request=a=>media.request(a)
 const target=await request({op:'folder'})
 const key=target.key
 const stage=async(index,code,name='Zahnrad · Maß',packet,id='Anycubic/Kobra 2 Pro')=>{
  const {token}=await store.stage({id,machine:'Test',code,packet,tools:[{}]})
  return {token,index,name}
 }
 const plan=(items,prefix='',format='code')=>request({op:'plan',key,items,prefix,format})
 const copy=batch=>request({op:'copy',id:batch.id,key,task:'test'})
 const proof=file=>request({op:'proof',task:'test',proof:file})
 return {home,folder,store,state,request,key,stage,plan,copy,proof}
}
test('media · labels and folder depth follow Windows and macOS mounts',()=>{
 assert.deepEqual(location('F:\\','win32'),{name:'F:\\',depth:0})
 assert.deepEqual(location('F:\\Teile\\Serie','win32'),{name:'F:\\ › Teile › Serie',depth:2})
 assert.deepEqual(location('/Volumes/Filament/Parts/Batch/C','darwin'),{name:'Filament › … › Batch › C',depth:3})
 assert.equal(location('/Volumes/My drive','darwin').depth,0)
 assert.equal(simpleName('Größe ÄÖÜ & / 高 & fíníšh.3mf'),'GroesseAeOeUefinish')
 assert.equal(simpleName('Gear.gcode.3mf'),'Gear')
 for(const filename of ['../foo.gcode','a.txt','USB\\a.gcode','x\n.gcode'])assert.throws(()=>validProof({filename,bytes:5,sha256:hash('hello')}))
})
for(const fallback of [false,true])test('media · checked multi-plate export, second read and non-overwrite '+(fallback?'without links':'native links'),async t=>{
 const {folder,state,plan,stage,copy,proof}=await testMedia(t,{fallback})
 const code='G1 X1 Y2 ; Prüfung\n'.repeat(88000)
 const e=await stage(153,code,'Test / .. 𝜋 '+'.'.repeat(80))
 const j=await stage(4,'G1 X3','CON.gcode')
 const items=[e,j]
 const occupied=(await plan(items)).rows[0].filename
 await fs.writeFile(path.join(folder,occupied),'private')
 const batch=await plan(items)
 assert.equal(batch.rows[0].adjusted,true)
 assert.match(batch.rows[0].filename,/^01Test[A-F0-9]{4}V1\.gcode$/)
 assert.equal(batch.required,Buffer.byteLength(code)*2)
 assert.equal(batch.rows[0].index,153)
 assert.equal(batch.rows[1].index,4)
 assert.equal(batch.bytes,Buffer.byteLength(code)+5)
 const result=await copy(batch)
 assert.equal(result.files.length,2,result.error)
 assert.equal(result.files[0].sha256,hash(code))
 assert.equal(result.files[1].sha256,hash('G1 X3'))
 assert.deepEqual(state.rows.map(r=>r.slots),[1,1])
 for(const slot of result.files){
  assert.equal(slot.format,'code')
  assert.match(slot.filename,/^\d\d[a-zA-Z0-9]+\.gcode$/)
  assert.ok(!JSON.stringify(slot).includes(folder))
  state.proof=path.join(folder,slot.filename)
  assert.equal(await proof(slot),true)
  const data=await fs.readFile(state.proof);data[0]^=1
  await fs.writeFile(state.proof,data)
  assert.equal(await proof(slot),false)
 }
 assert.equal(await fs.readFile(path.join(folder,occupied),'utf8'),'private')
 assert.equal((await fs.readdir(folder)).length,3)
 assert.ok(state.progress.some(x=>x.step==='read'))
 if(fallback)assert.ok(state.progress.some(x=>x.step==='publish'))
 await assert.rejects(copy(batch),/Dateiliste/)
})
test('media · any extension is set by the host, only supported exports become packets',async t=>{
 const {plan,stage,copy,folder}=await testMedia(t)
 const data=Buffer.from('PK-plate')
 const item=await stage(2,';', 'A Version 1',data)
 await assert.rejects(plan([item],'','packet'),/G-Code/)
 await assert.rejects(plan([item],'','slicer'),/Ausgabeformat/)
 await assert.rejects(plan([item],'../📃'),/Ziffer/)
 await assert.rejects(plan([item,item]),/Plattennummer/)
 const other=await stage(8,';bin','T1',data,'BBL/Test')
 const batch=await plan([other],'Werkzeug #1?/ \\  ü','packet')
 const {files}=await copy(batch)
 assert.equal(files[0].format,'packet')
 assert.match(files[0].filename,/^01Werkzeug1ue[A-F0-9]{4}\.gcode\.3mf$/)
 assert.deepEqual(await fs.readFile(path.join(folder,files[0].filename)),data)
})
test('media · a cancelled picker or output confirmation never publishes a file',async t=>{
 const {state,request,plan,copy,proof,stage,folder}=await testMedia(t)
 state.ok=false
 state.select=null
 assert.equal(await request({op:'folder'}),null)
 const item=await stage(1,';')
 assert.equal(await copy(await plan([item])),null)
 assert.equal(await proof({filename:'test.gcode',bytes:1,sha256:hash(';')}),null)
 assert.deepEqual(await fs.readdir(folder),[])
})
test('media · the displayed names and destination are fixed for every copy attempt',async t=>{
 const {home,folder,plan,stage,copy,store}=await testMedia(t)
 const item=await stage(1,';')
 const stale=await plan([item])
 const second=await plan([item],'copy')
 await assert.rejects(copy(stale),/Dateiliste/)
 const conflict=path.join(folder,second.rows[0].filename)
 await fs.writeFile(conflict,'other')
 await assert.rejects(copy(second),/Dateiname/)
 assert.equal(await fs.readFile(conflict,'utf8'),'other')
 const batch=await plan([item])
 await fs.rename(folder,path.join(home,'Original'))
 await fs.mkdir(folder)
 await assert.rejects(copy(batch),/Ziel/)
 assert.deepEqual(await fs.readdir(folder),[])
 store.release([item.token])
})
test('media · damaged local source fails before publication',async t=>{
 const {stage,store,plan,copy,folder}=await testMedia(t)
 const item=await stage(1,';abcdef')
 const batch=await plan([item])
 await fs.writeFile(store.get(item.token).code.file,';abcdeg')
 const result=await copy(batch)
 assert.equal(result.files.length,0)
 assert.match(result.error,/verändert/)
 assert.deepEqual(await fs.readdir(folder),[])
})
for(const step of ['write','publish','read'])test('media · stop during '+step+' retains only the fully verified first plate',async t=>{
 const {request,stage,state,plan,copy,folder}=await testMedia(t,{fallback:true})
 const batch=await plan([await stage(1,';1'),await stage(2,';2'.repeat(670000))])
 let sent=false
 state.notice=p=>{
  if(!sent&&p.index===2&&p.step===step){
   sent=true
   void request({op:'stop',task:'test'})
  }
 }
 const result=await copy(batch)
 assert.equal(sent,true)
 assert.equal(result.files.length,1)
 assert.equal(result.cancelled,true)
 assert.deepEqual(await fs.readdir(folder),[result.files[0].filename])
 assert.equal(await fs.readFile(path.join(folder,result.files[0].filename),'utf8'),';1')
})
test('queue · revisiting a Kobra 2 Pro file recognizes both start sequences',()=>{
 const e={source:'orca',id:'k',machine:'Anycubic Kobra 2 Pro 0.4 nozzle',model:'Anycubic Kobra 2 Pro',cap:1}
 const row='; printer_settings_id = '+e.machine+'\nG1 Y222 F1800 ;start\n'
 assert.deepEqual(reviewQueued(row,e),{slots:1})
 assert.match(reviewQueued(row.replace('222','226'),e).issue,/Reinigungsfahrt/)
 assert.match(reviewQueued(row.replace('0.4','0.6'),e).issue,/Profilkennung/)
 assert.match(reviewQueued(row,null).issue,/nicht mehr verfügbar/)
})
test('queue · missing flow columns and ambiguous nozzle routing are marked for inspection',()=>{
 const e={source:'orca',id:'a',machine:'Printer',cap:4,nozzles:[.4]}
 const root='; printer_settings_id = Printer\n; filament_colour = #ffccff;#bbccbb\n; filament_flow_ratio = 1,0.93\n'
 const ok=root+'; filament_self_index = 1,2\n'
 assert.equal(reviewQueued(ok,e).slots,2)
 assert.match(reviewQueued(root,e).issue,/Fluss/)
 assert.match(reviewQueued(ok.replace('1,2','1,1'),e).issue,/Fluss/)
 assert.match(reviewQueued(ok,{...e,cap:1}).issue,/mehr Plätze/)
 assert.match(reviewQueued(ok,{...e,nozzles:[.4,.4]}).issue,/Druckköpfe/)
 assert.equal(reviewQueued(ok+'; filament_map_mode = Manual\n',{...e,nozzles:[.4,.4]}).slots,2)
 assert.equal(reviewQueued(root,{...e,source:'cp',v:'Creality'}).slots,2)
})
test('output · multiple plates using an optional feeder have one confirmation for the largest configuration',()=>{
 const e={id:'a',model:'Qidi Q2',cap:16,system:'QIDI BOX',feeder:{kind:'qidi',slots:16,unit:4}}
 const catalog=[e,{id:'b'}]
 assert.equal(equipment([{id:'b'},{id:'a',slots:1}],catalog),'')
 assert.equal(equipment([{id:'a',slots:2},{id:'a',slots:9},{id:'a',slots:6}],catalog).match(/3 QIDI-Boxen/g)?.length,1)
 assert.throws(()=>equipment([{id:'a',slots:17}],catalog),/Anzahl/)
 assert.throws(()=>equipment([{id:'invalid',slots:1}],catalog),/Druckerprofil/)
})
