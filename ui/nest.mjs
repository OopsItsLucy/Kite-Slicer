import {use} from './base.mjs'

export function registerNest(){
 use({nest:async()=>{const {optimizePlates}=await import('./nest-dialog.mjs');return optimizePlates()}})
}
