import {api,S} from './base.mjs'
import {lx} from './language.mjs'
import {cloudModel} from '../core/anycubic-cloud.mjs'

export function canShare(p) {
 return !!(p?.token&&!p.external&&!p.queued&&!p.hardware&&cloudModel(p.id)&&p.tools?.length===1)
}
export function shareCloud(){
 const p=S.view==='preview'?S.preview:S.previews.get(S.plate.id)
 if(!canShare(p)||p.plate!==S.plate.id||p.token!==S.previews.get(S.plate.id)?.token)
  throw Error(lx('Bitte die aktuelle Druckplatte neu slicen.'))
 return api.anycubicCloud({profile:p.id,token:p.token,name:p.name||S.name})
}
export function openCloud(profile) {
 return api.anycubicCloud({profile})
}
