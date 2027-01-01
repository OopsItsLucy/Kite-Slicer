import {lx} from './language.mjs'
import {S,api,$,emit,use,call,toast,err,ic} from './base.mjs'
import {dock,plates} from './shell.mjs'
let running,current
export function progress(label){
 S.progress=label
 const node=$('#progress-label')
 if(node)node.textContent=label
 const text=$('#task-info')
 if(text)text.textContent=label
}
export function task(name,payload,background=false){
 const w=name==='cad'?new Worker('/ui/cad-worker.js'):new Worker('/ui/task-worker.mjs',{type:'module'})
 return new Promise((resolve,reject)=>{
  const finish=()=>{
   if(running?.worker===w)running=null
   w.terminate()
  }
  const fail=msg=>{finish();reject(Error(msg))}
  if(!background)running={worker:w,abort:()=>fail(lx('Abgebrochen'))}
  let startLabel=S.progress
  w.onerror=e=>fail(e.message||lx('Die Berechnung konnte nicht geladen werden.'))
  w.onmessage=({data})=>{
   if(data.percent!=null){
    if(!background&&current)progress(startLabel+' · '+Math.round(data.percent*100)+' %')
    return
   }
   if(data.error)return fail(data.error)
   finish();resolve(data.result)
  }
  w.postMessage({name,payload})
 })
}
export async function working(label,fn){
 if(current)throw Error(lx('Eine andere Berechnung läuft.'))
 current={abort:false}
 S.working=true;S.progress=label
 document.body.classList.add('working');plates();dock()
 const check=()=>{if(current?.abort)throw Error(lx('Abgebrochen'))}
 try{
  const out=await fn(check)
  check();return out
 }finally{
  S.working=false;S.progress='';current=null;running=null
  document.body.classList.remove('working');plates();dock()
 }
}
export function registerTasks(){
 use({abortWork:async()=>{
  if(!current)return
  current.abort=true
  running?.abort()
  await api.cancel()
 }})
 api.onProgress(s=>{if(current)progress(lx(s))})
}
