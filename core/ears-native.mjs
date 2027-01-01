// Both embedded readers associate points with the one-based assembly order.
// A single mesh is recentered on import. Multi-volume assemblies keep world
// coordinates in their parts. The build-item offset is applied by the reader.
import {placedEars} from './ears-record.mjs'
import {cut,earShape,earLimit} from './ears-shape.mjs'
import {sectionSegments,atRim,earOnBed,mutualCollision} from './ears-safety.mjs'

const mismatch=()=>Error('Das Profil der ersten Schicht passt nicht zu den Haftohren. Unter „Haftohren setzen“ mit dem aktuellen Profil neu prüfen.')
function checkProfile(profile,settings,machine){
 const {first,line,nozzle}=profile
 if(!(Math.abs(nozzle-machine.nozzle)<=.001&&Math.abs(+settings.initial_layer_print_height-first)<=.0005&&
      Math.abs(+settings.initial_layer_line_width-line)<=.001)||
    ['brim_object_gap','raft_layers','skirt_loops','spiral_mode','elefant_foot_compensation',
     'xy_contour_compensation','xy_hole_compensation'].some(k=>+settings[k])||
    settings.brim_type!=='no_brim'||settings.print_sequence!=='by layer'||
    !['none','disabled_fuzzy'].includes(settings.fuzzy_skin))throw mismatch()
}
export function applyEars(doc,parts,idx,overrides,ctx){
 if(!parts.some(p=>p.ears))return
 const {e,a,n}=ctx
 if(!Number.isSafeInteger(idx)||idx<1||parts.some(p=>p.role&&p.role!=='part'))
  throw Error('Haftohren nur an geschlossenen Druckteilen verwenden.')
 const values={...a,...overrides}
 const marked=parts.filter(p=>p.ears).map(p=>placedEars(p.points,p.ears))
 const count=marked.reduce((sum,m)=>sum+m.points.length,0)
 if(count>earLimit)throw Error('Zu viele Haftohren an einem Objekt.')
 const original=parts.filter(p=>p.ears?.type!=='geometry')
 const section=original.map(m=>sectionSegments(m.points,marked[0].profile.first/2))
 const native=[],seen=[]
 for(const m of marked){
  checkProfile(m.profile,values,e)
  for(const p of m.points){
   if(!atRim(p,section,m.profile.line))throw Error('Ein Haftohr sitzt nicht mehr auf der Außenkante. Unter „Haftohren setzen“ neu platzieren.')
   const s=earShape(p)
   const gap=m.profile.line*.6
   earOnBed(s,e,n,gap)
   if(seen.some(a=>mutualCollision(a,s,gap)))throw Error('Zwei Haftohren kollidieren. Abstände neu prüfen.')
   seen.push(s)
   if(m.type==='native'){
    if(!['cp','orca'].includes(e.engine))throw Error('Für dieses Profil Haftscheiben als Geometrie anlegen.')
    const b=parts.length===1?m.bounds:null
    // Keep Z just below the bed, including after the native float conversion.
    native.push(cut(s.cx-(b?.x||0)),cut(s.cy-(b?.y||0)),cut(-.003-(b?.z||0)),p.r)
   }
  }
 }
 if(native.length){
  overrides.brim_type='painted'
  doc.earRows??=[]
  doc.earRows.push('object_id='+idx+'|'+native.join(' '))
 }
 return seen
}
export function writeEars(doc,files){
 if(!doc.earRows?.length)return
 files['Metadata/brim_ear_points.txt']=new TextEncoder().encode('brim_points_format_version=0\n'+doc.earRows.join('\n')+'\n')
}
