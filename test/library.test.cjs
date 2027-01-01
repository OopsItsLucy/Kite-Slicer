'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const zlib = require('node:zlib')
const fs = require('node:fs')
const path = require('node:path')
const { zipSync, unzipSync, strFromU8: string, strToU8: encode } = require('../lib/fflate.js')
const { packProject, unpackProject } = require('../core/archive.mjs')
const { fold, tags, metadata, matchesEntry, sourceInfo, dimensions, worldMesh } = require('../core/library-model.mjs')
const { archive, readCollection, snapshot, digest } = require('../core/library-archive.cjs')
const { LibraryStore } = require('../core/library-store.cjs')
const { Library } = require('../core/library.cjs')
const { renderCover } = require('../core/library-preview.cjs')
const { source, model, document, request, folder } = require('./library-fixtures.cjs')

const storeAt = t => new LibraryStore(folder(t))
const save = (db,doc,values) => db.request(request(doc,values)).item
const clean = doc => snapshot(packProject(doc), source)
const view = (db,item) => db.request({op:'entry',id:item.id})
const json = (files,k) => JSON.parse(string(files[k]))
const data = archive => string(unzipSync(archive)['project.json'])
const modify = (bytes,fn) => {
 const files=unzipSync(bytes),doc=json(files,'library.json')
 fn(doc,files)
 files['library.json']=encode(JSON.stringify(doc))
 return zipSync(files)
}
const inspect = (db,file) => db.request({op:'inspect'},file)
test('Library names, tags and free-text search handle umlauts, case and hostile keys', () => {
 assert.deepEqual(tags('#M4, m4,\n Gehäuse;gehause; Schrauben'),['M4','Gehäuse','Schrauben'])
 assert.equal(fold(' Maße '),'masse')
 assert.equal(metadata({title:' A\u202eB ',notes:'R1\r\nR2'}).notes,'R1\nR2')
 assert.throws(()=>metadata({title:'  '}),/Namen/)
 assert.throws(()=>tags('x'.repeat(33)),/Schlagwort/)
 assert.throws(()=>tags(Array.from({length:17},(_,i)=>'t'+i)),/16/)
 assert.deepEqual(sourceInfo(null),{nozzle:null,materials:[],personal:false})
 assert.deepEqual(sourceInfo({nozzle:8,materials:['PLA','file:///tmp/test','token:abc','PETG+']}).materials,['PLA','','','PETG+'])
 const entry={...metadata({title:'Lüfter',tags:['Größe M4'],notes:'Klappe offen'}),kind:'project',latest:{label:'vierte Fassung',summary:clean(document()).summary}}
 assert.ok(matchesEntry(entry,'lufter  klappe petg lasche TEST vierte','Grosse M4'))
 assert.equal(matchesEntry(entry,'Lüfter','M3'),false)
 assert.equal(matchesEntry(entry,'Lüfter Achse'),false)
})

test('Accepted snapshots keep geometry, transform, paint and process references, with no machine, spool or script values', () => {
 const doc=document(),p=doc.plates[0]
 p.events.push({type:'temp',z:1,temp:340},{type:'gcode',text:'LOCAL_CMD'})
 p.models[0].volumeSettings={token:'LOCAL_SECRET',wall_filament:'2'}
 p.models[2].locked=true
 p.models[2].rotation=[17,31,16]
 p.models[2].scale=[-1.2,2,.75]
 const snap=clean(doc),roundtrip=unpackProject(snap.bytes)
 assert.doesNotMatch(data(snap.bytes),/LOCAL_|339\.27/)
 assert.doesNotMatch(JSON.stringify(snap.summary),/LOCAL_|339\.27/)
 assert.deepEqual(roundtrip.setup.machine,{})
 assert.deepEqual(roundtrip.setup.matrix,[0,130,117,0])
 assert.deepEqual(roundtrip.setup.tools[0].overrides,{temp:203})
 assert.equal(roundtrip.setup.settings.wall_loops,'3')
 assert.equal(roundtrip.plates[0].processProfile.settings.wall_loops,'5')
 assert.equal(roundtrip.plates[0].events.length,3)
 assert.equal(roundtrip.plates[0].note,'PLATE_NOTE')
 const [a,b,c]=roundtrip.plates[0].models
 assert.equal(a.group,b.group)
 assert.equal(c.group,null)
 assert.equal(c.locked,true)
 assert.equal(a.paint.color[3],2)
 assert.equal(a.paint.support[4],1)
 assert.equal(a.paint.seam[2],2)
 assert.equal(a.settings.wall_loops,'4')
 assert.deepEqual(c.rotation,[17,31,16])
 assert.deepEqual(c.scale,[-1.2,2,.75])
 assert.deepEqual(c.points,p.models[2].points)
 assert.deepEqual(a.heights,p.models[0].heights)
 assert.deepEqual(a.ranges,p.models[0].ranges)
 assert.equal(snap.summary.plates[0].independent,true)
 assert.equal(snap.summary.parts,2)
 assert.equal(snap.summary.models,3)
 assert.equal(snap.summary.triangles,36)
 assert.equal(snapshot(snap.bytes,source).hash,snap.hash)
})
test('Library copies, thumbnails, palette and shared archives follow local plate materials', t=>{
 const db=storeAt(t),doc=document(),local=structuredClone(doc.plates[0])
 local.materialProfile={tools:structuredClone(doc.setup.tools),matrix:[0,70,95,0]}
 Object.assign(local.materialProfile.tools[0],{material:'Test ASA',color:'#bc2435'})
 local.materialProfile.tools[0].overrides.temp=249
 doc.plates.push(local)
 doc.current=1
 const info={...source,plateMaterials:[['forged'],['ASA','PETG'],['unrelated']]}
 const item=save(db,doc,{kind:'project',source:info})
 const summary=item.versions[0].summary
 assert.equal(summary.tools[0].type,'PLA')
 assert.deepEqual(summary.source.plateMaterials,[[],['ASA','PETG']])
 assert.equal(item.latest.summary.tools[0].color,'#BC2435')
 assert.ok(matchesEntry(item,'asa #bc2435'))
 assert.notDeepEqual(renderCover(doc,0),renderCover(doc,1))
 const file=path.join(db.root,'Test.slicerlib')
 db.request({op:'export',ids:[item.id]},file)
 const bytes=fs.readFileSync(file)
 const [copy]=readCollection(bytes).blobs.values()
 assert.doesNotMatch(data(copy.bytes)+string(unzipSync(bytes)['library.json']),/LOCAL_|_NOTE|339\.27|forged|unrelated/)
 const restored=unpackProject(copy.bytes),plate=restored.plates[1]
 assert.equal(restored.plates[0].materialProfile,undefined)
 assert.deepEqual(plate.materialProfile.matrix,[0,70,95,0])
 assert.deepEqual(plate.materialProfile.tools[0].overrides,{temp:249})
 assert.equal(plate.materialProfile.tools[0].material,'Test ASA')
 const {sourcePalette}=require('../core/library-insert.mjs')
 const meta=require('./library-fixtures.cjs').profile()
 const pal=sourcePalette(plate,copy.summary.plates[1],meta,doc.setup.tools)
 assert.equal(pal.source[0].type,'ASA')
 assert.equal(pal.source[0].color,'#BC2435')
 assert.equal(snapshot(copy.bytes,copy.summary.source).hash,copy.hash)
 local.materialProfile.tools[0].material='LOCAL_MIX'
 const personal=snapshot(packProject(doc),{...info,personal:true})
 assert.doesNotMatch(data(personal.bytes),/LOCAL_/)
 assert.equal(personal.doc.plates[1].materialProfile.tools[0].material,'ASA')
 assert.equal(snapshot(personal.bytes,personal.summary.source).hash,personal.hash)
 doc.current=0
 const other=save(db,doc,{kind:'project',source:info})
 assert.ok(matchesEntry(other,'asa #bc2435'))
 assert.equal(other.latest.summary.tools[0].type,'PLA')
})
test('Personal profiles stay anonymous through repeated packing and preserve permitted process values', ()=>{
 const doc=document()
 Object.assign(doc.setup,{id:'LOCAL_MACHINE',process:'LOCAL_PROFILE'})
 doc.setup.tools[1].material='LOCAL_MATERIAL'
 doc.plates[0].processProfile.process='LOCAL_PLATE_PROCESS'
 const privateSource={...source,personal:true}
 const once=snapshot(packProject(doc),privateSource)
 const twice=snapshot(once.bytes,privateSource)
 assert.equal(once.hash,twice.hash)
 assert.doesNotMatch(data(twice.bytes),/LOCAL_/)
 assert.equal(twice.doc.setup.id,'Slicer/Individuelles Profil')
 assert.equal(twice.doc.setup.settings.wall_loops,'3')
 assert.equal(twice.doc.setup.tools[1].material,'PETG')
 assert.equal(twice.doc.plates[0].processProfile.settings.wall_loops,'5')
 doc.setup.id='http://127.0.0.1/LOCAL_ENDPOINT'
 assert.equal(clean(doc).doc.setup.id,'Slicer/Individuelles Profil')
})
test('Invalid geometry, no positive parts and missing color references are rejected before indexing', t=>{
 const db=storeAt(t)
 const invalid=[
  d=>d.plates[0].models.forEach(m=>{m.role='negative'}),
  d=>{d.plates[0].models[0].slot=5},
  d=>{d.plates[0].models[0].points[0]=NaN},
  d=>{d.plates[0].events[0].tool=6},
  d=>{d.plates[0].models[0].paint.color[1]=7},
  d=>{d.plates[0].models[0].settings.support_filament='9'},
  d=>{d.plates.push({...d.plates[0]})},
 ]
 for(const change of invalid){
  const doc=document();change(doc)
  assert.throws(()=>save(db,doc))
 }
 assert.throws(()=>save(db,document(),{kind:'__proto__'}))
 assert.throws(()=>save(db,document(),{kind:['plate']}))
 assert.equal(db.request({op:'usage'}).items,0)
})
test('World dimensions include nonuniform scale, rotation and a mirrored axis while omitting modifiers', ()=>{
 const part=model('Rechteck',12,6,12,24,7),hole=model('Negativ',300,50)
 hole.role='negative'
 part.rotation=[0,0,90];part.scale=[-2,3,.5]
 assert.deepEqual(dimensions([part,hole]),[72,24,3.5])
 assert.deepEqual(dimensions([hole]),null)
 const p=worldMesh(part)
 assert.ok(p instanceof Float32Array)
 assert.notEqual(p,part.points)
 assert.equal(p.length,part.points.length)
})
test('A thumbnail is a real transparent PNG with both model colors and four view directions', ()=>{
 const doc=clean(document()).doc
 const png=renderCover(doc,0)
 assert.equal(png.readUInt32BE(0),0x89504e47)
 assert.equal(png.readUInt32BE(16),360)
 assert.equal(png.readUInt32BE(20),240)
 assert.equal(png[25],6)
 assert.equal(png.toString('ascii',37,41),'IDAT')
 const rgba=zlib.inflateSync(png.subarray(41,41+png.readUInt32BE(33)))
 let orange=0,blue=0,empty=0
 for(let y=0;y<240;y++)for(let x=0;x<360;x++){
  const i=y*(360*4+1)+1+4*x
  if(!rgba[i+3])empty++
  else if(rgba[i]>rgba[i+2]+45)orange++
  else if(rgba[i+2]>rgba[i]+45)blue++
 }
 assert.ok(orange>300&&blue>600&&empty>8000)
 assert.equal(new Set([0,1,2,3].map(v=>digest(renderCover(doc,0,v)))).size,4)
 assert.equal(renderCover(doc,9),null)
 const original=digest(png)
 doc.plates[0].models[0].paint.color=Object.fromEntries(Array.from({length:12},(_,i)=>[i,2]))
 assert.notEqual(original,digest(renderCover(doc,0)))
})
test('Empty active plate uses the first nonempty plate as its cover and preserves every plate in an opened copy', t=>{
 const db=storeAt(t),doc=document()
 doc.plates.unshift({name:'Leer',events:[],models:[]})
 doc.plates.push({name:'Hinten',models:[model('Distanzstück')],events:[]})
 const item=save(db,doc,{kind:'project'}),id=item.id
 assert.equal(item.latest.summary.cover,1)
 assert.equal(item.latest.summary.plateCount,3)
 assert.equal(item.latest.summary.plates,undefined)
 assert.equal(item.versions[0].summary.plates[0].dims,null)
 assert.equal(db.request({op:'preview',id,plate:0}),null)
 const main=db.request({op:'preview',id}),other=db.request({op:'preview',id,plate:2,direction:1})
 assert.ok(main.length>400&&other.length>400)
 assert.notEqual(digest(main),digest(other))
 assert.equal(unpackProject(db.request({op:'read',id})).current,0)
 assert.throws(()=>db.request({op:'preview',id,plate:4}))
 assert.throws(()=>db.request({op:'preview',id,direction:12}))
})
test('Version history is immutable, identical snapshots deduplicate, an old revision is restored by appending', t=>{
 const db=storeAt(t),doc=document()
 const a=save(db,doc),id=a.id,first=a.latest.id
 const repeated=db.request(request(doc,{id,expected:1,label:'Neuer Name',title:'Halter 2'}))
 assert.equal(repeated.unchanged,true)
 assert.equal(repeated.item.latest.id,first)
 assert.equal(repeated.item.count,1)
 assert.equal(repeated.item.title,'Halter 2')
 assert.throws(()=>db.request({op:'edit',id,expected:1,changes:{title:'Veraltet'}}),/geändert/)
 doc.plates[0].models[0].scale[0]=2
 const b=save(db,doc,{id,expected:2,label:'Breiter'})
 assert.equal(b.latest.number,2)
 assert.equal(db.request({op:'usage'}).unique,2)
 assert.ok(db.request({op:'usage'}).bytes.older>0)
 const c=db.request({op:'restore',id,version:first,expected:3})
 assert.equal(c.latest.number,3)
 assert.equal(c.versions[1].label,'Breiter')
 assert.equal(c.count,3)
 assert.deepEqual(db.request({op:'read',id}),db.request({op:'read',id,version:first}))
 assert.ok(db.request({op:'usage'}).bytes.shared>0)
 assert.throws(()=>db.request({op:'prune',id,versions:[c.latest.id]}),/aktuelle Version/)
 const pruned=db.request({op:'prune',id,versions:[first,b.latest.id]})
 assert.equal(pruned.count,1);assert.equal(pruned.latest.number,3)
 assert.equal(db.request({op:'usage'}).unique,1)
 assert.equal(db.request({op:'usage'}).bytes.older,0)
 assert.equal(new LibraryStore(db.root).request({op:'entry',id}).latest.number,3)
})
test('Trash is reversible and only unreferenced objects are released after a confirmed purge', t=>{
 const db=storeAt(t),a=save(db),b=save(db)
 assert.equal(db.request({op:'usage'}).unique,1)
 assert.equal(fs.readdirSync(db.blobs).length,2)
 const stale=db.request({op:'list'}).generation
 db.request({op:'trash',id:a.id})
 assert.equal(db.request({op:'usage'}).bytes.trash,0)
 assert.throws(()=>db.request({op:'read',id:a.id}))
 assert.throws(()=>db.request({op:'purge',ids:[b.id]}))
 assert.throws(()=>db.request({op:'purge',ids:[a.id],generation:stale}),/geändert/)
 db.request({op:'recover',id:a.id})
 assert.equal(view(db,a).trashed,0)
 db.request({op:'trash',id:a.id})
 assert.equal(db.request({op:'purge',ids:[a.id]}).removed,1)
 assert.deepEqual(db.request({op:'verify'}).issues,[])
 assert.equal(fs.readdirSync(db.blobs).length,2)
 db.request({op:'trash',id:b.id})
 assert.ok(db.request({op:'usage'}).bytes.trash>0)
 db.request({op:'purge',ids:[b.id]})
 assert.equal(fs.readdirSync(db.blobs).length,0)
})
test('Integrity checks detect missing pictures, corrupted models and unexpected index changes',t=>{
 const db=storeAt(t),item=save(db),id=item.id
 const image=fs.readdirSync(db.blobs).find(k=>k.endsWith('.png'))
 fs.unlinkSync(path.join(db.blobs,image))
 assert.equal(db.request({op:'verify'}).issues[0].image,true)
 assert.throws(()=>db.request({op:'preview',id}),/beschädigt/)
 save(db,document(),{id})
 assert.equal(db.request({op:'verify'}).issues.length,0)
 const file=path.join(db.blobs,image.replace('.png','.slicer'))
 const blob=fs.readFileSync(file)
 blob[19]^=0x40
 fs.writeFileSync(file,blob)
 assert.equal(db.request({op:'verify'}).issues[0].model,true)
 assert.throws(()=>db.request({op:'read',id}),/beschädigt/)
 fs.writeFileSync(db.index,'{"checksum":"wrong","data":{}}')
 assert.throws(()=>db.request({op:'verify'}),/beschädigt/)
 assert.throws(()=>db.request({op:'edit',id,changes:{title:'Veraltet'}}),/beschädigt/)
 assert.throws(()=>new LibraryStore(db.root).request({op:'list'}),/beschädigt/)
 assert.deepEqual(fs.readFileSync(file),blob)
})
test('A second local writer cannot overwrite a more recent generation of the catalog',t=>{
 const db=storeAt(t),entry=save(db),id=entry.id
 const other=new LibraryStore(db.root)
 other.request({op:'list'})
 db.request({op:'edit',id,changes:{title:'Aktuell'}})
 assert.throws(()=>other.request({op:'trash',id}),/geändert/)
 assert.equal(other.request({op:'entry',id}).title,'Aktuell')
 assert.equal(other.request({op:'entry',id}).trashed,0)
})

function collection(t) {
 const db=storeAt(t),doc=document(),a=save(db,doc)
 doc.plates[0].models[0].position[0]+=5
 const latest=save(db,doc,{id:a.id,label:'REVISION_NOTE'})
 const second=save(db,doc,{title:'Anderer Halter'})
 const ids=[a.id,second.id],file=path.join(db.root,'Reise.slicerlib')
 const options={op:'export',ids}
 db.request(options,file)
 return {db,first:latest,second,file,options}
}
test('Portable export defaults to private notes omitted and one copy of each unique snapshot',t=>{
 const {db,file,options}=collection(t)
 const bytes=fs.readFileSync(file),files=unzipSync(bytes)
 const manifest=json(files,'library.json'),records=readCollection(bytes)
 assert.equal(manifest.items.length,2)
 assert.equal(records.blobs.size,2)
 assert.equal(records.records[0].versions.length,2)
 assert.deepEqual(inspect(db,file).items.map(item=>item.duplicate),[true,true])
 assert.deepEqual(Object.keys(files).sort(),['library.json',...Object.keys(manifest.sources).sort().map(k=>'snapshots/'+k+'.slicer')])
 const content=JSON.stringify(manifest)+Array.from(records.blobs.values(),v=>data(v.bytes)).join('')
 assert.doesNotMatch(content,/LOCAL_|_NOTE|339\.27/)
 assert.match(content,/Halter und Lasche/)
 db.request({...options,history:false,includeNotes:true},file)
 const inclusive=readCollection(fs.readFileSync(file))
 assert.equal(inclusive.blobs.size,1)
 assert.equal(inclusive.records[0].versions.length,1)
 assert.equal(inclusive.records[0].versions[0].number,2)
 assert.equal(inclusive.records[0].versions[0].label,'REVISION_NOTE')
 assert.equal(inclusive.records[0].notes,'ITEM_NOTE')
 assert.match(data([...inclusive.blobs.values()][0].bytes),/PLATE_NOTE/)
})
test('Import is inspected first, never overwrites entries, does not consume an unrelated selection, and tickets expire',t=>{
 const {db,file,options}=collection(t)
 db.request({...options,includeNotes:true},file)
 const before=db.request({op:'list'}),ticket1=inspect(db,file)
 assert.deepEqual(ticket1.items.map(i=>i.duplicate),[true,true])
 db.request({op:'cancelImport',ticket:ticket1.ticket})
 assert.throws(()=>db.request({op:'import',ticket:ticket1.ticket,indices:[0]}),/abgelaufen/)
 const ticket2=inspect(db,file)
 db.tickets.get(ticket2.ticket).expires=0
 assert.throws(()=>db.request({op:'import',ticket:ticket2.ticket,indices:[0]}),/abgelaufen/)
 const {ticket}=inspect(db,file)
 for(const indices of [[],[3],[-1],['0'],[NaN],[0,undefined]])assert.throws(()=>db.request({op:'import',ticket,indices}))
 assert.deepEqual(db.request({op:'list'}),before)
 const imported=db.request({op:'import',ticket,indices:[1,1]})
 assert.equal(imported.count,1)
 assert.ok(before.items.every(item=>item.id!==imported.ids[0]))
 assert.equal(db.request({op:'usage'}).unique,2)
 assert.equal(db.request({op:'usage'}).items,3)
 assert.equal(db.request({op:'entry',id:imported.ids[0]}).title,'Anderer Halter')
 assert.throws(()=>db.request({op:'import',ticket,indices:[0]}),/abgelaufen/)
 const target=storeAt(t),incoming=inspect(target,file)
 assert.ok(incoming.items.every(i=>!i.duplicate))
 assert.equal(target.request({op:'import',ticket:incoming.ticket,indices:[0,1]}).count,2)
 assert.equal(target.request({op:'usage'}).versions,3)
 assert.deepEqual(target.request({op:'verify'}).issues,[])
})
test('Collections reject modified files, foreign entries, forged asset references, unsafe paths and unsupported versions atomically',t=>{
 const {db,file}=collection(t),before=db.request({op:'list'})
 const bytes=fs.readFileSync(file),changed=Buffer.from(bytes)
 changed[changed.indexOf('library.json')+16]^=8
 const mutations=[
  changed,bytes.subarray(0,bytes.length-6),Buffer.alloc(10),
  modify(bytes,d=>{d.version=9}),
  modify(bytes,d=>{d.items[0].kind='script'}),
  modify(bytes,d=>{d.items[0].versions[1].number=1}),
  modify(bytes,d=>{d.items[0].versions[1].number=1.5}),
  modify(bytes,d=>{d.items[0].versions[0].asset='../../outside'}),
  modify(bytes,d=>{delete d.sources[Object.keys(d.sources)[0]]}),
  modify(bytes,(_,f)=>{f['../local.txt']=encode('ignored')}),
  modify(bytes,(_,f)=>{f['preview.svg']=encode('<svg/>')}),
  modify(bytes,(_,f)=>{f[Object.keys(f).find(k=>/\.slicer$/.test(k))][80]^=2}),
  modify(bytes,(_,f)=>{delete f[Object.keys(f).find(k=>/\.slicer$/.test(k))]}),
 ]
 const {ticket}=inspect(db,file)
 for(const candidate of mutations){
  fs.writeFileSync(file,candidate)
  assert.throws(()=>inspect(db,file))
 }
 assert.throws(()=>db.request({op:'import',ticket,indices:[0]}),/geändert/)
 assert.deepEqual(db.request({op:'list'}),before)
 assert.deepEqual(db.request({op:'verify'}).issues,[])
})
test('Collection normalization rejects unrecognized internal files and deactivates machine or custom script fields in foreign snapshots',t=>{
 const doc=document(),raw=packProject(doc),key=digest(raw)
 const foreign={format:'SlicerLibrary',version:1,sources:{[key]:source},items:[
  {title:'<img src=x>',kind:'project',url:'file:///LOCAL_PATH',versions:[{asset:key,label:'Text'}]}]}
 const zip=(bytes,asset)=>{
  const manifest={...foreign,sources:{[asset]:source},items:[{...foreign.items[0],versions:[{asset}]}]}
  return zipSync({'library.json':encode(JSON.stringify(manifest)),['snapshots/'+asset+'.slicer']:bytes})
 }
 const normalized=readCollection(zip(raw,key))
 assert.equal(normalized.records[0].title,'<img src=x>')
 assert.equal(Object.hasOwn(normalized.records[0],'url'),false)
 assert.doesNotMatch(data([...normalized.blobs.values()][0].bytes),/LOCAL_/)
 const extra=zipSync({...unzipSync(raw),'files/run.js':encode('throw 0')})
 assert.throws(()=>readCollection(zip(extra,digest(extra))),/beschädigt/)
 assert.throws(()=>archive([],()=>null))
 assert.throws(()=>snapshot(raw,source,{budget:{remaining:40}}))
})
test('Public worker bridge requires a native file choice, serializes parallel changes and survives a restart',async t=>{
 const base=folder(t),lib=new Library(base)
 const filePath=path.join(base,'Eigene Sammlung.slicerlib'),other=path.join(base,'unselected.slicerlib')
 const native={dialog:{
  showSaveDialog:async()=>({filePath}),showOpenDialog:async()=>({filePaths:[filePath]}),
 }}
 const canceled={dialog:{showSaveDialog:async()=>({canceled:true}),showOpenDialog:async()=>({canceled:true})}}
 const send=(op,values={},bridge)=>lib.request({op,...values},bridge)
 try{
  assert.equal((await send('list')).usage.items,0)
  assert.ok(!fs.existsSync(lib.root))
  await assert.rejects(send('listFiles',{path:other}),/Unbekannte/)
  const {item}=await lib.request(request()),id=item.id
  const attempts=await Promise.allSettled([true,false].map(star=>send('edit',{id,expected:1,changes:{star}})))
  assert.equal(attempts.filter(row=>row.status==='fulfilled').length,1)
  assert.equal((await send('entry',{id})).serial,2)
  assert.equal(await send('export',{ids:[id],filePath:other},canceled),null)
  assert.equal(await send('inspect',{file:other},canceled),null)
  await assert.rejects(send('export',{ids:[id]},{dialog:{showSaveDialog:async()=>({filePath:filePath+'.txt'})}}),/Endung/)
  assert.equal((await send('export',{ids:[id],filePath:other},native)).count,1)
  assert.ok(fs.existsSync(filePath)&&!fs.existsSync(other))
  const preview=await send('preview',{id}),bytes=await send('read',{id})
  assert.ok(preview instanceof Uint8Array&&bytes instanceof Uint8Array)
  assert.deepEqual([...preview.slice(0,4)],[137,80,78,71])
  const file=await send('inspect',{file:other},native)
  assert.equal(file.items.length,1)
  assert.doesNotMatch(JSON.stringify(file),/\.slicerlib/)
  await lib.close()
  assert.equal((await send('list')).items.length,1)
  assert.deepEqual(await send('read',{id}),bytes)
  await assert.rejects(send('import',{ticket:file.ticket,indices:[0]}),/abgelaufen/)
 }finally{await lib.close()}
})
