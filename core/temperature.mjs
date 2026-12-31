// Typed layer events. A project can describe a temperature, never supply a command.
export function thermalLimits(meta,material){
 const low=Math.max(150,Math.ceil(+material?.low||0))
 const high=Math.min(260,Math.floor(+material?.high||0),meta?.maxTemp>0?meta.maxTemp:260)
 const ok=+material?.low>0&&high>=low&&meta?.nozzles?.length===1&&/^(klipper|marlin|marlin2|reprapfirmware)$/i.test(meta?.firmware)
 return {low,high,ok}
}
export function thermalSteps(job,ctx){
 const events=job.events||[],steps=events.filter(x=>x.type==='temp')
 if(!steps.length)return []
 const {e,a}=ctx,parts=job.models.filter(x=>!x.role||x.role==='part')
 const slot=parts[0]?.slot||1
 const first=slot-1,{low,high,ok}=thermalLimits(e,{low:a.nozzle_temperature_range_low?.[first],high:a.nozzle_temperature_range_high?.[first]})
 if(!ok)throw Error('Temperaturstufen brauchen ein unterstütztes Einzelhotend und einen bekannten Materialbereich.')
 if(steps.length>70||steps.some((ev,i)=>!Number.isFinite(ev.z)||ev.z<Math.max(.1,2*Number(a.initial_layer_print_height||.2))||i&&ev.z<=steps[i-1].z))throw Error('Temperaturstufen in aufsteigender Höhe nach den ersten Schichten setzen.')
 if(a.print_sequence==='by object')throw Error('Für Temperaturstufen schichtweise drucken.')
 if(events.some(x=>x.type==='tool')||parts.some(x=>(x.slot||1)!==slot||Object.keys(x.paint?.color||{}).length||Object.keys(x.paint?.detail?.color||{}).length))throw Error('Für Temperaturstufen genau ein Filament verwenden und Farbwechsel entfernen.')
 const changes=['support_filament','support_interface_filament','wall_filament','sparse_infill_filament','solid_infill_filament','top_surface_filament_id','inner_wall_filament_id','bottom_surface_filament_id']
 if(changes.some(k=>+a[k]>0&&+a[k]!==slot))throw Error('Zusätzliche Filamente im Prozess bei Temperaturstufen abwählen.')
 return steps.map((ev,i)=>{
  if(!Number.isInteger(ev.temp)||ev.temp<low||ev.temp>high)throw Error('Temperaturstufe für Platz '+slot+' außerhalb von '+low+' bis '+high+' °C.')
  return {z:ev.z,temp:ev.temp,slot,line:'M104 S'+ev.temp+' ; Slicer temperature '+(i+1)}
 })
}
export function verifyTemperatures(code,steps){
 if(!steps.length)return
 const actual=[...code.matchAll(/^M104 S(\d+) ; Slicer temperature (\d+)\s*$/gm)]
 if(actual.length!==steps.length||actual.some(([_,s,i],idx)=>+s!==steps[idx].temp||+i!==idx+1))throw Error('Temperaturstufen unvollständig. Höhe, Modell und Druckprofil prüfen.')
}
