'use strict'
// Project four-tray AMS / AMS lite observations only. Never expose a tag,
// spool UUID, filament profile identifier or raw printer payload to the UI.
const record=v=>!!v&&typeof v==='object'&&!Array.isArray(v)
const own=(v,k)=>Object.hasOwn(v,k)
function number(v,lo,hi){
 if(typeof v==='string'&&v.length<=24&&/^-?\d+(?:\.\d+)?$/.test(v))v=Number(v)
 return Number.isFinite(v)&&v>=lo&&v<=hi?v:null
}
function integer(v,lo,hi){
 const n=number(v,lo,hi)
 return Number.isInteger(n)?n:null
}
function label(value,max){
 return typeof value==='string'&&value.length<=max&&value.isWellFormed()&&
  !/[<>\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/.test(value)?value.trim():''
}
const rgb=value=>typeof value==='string'&&/^[a-f\d]{6}(?:[a-f\d]{2})?$/i.test(value)?
 '#'+value.slice(0,6).toUpperCase():null
function color(tray){
 const base=rgb(tray.tray_color)
 if(!base||tray.tray_color==='00000000')return null
 // A multi-colour spool cannot be matched to a single stock colour.
 if(own(tray,'cols')&&(!Array.isArray(tray.cols)||tray.cols.length>16||tray.cols.some(v=>rgb(v)!==base)))return null
 return base
}
function mask(value){
 // Only the low 16 bits can address the four standard units covered here.
 if(typeof value==='string'&&/^[a-f\d]{1,64}$/i.test(value))return parseInt(value.slice(-4),16)
 if(Number.isInteger(value)&&value>=0&&value<=0xffffffff)return value
 throw Error()
}
function unique(rows,limit){
 if(!Array.isArray(rows)||rows.length>limit)throw Error()
 const map=new Map()
 for(const row of rows){
  const index=record(row)?integer(row.id,0,255):null
  if(index===null||map.has(index))throw Error()
  map.set(index,row)
 }
 return map
}
function material(t,present){
 const type=label(t.tray_type,32)
 const known=type&&!/^(?:empty|unknown|\?)$/i.test(type)?type:''
 const metadata=!!(known||label(t.tray_info_idx,32))
 const state=integer(t.state,0,0xffff)
 const loaded=present!==false&&(own(t,'state')?
  state!==null&&!!(state&1)&&!(state&4)&&(state<=3||!!(state&8)):
  metadata||present===true&&Object.keys(t).length>1)
 const low=number(t.nozzle_temp_min,100,500),high=number(t.nozzle_temp_max,100,500)
 const range=loaded&&(low===null||high===null||low<=high)
 const tagged=loaded&&typeof t.tag_uid==='string'&&/^[\da-f]{8,64}$/i.test(t.tag_uid)&&!/^0+$/.test(t.tag_uid)
 return {loaded,type:loaded?known:'',name:loaded?label(t.tray_sub_brands,64)||known:'',vendor:'',
  color:loaded?color(t):null,reported:loaded?number(t.remain,0,100):null,
  low:range?low:null,high:range?high:null,tagged}
}
function sensors(box,prior){
 const metric=(key,name,min,max)=>own(box,key)?number(box[key],min,max):prior?.[name]??null
 // Older firmware reports an ordinal humidity index of 1–5, not a percent.
 return {humidity:metric('humidity_raw','humidity',1,100),humidityLevel:integer(metric('humidity','humidityLevel',1,5),1,5),
  temperature:metric('temp','temperature',0.1,120)}
}
const fresh=(then,now,limit)=>Number.isFinite(then)&&now>=then&&now-then<limit
class BambuAms{
 constructor(){this.reset()}
 reset(){
  this.boxes=new Map()
  this.current=null
  this.external=null
  this.units=null
  this.occupancy=null
  this.filament=null
  this.remaining=true
 }
 update(p,now,full){
  if(full)this.reset()
  try{
   if(own(p,'ams'))this.apply(p.ams,now)
   if(own(p,'home_flag')){
    const flags=integer(p.home_flag,-0x80000000,0xffffffff)
    this.remaining=flags!==null&&!!(flags&0x80)
   }
   if(own(p,'hw_switch_state'))this.filament=integer(p.hw_switch_state,0,1)===1
   if(own(p,'vir_slot')||own(p,'vt_tray')){
    let tray=p.vt_tray
    if(own(p,'vir_slot')){
     const virtual=unique(p.vir_slot,2)
     tray=virtual.get(255)||virtual.get(254)
    }
    this.external=record(tray)?{seen:now,...material(tray),reported:null}:null
   }
   const head=p.device?.extruder?.info
   if(Array.isArray(head)&&head.length===1&&record(head[0])){
    if(own(head[0],'info'))this.filament=!!(integer(head[0].info,0,0xffffffff)&2)
    if(own(head[0],'snow')){
     const packed=integer(head[0].snow,0,65535)
     const unit=packed>>8,index=packed&255
     this.current=packed==null?null:unit<4&&index<4?unit*4+index:unit===255&&index===0?254:255
    }
   }
   // A previous selection must not follow a replacement spool into use.
   if(this.current!==null&&this.current<16&&!this.boxes.get(this.current>>2)?.rows.get(this.current&3)?.loaded)
    this.current=null
  }catch{this.reset()}
 }
 apply(ams,now){
  if(!record(ams))throw Error()
  if(own(ams,'tray_now'))this.current=integer(ams.tray_now,0,255)
  if(own(ams,'ams_exist_bits'))this.units=mask(ams.ams_exist_bits)
  if(own(ams,'tray_exist_bits'))this.occupancy=mask(ams.tray_exist_bits)
  const boxes=this.units,trays=this.occupancy
  const present=i=>trays===null?undefined:!!(trays&(1<<i))
  if(boxes!==null){
   for(const id of this.boxes.keys())if(!(boxes&(1<<id)))this.boxes.delete(id)
  }
  if(trays!==null){
   for(const [id,box] of this.boxes)for(const [index,row] of box.rows){
    if(!present(id*4+index)&&row.loaded)box.rows.set(index,material({},false))
   }
  }
  if(!own(ams,'ams'))return
  const units=unique(ams.ams,16)
  if(!units.size)this.boxes.clear()
  for(const [id,box] of units){
   if(id>3||boxes!==null&&!(boxes&(1<<id)))continue
   const old=this.boxes.get(id)
   const group={metrics:sensors(box,old?.metrics),rows:old?.rows||new Map(),seen:old?.seen}
   if(own(box,'tray')){
    const rows=unique(box.tray,4)
    if(!rows.size)group.rows.clear()
    for(const [index,tray] of rows){
     if(index>3)throw Error()
     const previous=group.rows.get(index)
     const exists=present(id*4+index)
     // Remaining-amount deltas cannot create a new material assignment.
     if(previous?.loaded&&own(tray,'remain')&&Object.keys(tray).every(k=>k==='id'||k==='remain')){
      group.rows.set(index,{...previous,reported:number(tray.remain,0,100)})
     }else group.rows.set(index,material(tray,exists))
    }
    if(rows.size===4||!old)group.seen=now
   }
   this.boxes.set(id,group)
  }
 }
 view(now){
  const slots=[]
  let boxSeen=0
  for(const [box,unit] of this.boxes){
   if(!fresh(unit.seen,now,35000))continue
   for(const [index,row] of unit.rows){
    const slot=box*4+index+1
    slots.push({...row,...unit.metrics,box,index,slot,key:'ams.'+box+'.'+index,
     reported:this.remaining?row.reported:null,external:false,
     selected:this.filament!==false&&row.loaded&&this.current===slot-1})
    boxSeen=boxSeen?Math.min(boxSeen,unit.seen):unit.seen
   }
  }
  slots.sort((a,b)=>a.slot-b.slot)
  const ams=slots.length>0
  if(fresh(this.external?.seen,now,35000)){
   const {seen,...row}=this.external
   const external=this.current===254||this.current===null&&this.units===0&&!ams&&this.filament===true
   slots.push({...row,box:254,index:0,slot:0,key:'external',external:true,
    selected:this.filament!==false&&row.loaded&&external,
    humidity:null,humidityLevel:null,temperature:null})
   if(!boxSeen)boxSeen=seen
  }
  const current=slots.find(t=>t.selected)
  return {ams,slots,boxSeen,slot:current?.slot??null,slotKey:current?.key??null}
 }
}
module.exports={BambuAms,number,integer,label,record,fresh}
