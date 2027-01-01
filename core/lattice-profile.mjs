import {lineWidth} from './overhang.mjs'
import {rad} from './precision-math.mjs'

const between=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b
const up=n=>Math.ceil(n*10-1e-8)/10
export const latticeLimit=320
export function latticeSettings(values={}){
 const nozzle=Number(values.nozzle??.4)
 const line=Number(values.line??nozzle*1.05)
 const layer=Number(values.layer??.2),first=Number(values.first??layer)
 if(!between(nozzle,.1,1.6)||!between(line,.08,2.6)||!between(layer,.025,1.3)||!between(first,.025,1.6)||
   !between(layer/line,.065,.91)||first>line*1.2)
  throw Error('Für den Leichtbau Düse, Linienbreite und feste Schichthöhe prüfen.')
 return {nozzle,line,layer,first}
}
export function profileLattice(machine,process){
 const nozzle=Number(machine.nozzle)
 const layer=+process.layer_height||Math.min(nozzle*.5,.2)
 return latticeSettings({nozzle,line:lineWidth(process,nozzle),layer,first:+process.initial_layer_print_height||layer})
}
// Hold slicing parameters affecting the opening fixed for both sides of
// the comparison. Infill, perimeter count, speed and material are inherited.
export function latticeProcess(values){
 const {first,layer,line}=latticeSettings(values)
 return {
  layer_height:String(layer),initial_layer_print_height:String(first),outer_wall_line_width:String(line),
  print_sequence:'by layer',spiral_mode:'0',raft_layers:'0',brim_type:'no_brim',brim_width:'0',skirt_loops:'0',
  enable_support:'0',thick_bridges:'0',make_overhang_printable:'0',xy_hole_compensation:'0',
  xy_contour_compensation:'0',elefant_foot_compensation:'0',fuzzy_skin:'none',slice_closing_radius:'0.02'
 }
}
export function latticeBounds(settings,standing){
 const {line,layer}=latticeSettings(settings)
 // For a standing roof adjacent layers should cover at least half the
 // previous line. Angle is measured from the horizontal in the wall.
 return {
  width:up(Math.max(2.5,line*7)),side:up(Math.max(.8,line*1.8)),
  web:up(Math.max(.75,line*2.7)),rim:up(Math.max(1,line*3)),
  roof:standing?Math.max(45,Math.ceil(Math.atan(2*layer/line)/rad)):20
 }
}
export function latticeDefaults(settings=latticeSettings(),standing=true,preset='balanced'){
 const low=latticeBounds(settings,standing)
 const {line}=settings
 const house=preset==='house'
 const small=preset==='fine',strong=preset==='strong'
 const width=up(Math.max(low.width,small?6.6:strong?9:house?11:10,line*(small?12:19)))
 return {kind:house?'house':'hex',width,
  side:up(Math.max(low.side,house?width*.55:standing?width*.29:width/Math.sqrt(3))),
  web:up(Math.max(low.web,strong?2.8:small?1.3:1.6,line*(strong?6:small?3:3.5))),
  rim:up(Math.max(low.rim,strong?3.5:2,line*4)),
  roof:Math.max(low.roof,standing?50:30),shiftX:0,shiftY:0,turn:0}
}
export function rotateLattice(x,y,degrees){
 const t=degrees*rad,c=Math.cos(t),s=Math.sin(t)
 return [x*c-y*s,x*s+y*c]
}
export function latticeGrid(params,settings,standing){
 const {kind,width,side,web,rim,roof,shiftX,shiftY,turn=0}=params
 const min=latticeBounds(settings,standing)
 if(!['hex','house'].includes(kind))throw Error('Eine Wabe oder ein Fünfeck wählen.')
 if(!between(width,min.width,65)||!between(side,min.side,80))
  throw Error('Zellbreite und gerade Seitenlänge prüfen.')
 if(!between(web,min.web,35)||!between(rim,min.rim,65))throw Error('Stegbreite oder Randabstand außerhalb des Bereichs.')
 if(!between(roof,min.roof,70))throw Error('Die Dachneigung muss mindestens '+min.roof+'° betragen.')
 if(!between(shiftX,-100,100)||!between(shiftY,-100,100))throw Error('Rasterversatz prüfen.')
 if(!between(turn,-180,180)||standing&&turn!==0)throw Error('Nur flach liegende Raster lassen sich in der Fläche drehen.')
 const a=width/2,b=side/2,tan=Math.tan(roof*rad),rise=a*tan
 const hex=kind==='hex'
 const outline=hex?[[-a,-b],[0,-b-rise],[a,-b],[a,b],[0,b+rise],[-a,b]]:
  [[-a,-b],[a,-b],[a,b],[0,b+rise],[-a,b]]
 const dx=width+web
 // Orthogonal distance from a sloped roof to the next row must equal
 // the specified web, not the larger vertical height of the gap.
 const dy=side+rise+(hex?web*(1/Math.cos(roof*rad)-tan/2):web)
 return {kind,width,side,web,rim,roof,shiftX,shiftY,turn,a,b,tan,rise,dx,dy,
  low:hex?-b-rise:-b,high:b+rise,outline,area:width*(side+rise*(hex?1:.5)),
  overlap:standing?1-settings.layer/(tan*settings.line):null}
}
export function latticeRequest(settings=latticeSettings(),standing=true){
 return {params:latticeDefaults(settings,standing),window:null,guards:[],omitted:[]}
}
