import {lineWidth} from './overhang.mjs'
import {braceSettings} from './braces-settings.mjs'
export * from './braces-settings.mjs'

// The engine's 2.2 M ceiling also includes generated support trees.
export const maxBraceTriangles=2_000_000
export function checkBraceBudget(count){
 if(!Number.isSafeInteger(count)||count<=0)throw Error('Ungültige Modellgeometrie.')
 if(count>maxBraceTriangles)throw Error('Für Abreißstützen höchstens 2.000.000 Dreiecke auswählen. Wähle einzelne Teile oder vereinfache das Netz.')
}

export function profileBraces(meta,process){
 const nozzle=Number(meta.nozzle),line=lineWidth(process,nozzle)
 const layer=Number(process.layer_height)||Math.min(nozzle*.5,.2)
 const first=Number(process.initial_layer_print_height)||layer
 return braceSettings({nozzle,line,layer,first})
}
