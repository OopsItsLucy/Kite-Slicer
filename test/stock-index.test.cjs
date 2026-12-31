'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {stockSelection,stockPage,opened}=require('../core/stock-index.mjs')
const {spoolCSV,readCSV}=require('../core/table.mjs')
const factory=(i=0,extra={})=>({
 id:'sp-'+i,type:'PLA',name:'Lagune '+i,color:'#50C6AE',brand:'Test',location:'Regal A',
 code:'R-'+i,lot:'B12',created:i,updated:i,total:1000,remaining:430,price:22,threshold:100,...extra
})
test('inventory filters intersect, include opened full rolls, and leave the ledger untouched',()=>{
 const spools=[factory(1,{remaining:1000}),factory(2,{remaining:1000,opened:'2026-03-01'}),
  factory(3,{remaining:0,type:'PETG'}),factory(4,{remaining:100}),factory(5,{archived:true})]
 const before=structuredClone(spools)
 const ids=opts=>stockSelection(spools,opts,s=>s.id==='sp-2').map(x=>x.id)
 assert.equal(opened(spools[0]),false)
 assert.equal(opened(spools[1]),true)
 assert.equal(opened(spools[2]),false)
 assert.deepEqual(ids({show:'partial'}),['sp-4','sp-2'])
 assert.deepEqual(ids({show:'low'}),['sp-4','sp-3'])
 assert.deepEqual(ids({show:'low',material:'PLA'}),['sp-4'])
 assert.deepEqual(ids({show:'linked',query:'b12 laGUNe Regal #50c'}),['sp-2'])
 assert.deepEqual(ids({show:'archived',query:'r-5'}),['sp-5'])
 assert.deepEqual(ids({material:'ABS'}),[])
 assert.deepEqual(spools,before)
})
test('stock sorting is numeric within a code and missing storage locations come last',()=>{
 const spools=[factory(10,{location:'Regal 12',price:21}),factory(5,{location:'',remaining:1}),
  factory(2,{location:'Regal 3',remaining:50,price:23})]
 const ids=sort=>stockSelection(spools,{sort}).map(s=>s.id)
 assert.deepEqual(ids('code'),['sp-2','sp-5','sp-10'])
 assert.deepEqual(ids('location'),['sp-2','sp-10','sp-5'])
 assert.deepEqual(ids('price'),['sp-10','sp-5','sp-2'])
 assert.deepEqual(ids('less'),['sp-5','sp-2','sp-10'])
 assert.deepEqual(ids('more'),['sp-10','sp-2','sp-5'])
 assert.deepEqual(ids('constructor'),['sp-10','sp-5','sp-2'])
})
test('pagination limits the rendered cards, retaining full selection totals and CSV data',()=>{
 const spools=Array.from({length:2000},(_,i)=>factory(i,{lot:'B'+i%2}))
 const selected=stockSelection(spools,{query:'B1'})
 const first=stockPage(selected,'cards',0)
 const last=stockPage(selected,'list',199)
 assert.equal(first.items.length,48)
 assert.equal(first.total,1000)
 assert.equal(first.pages,21)
 assert.equal(first.balance,430000)
 assert.ok(Math.abs(first.value-9460)<1e-6)
 assert.equal(last.index,12)
 assert.equal(last.items.length,40)
 assert.equal(last.end,1000)
 assert.equal(last.balance,first.balance)
 assert.equal(stockPage(selected,'list',-2).index,0)
 assert.equal(stockPage([],'cards',42).items.length,0)
 assert.equal(readCSV(spoolCSV(selected)).length,1001)
})
