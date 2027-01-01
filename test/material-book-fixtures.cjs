'use strict'
// All observations are synthetic examples for the test suite. No temperatures
// are selected or sent to a device by the library.
const L=require('../core/ledger.mjs')
const B=require('../core/material-book.mjs')
const M=require('../core/material-book-stock.mjs')
const R=require('../core/material-book-report.mjs')
const C=require('../core/storage-care.mjs')
const A=require('../core/storage-care-actions.mjs')
const {readCSV}=require('../core/table.mjs')
const day=86400000,minute=60000
const now=+new Date(2026,2,31,16,30)
const ago=n=>now-n*day
const product={name:'Lagerprobe',brand:'Muster',article:'T1',type:'PLA',diameter:'1,75',density:'1,24',
 total:1000,price:'24,99',threshold:80,tare:199.5,color:'#50c6ae',profile:'Labor PLA'}
const rules={maxRH:35,checkDays:21,dryMaxC:47,bodyMaxC:51,dryMinMinutes:90,dryMaxMinutes:330}
const grade=(inv,edit={})=>B.saveTemplate(inv,{...product,...edit},null,ago(90))
const series=(t,edit={})=>({key:crypto.randomUUID(),template:t.id,name:'Lagune',remaining:1000,packaging:'unknown',
 code:'TEST',count:3,first:12,lot:'L1',location:'Regal A',bought:B.localDay(ago(76)),...edit})
const make=(settings={},edit={})=>{
 const inv=L.normalize(),t=grade(inv,{...rules,...settings})
 const seed=series(t,edit)
 const review=M.reviewSeries(inv,seed,ago(75))
 const rolls=M.createSeries(inv,review,true,ago(75))
 return {inv,t,review,rolls,ids:rolls.map(v=>v.id)}
}
const read=(inv,spool,at=now)=>C.careIndex(inv,at).byId.get(spool)
const reason=(inv,id,at=now)=>read(inv,id,at).reasons.map(r=>r.code)
const action=(ids,kind,at,values={})=>({kind,at,key:crypto.randomUUID(),spools:Array.isArray(ids)?ids:[ids],...values})
function enter(inv,ids,kind,at,values={},opts={now}){
 return A.applyCare(inv,A.reviewCare(inv,action(ids,kind,at,values),opts),{actual:true,alerts:true},opts)
}
function cancel(inv,e,why='Messwert falsch zugeordnet',opts={now}){
 return A.cancelCare(inv,A.reviewCorrection(inv,e.id,opts),why,opts)
}
function stock(inv){
 const {materialBook,...other}=inv
 return structuredClone(other)
}
const amounts=inv=>({...stock(inv),spools:inv.spools.map(({opened,dried,location,updated,...s})=>s)})
module.exports={B,M,R,C,A,L,readCSV,product,rules,grade,series,make,read,reason,action,enter,cancel,stock,amounts,day,minute,ago,now}
