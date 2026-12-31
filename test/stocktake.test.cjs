'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {normalize,adjust,reverse,assign,assignUsage}=require('../core/ledger.mjs')
const {readCSV,csv}=require('../core/table.mjs')
const {lockedSpools,countRows,countValue,reviewCounts,postCounts,countSheet,readCounts,spoolSeries,addSpools}=require('../core/stocktake.mjs')
const start=Date.UTC(2026,1,1,8)
const seed={name:'Schiefer',type:'PLA',brand:'Test',color:'#323331',diameter:1.75,density:1.24,price:22,threshold:100,tare:199.5,remaining:430,total:750,code:'R',lot:'AC',location:'Regal A'}
function fixture(){
 const inv=normalize()
 const items=addSpools(inv,spoolSeries(seed,3),start)
 return {inv,items,rows:countRows(inv)}
}

test('spool batches are numbered, independently tracked and created atomically',()=>{
 const {inv,items}=fixture()
 assert.deepEqual(items.map(s=>s.name),['Schiefer · 01','Schiefer · 02','Schiefer · 03'])
 assert.deepEqual(items.map(s=>s.code),['R-01','R-02','R-03'])
 assert.equal(new Set(items.map(s=>s.id)).size,3)
 for(const s of items){
  assert.equal(s.lot,'AC')
  const e=inv.entries.find(e=>e.spool===s.id)
  assert.equal(e.method,'initial')
  assert.equal(e.balance,430)
 }
 const before=structuredClone(inv)
 assert.throws(()=>addSpools(inv,[{...seed,code:'noch frei'},{...seed,code:'R-03'}]),/vergeben/)
 assert.throws(()=>addSpools(inv,[seed,{...seed,remaining:-1}]),/Restmenge/)
 assert.deepEqual(inv,before)
})
test('batch labels and codes cannot be silently truncated',()=>{
 assert.deepEqual(spoolSeries(seed,1,100),[seed])
 assert.deepEqual(spoolSeries(seed,3,99).map(s=>s.code),['R-099','R-100','R-101'])
 assert.equal(spoolSeries({...seed,code:''},2)[1].code,'')
 assert.throws(()=>spoolSeries({...seed,code:'x'.repeat(100)},2),/Code/)
 assert.throws(()=>spoolSeries({...seed,name:'x'.repeat(90)},2),/Namen/)
 assert.throws(()=>spoolSeries({...seed,name:' '},2),/Namen/)
 for(const count of [0,'',1.5,101,NaN])assert.throws(()=>spoolSeries(seed,count),/Anzahl/)
 assert.throws(()=>spoolSeries(seed,2,999999),/Nummerierung/)
})
test('gross, net, and blank rows are distinct and a count remains reversible',()=>{
 const {inv,rows,items}=fixture()
 rows[0].value='710,25'
 rows[1].mode='net';rows[1].value=0
 const before=structuredClone(inv)
 const preview=reviewCounts(inv,rows)
 assert.deepEqual(inv,before)
 assert.deepEqual(preview.map(r=>[r.net,r.delta]),[[510.75,80.75],[0,-430]])
 const entries=postCounts(inv,rows,{note:'Schrank 2',now:start+100})
 assert.equal(entries.length,2)
 assert.equal(entries[0].method,'weight')
 assert.equal(entries[0].observed,710.25)
 assert.equal(entries[0].tare,199.5)
 assert.equal(entries[0].batch,entries[1].batch)
 assert.match(entries[1].note,/Schrank 2/)
 assert.deepEqual(items.map(s=>s.remaining),[510.75,0,430])
 assert.deepEqual(countRows(inv).map(r=>r.measured),[start+100,start+100,0])
 reverse(inv,entries[0],start+200)
 assert.equal(items[0].remaining,430)
 assert.equal(countRows(inv)[0].measured,0)
})
test('bad input, duplicate, or changed rows invalidate the whole count',()=>{
 const {inv,items,rows}=fixture()
 assert.throws(()=>postCounts(inv,rows),/Gewicht/)
 rows[0].value='300'
 assert.throws(()=>postCounts(inv,[...rows,rows[0]]),/doppelt/)
 for(const value of [12,200250,NaN,Infinity,'1e4','-1','1,2.3']){
  rows[2].value=value
  assert.throws(()=>postCounts(inv,rows))
  assert.equal(items[0].remaining,430)
  assert.equal(inv.entries.length,3)
 }
 rows[2].value=600
 adjust(inv,items[2].id,-8,'use',{},start+1000)
 const before=structuredClone(inv)
 assert.throws(()=>postCounts(inv,rows),/aktualisiert/)
 assert.deepEqual(inv,before)
 items[2].archived=true
 assert.throws(()=>postCounts(inv,rows),/verfügbar/)
 assert.equal(countRows(inv).length,2)
})
test('unknown tare starts in net mode, and above nominal counts carry an explicit flag',()=>{
 const {inv,items}=fixture()
 items[0].tare=0
 const [row]=countRows(inv)
 assert.equal(row.mode,'net')
 row.value=820
 assert.equal(countValue(row).over,true)
 row.mode='gross'
 assert.throws(()=>countValue(row),/Leergewicht/)
})
test('locks follow printer activity, attached plans and metered usage even after reassignment',()=>{
 const {inv,items,rows}=fixture()
 assign(inv,'k1',{key:'a',slot:1},items[0].id,true,start)
 const devices=[{id:'k1',status:{active:true}}]
 assert.equal(countRows(inv,items,devices)[0].locked,true)
 inv.plans.push({id:'flight',device:'k1',usage:[{spool:items[1].id}]})
 const job={id:'j',device:'k1',plan:'flight',state:'paused'}
 inv.jobs.push(job)
 assignUsage(inv,job,items[2].id,25)
 assert.equal(lockedSpools(inv).size,3)
 rows[0].value='300'
 assert.throws(()=>postCounts(inv,rows),/Laufender Druck/)
 job.state='finished'
 assert.equal(lockedSpools(inv).size,0)
 assert.throws(()=>postCounts(inv,rows,{devices}),/Laufender Druck/)
})
test('CSV sheets round-trip decimal weights, blank rows and literal text cells',()=>{
 const {rows}=fixture()
 rows[0].name='=TEST("X")'
 rows[0].location='A; Nord\nOben'
 rows[0].value='450,321'
 rows[1].mode='net';rows[1].value=0
 const data=countSheet(rows)
 assert.match(data,/'=TEST/)
 const imported=readCounts(data,rows)
 assert.equal(imported.length,2)
 assert.deepEqual(imported.map(r=>[r.id,r.mode,countValue(r).net]),[[rows[0].id,'gross',250.821],[rows[1].id,'net',0]])
 rows[0].locked=true
 assert.throws(()=>readCounts(data,rows),/belegt/)
 assert.equal(readCSV(countSheet(rows)).length,3)
})
test('CSV refuses ambiguous weights, stale balances and duplicate records',()=>{
 const {rows}=fixture()
 rows[0].value=625
 const [head,line]=readCSV(countSheet(rows))
 function edited(key,value){const copy=[...line];copy[head.indexOf(key)]=value;return csv([head,copy])}
 assert.throws(()=>readCounts(edited('Stand_ms',0),rows),/veraltet/)
 assert.throws(()=>readCounts(edited('Rest_g',400),rows),/veraltet/)
 assert.throws(()=>readCounts(edited('Tara_g',10),rows),/veraltet/)
 assert.throws(()=>readCounts(edited('Netto_g',0),rows),/Brutto oder Netto/)
 assert.throws(()=>readCounts(edited('Brutto_g',10),rows),/Leerspule/)
 assert.throws(()=>readCounts(edited('Brutto_g',''),rows),/Messwerte/)
 assert.throws(()=>readCounts(edited('Spulen_ID','other'),rows),/enthalten/)
 assert.throws(()=>readCounts(csv([head,line,line]),rows),/Doppeltes/)
 assert.throws(()=>readCounts(csv([[...head,'Stand_ms'],line]),rows),/genau einmal/)
 assert.throws(()=>readCSV('Name\nA\nB',{max:1}),/Zeilen/)
 assert.throws(()=>readCSV('Name\n'+Array(301).fill('X').join(';')),/Spalten/)
})
