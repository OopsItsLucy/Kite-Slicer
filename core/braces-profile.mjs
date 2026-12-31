import {lineWidth} from './overhang.mjs'
import {braceSettings} from './braces-settings.mjs'
export * from './braces-settings.mjs'

export function profileBraces(meta,process){
 const nozzle=Number(meta.nozzle),line=lineWidth(process,nozzle)
 const layer=Number(process.layer_height)||Math.min(nozzle*.5,.2)
 const first=Number(process.initial_layer_print_height)||layer
 return braceSettings({nozzle,line,layer,first})
}
