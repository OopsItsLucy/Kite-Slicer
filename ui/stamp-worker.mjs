import {designArt,markSolid} from '../core/stamp.mjs'
import {readFont,textArtwork,withCaption} from '../core/artwork.mjs'
import {typeface} from './fonts.mjs'
let source
self.onmessage=async({data})=>{
 const {id,design,base,opts,place,entries}=data
 if(data.source!==undefined)source=data.source
 let index=0
 try{
  if(!Array.isArray(entries)||!entries.length||entries.length>48)throw Error('Bis zu 48 Schilder auf einmal erstellen.')
  const face=design.kind!=='text'?null:design.custom?await readFont(design.custom):await typeface(design.font)
  const list=[],buffers=[]
  let total=0
  for(const [i,message] of entries.entries()){
   index=i
   if(entries.length>1)postMessage({id,progress:i+1,total:entries.length})
   let art=face?textArtwork(face,message,design):await designArt({...design,message})
   if(design.kind==='qr'&&design.captions?.[i])art=withCaption(art,await typeface('inter_extrabold'),design.captions[i])
   const config={...opts}
   if(base&&opts.fit){
    const ratio=art.box.h/art.box.w*(art.kind==='qr'?1:opts.stretch)
    const reserved=base.holes==='none'?0:(base.holes==='pair'?2:1)*(base.dia+Math.max(3,base.r*.55))
    const a=opts.angle*Math.PI/180
    const c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a))
    const width=base.w-3-reserved-2*(Math.abs(opts.dx)+Math.max(0,opts.weight))
    const height=base.h-3-2*(Math.abs(opts.dy)+Math.max(0,opts.weight))
    config.width=Math.min(config.width,width/(c+ratio*s),height/(s+c*ratio))
    if(config.width<.8)throw Error('Zu wenig Platz für das Motiv. Maße und Versatz prüfen.')
   }
   const result=await markSolid({source,art,place,opts:config,base})
   for(const p of result.parts){total+=p.length;buffers.push(p.buffer)}
   if(total>18e6)throw Error('Die Serie überschreitet zwei Millionen Dreiecke. Weniger Schilder auf einmal anlegen.')
   list.push(result)
  }
  postMessage({id,list},buffers)
 }catch(e){postMessage({id,error:(entries?.length>1?'Zeile '+(index+1)+' · ':'')+(e?.message||'Motiv konnte nicht berechnet werden.')})}
}
