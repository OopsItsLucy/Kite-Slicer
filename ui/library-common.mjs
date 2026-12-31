import {api, $, h, ic, fmt, date, modal, confirmFoot, err, toast} from './base.mjs'

export const request = (op, values={}) => api.library({op, ...values})
export const titleFor = {selection:'Bauteile',plate:'Druckplatte',project:'Projekt'}
export const iconFor = {selection:'box',plate:'layers-3',project:'folder'}
export const button = (action, label, icon, cls='outline', attrs='') =>
 '<button type="button" class="btn '+cls+'" data-lib="'+action+'" '+attrs+'>'+ic(icon,16)+h(label)+'</button>'
export const iconButton = (action, label, icon, cls='', attrs='') =>
 '<button type="button" class="ib '+cls+'" data-lib="'+action+'" aria-label="'+h(label)+'" title="'+h(label)+'" '+attrs+'>'+ic(icon,17)+'</button>'
export const count = (n, one, many) => fmt(n,0)+' '+(n===1?one:many)
export const printerName = value => String(value||'').replace(/\s+\d+(?:[.,]\d+)?\s*(?:mm\s*)?nozzle\b.*$/i,'').replace(/_+/g,' ')
export const dimensions = d => d?.length ? d.map(x=>fmt(x,2)).join(' × ')+' mm' : 'Leere Platte'
export function size(bytes) {
 if (bytes < 1024) return fmt(bytes,0)+' B'
 if (bytes < 1024**2) return fmt(bytes/1024,1)+' KB'
 if (bytes < 1024**3) return fmt(bytes/1024**2,1)+' MB'
 return fmt(bytes/1024**3,2)+' GB'
}
export const when = value => value ? date(value,true) : 'Ohne Datum'
export const picture = bytes => URL.createObjectURL(new Blob([bytes],{type:'image/png'}))
export const fail = e => toast(err(e),'error')
export const notice = (body, icon='info', cls='') =>
 '<div class="lib-notice '+cls+'">'+ic(icon,16)+'<div>'+body+'</div></div>'

// The parent library remains mounted while a form is open. The caller only
// updates its list after a successful operation.
export function formDialog({title,subtitle='',icon='library',body,cls='',width=560,submit,label='Speichern',action='check',init,close,foot='',danger=false}) {
 return new Promise((resolve,reject)=>{
  let result=null, d
  try {
   d=modal({title,subtitle,icon,width,cls:'library-form '+cls,body,
    foot:foot+'<span class="grow"></span>'+confirmFoot(label,action,danger?'danger':'primary'),
    onClose:()=>{close?.(d,result);resolve(result)},
    submit:async(data,dialog)=>{
     const go=$('button[type=submit]',dialog)
     go.disabled=true
     try {
      const current=await submit(data,dialog)
      if (current===false) return false
      result=current
     } finally {go.disabled=false}
    }
   })
   d.addEventListener('cancel',e=>{if(d.busy)e.preventDefault()})
   d.addEventListener('click',e=>{
    if(d.busy&&(e.target===d||e.target.closest?.('[data-a=dismiss]'))){e.preventDefault();e.stopImmediatePropagation()}
   },true)
   init?.(d)
  } catch(e) {d?.close();reject(e)}
 })
}
