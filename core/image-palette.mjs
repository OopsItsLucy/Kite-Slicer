// Deterministic colour reduction for local RGBA artwork. 5-bit buckets bound
// the number of distance calculations without reducing the palette to a cube.
const linear=Array.from({length:256},(_,i)=>i<=10?i/3294.6:((i/255+.055)/1.055)**2.4)
export function toLab(r,g,b){
 const R=linear[Math.round(r)],G=linear[Math.round(g)],B=linear[Math.round(b)]
 const l=Math.cbrt(.4122214708*R+.5363325363*G+.0514459929*B)
 const m=Math.cbrt(.2119034982*R+.6806995451*G+.1073969566*B)
 const s=Math.cbrt(.0883024619*R+.2817188376*G+.6299787005*B)
 return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s]
}
const distance=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2
const toHex=v=>Math.round(v).toString(16).padStart(2,'0')
function key(data,i){return ((data[i]>>3)<<10)|((data[i+1]>>3)<<5)|(data[i+2]>>3)}
export function rgb(hex){
 if(!/^#[0-9a-f]{6}$/i.test(hex))throw Error('Ungültige Filamentfarbe.')
 const n=Number.parseInt(hex.slice(1),16)
 return [n>>16,(n>>8)&255,n&255]
}

export function reduceImage({data,width,height},{limit=4,alpha=128}={}){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>4000000||data?.length!==4*width*height)throw Error('Bildabmessungen prüfen.')
 if(!Number.isInteger(limit)||limit<1||limit>12||!Number.isInteger(alpha)||alpha<1||alpha>255)throw Error('Farbanzahl oder Transparenz prüfen.')
 const bins=new Map()
 let opaque=0
 for(let i=0;i<data.length;i+=4){
  if(data[i+3]<alpha)continue
  const k=key(data,i)
  let bin=bins.get(k)
  if(!bin)bins.set(k,bin={r:0,g:0,b:0,n:0,tag:-1})
  bin.r+=data[i];bin.g+=data[i+1];bin.b+=data[i+2]
  bin.n++;opaque++
 }
 if(!opaque)throw Error('Kein Bildpunkt liegt über der Deckkraftgrenze.')
 const items=[...bins.values()].sort((a,b)=>b.n-a.n)
 for(const item of items)item.lab=toLab(item.r/item.n,item.g/item.n,item.b/item.n)
 const centers=[items[0].lab]
 function nearest(lab){
  let cost=Infinity,k=0
  for(let j=0;j<centers.length;j++){
   const d=distance(lab,centers[j])
   if(d<cost){k=j;cost=d}
  }
  return {k,cost}
 }
 while(centers.length<Math.min(limit,items.length)){
  let best=0,choice
  for(const item of items){
   const {cost}=nearest(item.lab)
   // Near-identical antialias shades do not need an extra filament.
   const score=cost>.0004?cost*Math.sqrt(item.n):0
   if(score>best){choice=item.lab;best=score}
  }
  if(!choice)break
  centers.push(choice)
 }
 let groups
 for(let i=0;i<12;i++){
  groups=centers.map((_,j)=>({j,r:0,g:0,b:0,n:0}))
  let changed=false
  for(const item of items){
   const {k}=nearest(item.lab),group=groups[k]
   if(item.tag!==k){changed=true;item.tag=k}
   group.r+=item.r;group.g+=item.g;group.b+=item.b;group.n+=item.n
  }
  if(!changed)break
  for(const {j,r,g,b,n} of groups)if(n)centers[j]=toLab(r/n,g/n,b/n)
 }
 const palette=groups.filter(g=>g.n).sort((a,b)=>b.n-a.n).map(({j,n,r,g,b})=>({
  index:j,count:n,share:n/opaque,color:'#'+toHex(r/n)+toHex(g/n)+toHex(b/n)
 }))
 const ids=new Uint8Array(centers.length)
 palette.forEach(({index},i)=>ids[index]=i)
 const indices=new Uint8Array(width*height).fill(255)
 const border=new Uint32Array(palette.length)
 for(let i=0;i<indices.length;i++){
  if(data[i*4+3]<alpha)continue
  const n=ids[bins.get(key(data,i*4)).tag]
  indices[i]=n
  if(i<width||i>=indices.length-width||i%width===0||i%width===width-1)border[n]++
 }
 const edge=Math.max(...border)
 return {width,height,indices,palette,opaque,border:edge?border.indexOf(edge):null}
}

// Use each active filament at most once when there are enough slots. This
// gives distinct motif colours an editable starting assignment even when two
// would otherwise be matched to the same spool. Slots are one-based.
export function matchPalette(palette,slots){
 if(!palette.length||!slots.length||palette.length>12||slots.length>32)throw Error('Farbpalette prüfen.')
 const inks=slots.map(c=>toLab(...rgb(c)))
 const costs=palette.map(p=>{
  const lab=toLab(...rgb(p.color))
  return inks.map(ink=>distance(lab,ink)*Math.sqrt(p.share||1))
 })
 if(palette.length>slots.length)return costs.map(row=>row.indexOf(Math.min(...row))+1)
 const count=1<<palette.length,states=Array(count)
 states[0]={cost:0,slots:[]}
 for(let i=0;i<slots.length;i++){
  // Descending masks prevent the same candidate slot being used twice.
  for(let mask=count-1;mask>=0;mask--){
   const state=states[mask]
   if(!state)continue
   for(let j=0;j<palette.length;j++){
    if(mask&(1<<j))continue
    const next=mask|(1<<j),cost=state.cost+costs[j][i]
    if(states[next]&&states[next].cost<=cost)continue
    const path=state.slots.slice();path[j]=i+1
    states[next]={cost,slots:path}
   }
  }
 }
 return states[count-1].slots
}
