'use strict'
// Synthetic data only. Times used in the inventory are milliseconds. File
// lengths are millimetres. Duration is always a separate number of seconds.
const {normalize,putSpool}=require('../core/ledger.mjs')
const {lengthFromMass}=require('../core/cost.mjs')
const {addOfflineCopies}=require('../core/offline-records.mjs')
const {previewOfflinePrint,postOfflinePrint}=require('../core/offline-usage.mjs')
const now=Date.UTC(2026,1,16,16)
const hour=3600000
const profile='Example/Printer 0.4 nozzle'
const file={filename:'02GripA032.gcode',bytes:86543,sha256:'a'.repeat(64),at:now-5*hour,index:2,format:'code'}
const roll={name:'Schiefer',type:'PLA',brand:'Test',color:'#323331',density:1.24,diameter:1.75,price:20,
 threshold:40,tare:199.5,remaining:430,total:750,lot:'AC',location:'Regal A'}
const printer={id:'station-id',name:'Werkstatt links',type:'storage',places:4,profile}
const all={actual:true,plan:true,separate:true,different:true,proof:true,counted:true}

function inventory(){
 const inv=normalize()
 for(const data of [{},{name:'Kreide',color:'#ECE3C8',remaining:180,price:24.50},
  {name:'Schiefer · Restrolle',remaining:50},{name:'Petrol',color:'#228890',type:'PETG',density:1.27}]){
  putSpool(inv,{...roll,...data},null,now-90*hour)
 }
 return inv
}
function plate(inv,grams=[21,8]){
 const active=inv.spools.slice(0,grams.length)
 const tools=active.map(s=>({type:s.type,material:'Projekt '+s.type,color:s.color,spool:s.id,price:99,density:s.density}))
 return {id:profile,name:'Schubladengriff',profile:'Vorführdrucker',process:'Standard',tools,
  stats:{grams,total:grams.reduce((a,b)=>a+b,0),used:grams.flatMap((n,i)=>n?[i]:[]),diameter:active.map(s=>s.diameter),
   density:active.map(s=>s.density),lengths:grams.map((n,i)=>lengthFromMass(n,active[i].diameter,active[i].density)*1000),
   seconds:1661,layerCount:129,changes:9,nozzle:.4}}
}
function seed(grams,devices=[]){
 const inv=inventory()
 const p=plate(inv,grams)
 const result=addOfflineCopies(inv,[{file,p}],now)
 const id=result.ids[0],r=inv.offline[0],spools=inv.spools
 const input={key:'job-1',printer:'profile',state:'finished',start:now-2*hour,seconds:1901,stock:false}
 const rows=r.usage.map(l=>({slot:l.slot,spool:l.spool,mode:'plan'}))
 const review=(fields={},options={})=>previewOfflinePrint(inv,id,{...input,...fields},{now,devices,...options})
 const confirm=(proposal,accepted=all,options={})=>postOfflinePrint(inv,proposal,accepted,{now,devices,...options})
 return {inv,r,id,p,spools,input,rows,devices,review,confirm}
}
const observed=(extra={})=>({id:'printer-job',state:'finished',file:'directory/'+file.filename,profile,device:'example',
 deviceName:'Beispielgerät',start:now-3*hour,seconds:2500,mm:1200,...extra})
module.exports={now,hour,file,roll,profile,all,printer,inventory,plate,seed,observed}
