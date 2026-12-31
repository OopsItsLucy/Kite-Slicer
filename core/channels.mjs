// Matrix entries store volume (mm³) before the per-process multiplier.
// Row = departing material, column = incoming material. Diagonal always zero.
export function defaultMatrix(colors){
 const tone=hex=>{
  if(!/^#[0-9a-f]{6}$/i.test(hex))throw Error('Farbwert für die Spülmatrix prüfen.')
  const [r,g,b]=hex.slice(1).match(/../g).map(x=>parseInt(x,16))
  return .2126*r+.7152*g+.0722*b
 }
 const l=colors.map(tone)
 return l.flatMap((v,i)=>l.map((w,j)=>i===j?0:Math.round(480+1.6*Math.max(0,w-v))))
}
export function growMatrix(previous,colors,source=null,profile=null){
 const n=colors.length,old=Math.sqrt(previous?.length||0)
 if(n===1)return null
 if(!Number.isInteger(old)||old>32||n>32)throw Error('Spülmatrix und Anzahl der Plätze stimmen nicht überein.')
 const fallback=profile?.length===n*n?profile:defaultMatrix(colors)
 const original=index=>source?source[index]:index+1
 if(!old&&profile?.length!==n*n)return null
 const out=[]
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){
  const from=original(i),to=original(j)
  const prior=from>0&&to>0&&from<=old&&to<=old?previous[(from-1)*old+to-1]:null
  out.push(i===j?0:prior??fallback[i*n+j])
 }
 return out
}
export function placeMap(slots,oldCount){
 if(!Number.isInteger(oldCount)||oldCount<1||oldCount>32||!slots.length||slots.length>32)throw Error('Anzahl der Filamentplätze prüfen.')
 const map=new Map()
 for(const [index,slot] of slots.entries()){
  if(slot===0)continue
  if(!Number.isInteger(slot)||slot<1||slot>oldCount||map.has(slot))throw Error('Doppelte oder ungültige Zuordnung.')
  map.set(slot,index+1)
 }
 return {map,redirect:k=>k>0?map.get(k)||1:k,missing:Array.from({length:oldCount},(_,i)=>i+1).filter(k=>!map.has(k))}
}
export function purgeEstimate(matrix,events,tools,factor=1){
 const n=tools.length
 let changes=0,volume=0,mass=0,cost=0
 const pairs=new Map()
 for(let ev of events||[]){
  if(ev.type!=='tool'||ev.from==null||ev.from===ev.tool||ev.from<0||ev.from>=n||ev.tool<0||ev.tool>=n)continue
  const i=ev.from*n+ev.tool
  const v=matrix[i]*factor
  const g=v*(Number(tools[ev.tool].density)||1.24)/1000
  changes++;volume+=v;mass+=g
  cost+=g*(Number(tools[ev.tool].price)||0)/1000
  pairs.set(i,(pairs.get(i)||0)+1)
 }
 return {volume,mass,cost,changes,pairs}
}
