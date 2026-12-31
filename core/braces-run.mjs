// A study runs one isolated native operation at a time. A late reply still
// owns its temporary plate, even if the dialog has already disappeared.
export class BraceRun {
 constructor({api,worker,lock,valid}){
  this.api=api
  this.spawn=worker
  this.lock=lock
  this.valid=valid
  this.serial=0
  this.pending=new Map()
  this.closed=false
  this.ready=false
 }
 check(){
  if(this.closed||this.active?.cancelled)throw Error('Abgebrochen')
  this.active?.guard?.()
  this.valid?.()
 }
 reset(reason='Abgebrochen'){
  this.ready=false
  this.thread?.terminate()
  this.thread=null
  for(const entry of this.pending.values())entry.reject(Error(reason))
  this.pending.clear()
 }
 async ask(op,params={}){
  this.check()
  if(!this.thread){
   const thread=this.thread=this.spawn()
   thread.onerror=e=>{
    if(this.thread===thread)this.reset(e.message||'Die Auswertung konnte nicht geladen werden.')
   }
   thread.onmessage=({data})=>{
    if(this.thread!==thread)return
    const entry=this.pending.get(data.id)
    if(!entry)return
    this.pending.delete(data.id)
    if(data.error)entry.reject(Error(data.error))
    else entry.resolve(data.result)
   }
  }
  const id=++this.serial
  const result=await new Promise((resolve,reject)=>{
   this.pending.set(id,{resolve,reject})
   try{this.thread.postMessage({...params,id,op})}
   catch(e){this.pending.delete(id);reject(e)}
  })
  this.check()
  return result
 }
 async slice(request,op,params={}){
  this.check()
  const run=this.active
  if(!run||run.engine)throw Error('Die Stützenstudie ist nicht bereit.')
  let raw,answer
  try{
   run.engine=true
   try{raw=await this.api.slice({...request,compact:false})}
   finally{run.engine=false}
   this.check()
   const code=raw.code||(raw.token&&await this.api.plateCode(raw.token))
   this.check()
   if(!code)throw Error('Die Engine hat keine Druckbahnen zurückgegeben.')
   const result=await this.ask(op,{...params,code})
   answer={result,warnings:raw.warnings||[]}
  }finally{
   if(raw?.token)await this.api.releasePlates([raw.token])
  }
  this.check()
  return answer
 }
 async execute(label,fn){
  if(this.active)throw Error('Die Berechnung läuft bereits.')
  this.check()
  const run=this.active={cancelled:false,engine:false}
  try{
   return await this.lock(label,async guard=>{
    run.guard=guard
    try{
     const answer=await fn()
     this.check()
     return answer
    }catch(error){
     this.check()
     throw error
    }finally{
     if(run.cancel)await run.cancel
    }
   })
  }finally{this.active=null}
 }
 cancel(){
  const run=this.active
  if(!run||run.cancelled)return
  run.cancelled=true
  if(run.engine)run.cancel=Promise.resolve(this.api.cancel()).catch(()=>{})
  if(this.pending.size)this.reset()
 }
 close(){
  if(this.closed)return
  this.closed=true
  this.cancel()
  this.reset()
 }
}
