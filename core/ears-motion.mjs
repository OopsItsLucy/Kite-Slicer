import {parseMotion} from './motion.mjs'
import {readLayer,deposition} from './braces-motion.mjs'
import {pathArea} from './ears-raster.mjs'
import {earSettings,cut} from './ears-shape.mjs'

const length=lines=>lines.reduce((sum,s)=>sum+s.length,0)
const wall=s=>s.role===1||s.role===2||s.role===3
const relevant=r=>deposition(r)||r>=10&&r<=13
export function packPaths(lines){
 const paths=new Float32Array(lines.length*7)
 for(let i=0,k=0;i<lines.length;i++,k+=7){
  const s=lines[i]
  paths[k]=s.x;paths[k+1]=s.y;paths[k+2]=s.X;paths[k+3]=s.Y
  paths[k+4]=s.width;paths[k+5]=s.role;paths[k+6]=s.tool
 }
 return paths
}

export function firstMotion(source,preferences){
 const settings=earSettings(preferences),{first,line}=settings
 const m=typeof source==='string'?parseMotion(source):source
 if(!m?.layers?.length||!m?.segments||m.segments>3000000||m.layers[0].end-m.layers[0].start>150000)
  throw Error('Keine geeigneten Anfangsbahnen. Kleinere Druckplatte für den Probeschnitt wählen.')
 if(!Number.isFinite(m.layers[0].z)||Math.abs(m.layers[0].z-first)>.004)
  throw Error('Die Höhe der ersten Schicht weicht vom eingestellten Wert ab.')
 const lines=readLayer(m,0,relevant)
 const body=lines.filter(s=>deposition(s.role)),pads=lines.filter(s=>s.role===12)
 const walls=body.filter(wall),obstacles=lines.filter(s=>!deposition(s.role))
 if(!walls.length||!Number.isFinite(m.stats.total)||!Number.isFinite(m.stats.seconds))
  throw Error('Außenwand, Material oder Zeit der ersten Schicht fehlen.')
 if(lines.some(s=>!(s.width>=.02&&s.width<=8)||Math.abs(s.height-first)>.01||
    Math.abs(s.z-first)>.012||Math.abs(s.Z-first)>.012))
  throw Error('Breite oder Höhe der tatsächlichen Startbahnen lässt sich nicht zuverlässig bestätigen.')
 const next=readLayer(m,1,relevant)
 const shape=pathArea(body.concat(pads),line)
 const summary={
  grams:m.stats.total,seconds:m.stats.seconds,layers:m.layers.length,filament:m.stats.used,
  body:cut(length(body)),adhesion:cut(length(pads)),length:cut(length(body)+length(pads)),
  footprint:cut(shape.area),step:cut(shape.step),first:cut(m.layers[0].z)
 }
 return {settings,lines,body,walls,pads,obstacles,next,summary}
}
export function motionView(motion){
 return {paths:packPaths(motion.lines),summary:motion.summary}
}
export function baselineLayout(layout,reference){
 return {...layout,walls:packPaths(reference.walls),obstacles:packPaths(reference.obstacles)}
}
