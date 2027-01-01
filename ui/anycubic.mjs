import {api,S,call,$} from './base.mjs'
import {lx} from './language.mjs'
import {cloudModel} from '../core/anycubic-cloud.mjs'

export function canShare(p) {
 return !!(p?.token&&!p.external&&!p.queued&&!p.hardware&&cloudModel(p.id)&&p.tools?.length===1)
}
export async function shareCloud(){
 const p=S.view==='preview'?S.preview:S.previews.get(S.plate.id)
 if(!canShare(p)||p.plate!==S.plate.id||p.token!==S.previews.get(S.plate.id)?.token)
  throw Error(lx('Bitte die aktuelle Druckplatte neu slicen.'))
 const result=await api.anycubicCloud({profile:p.id,token:p.token,name:p.name||S.name})
 if(result?.go==='usb'&&p.token===S.previews.get(S.plate?.id)?.token)return call('printMedia')
 return result
}
export async function openCloud(profile) {
 const editor=$('dialog.device-editor[open]')
 const p=S.previews.get(S.plate?.id)
 const context=editor?'editor':p?.id===profile&&canShare(p)?'preview':'prepare'
 const result=await api.anycubicCloud({profile,context})
 if(!result?.go)return result
 if(editor){
  $('button[type=submit]',editor)?.focus()
  return result
 }
 if(result.go==='preview'&&p===S.previews.get(S.plate?.id))return call('navigate','preview')
 if(S.meta.id!==profile){
  const d=S.devices.find(x=>x.profile===profile&&!x.variant&&x.id===S.config.device)||
   S.devices.find(x=>x.profile===profile&&!x.variant)
  if(d)return call('useDeviceProfile',d.id)
 }
 return call('navigate','prepare')
}
