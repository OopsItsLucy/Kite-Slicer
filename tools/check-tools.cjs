'use strict'
// A catalog-wide second-tool probe. Two geometrically equal blocks must be
// routed to the slots requested by the user. Commands are only read locally.
const fs=require('node:fs')
const path=require('node:path')
const {init}=require('../core/catalog.cjs')
const {reviewQueued}=require('../core/output-review.cjs')
const {slice}=require('../core/native.cjs')
const {cube}=require('./matrix.cjs')
const {STRIDE,attr,parseMotion}=require('../core/motion.mjs')
const {defaultMatrix}=require('../core/channels.mjs')

const {abs}=Math
function sides(parsed,ctx,models){
 const rows=models.map(({slot})=>({slot,vals:[],wrong:new Set()}))
 const {e,a}=ctx
 for(const p of parsed.chunks)for(let k=0;k<p.length;k+=STRIDE){
  if(p[k+attr.role]!==1||p[k+attr.Z]<=(+a.initial_layer_print_height||.1)+.01)continue
  if(Math.hypot(p[k]-p[k+attr.X],p[k+1]-p[k+attr.Y])<3)continue
  const tool=p[k+attr.tool]
  const [offsetX,offsetY]=String(a.extruder_offset?.[tool]||a.extruder_offset?.[0]||'0x0').split(/x/i).map(Number)
  const x=(p[k]+p[k+attr.X])/2+offsetX,y=(p[k+1]+p[k+attr.Y])/2+offsetY
  const idx=models.findIndex(m=>abs(m.midX-x)<=7.2&&abs(m.midY-y)<=7.2)
  if(idx<0)continue
  const row=rows[idx]
  if(row.slot!==tool+1)row.wrong.add(tool+1)
  row.vals.push(p[k+attr.flow]/p[k+attr.speed])
 }
 return rows.map(({slot,vals,wrong})=>{
  if(wrong.size)throw Error('Auf Platz '+slot+' auch Werkzeug '+[...wrong].join(', '))
  if(vals.length<3)throw Error('Zu wenige Wandbahnen für Platz '+slot+' ('+vals.length+')')
  return vals.sort((a,b)=>a-b)[vals.length>>1]
 })
}
const field=(code,key)=>code.match(new RegExp('^; '+key+' = (.+)','m'))?.[1]?.trim()
function summary(out,models){
 const {ctx,code,parsed}=out
 const {n,a,e}=ctx
 const expected=models.map(m=>m.slot-1)
 const {stats}=parsed
 const used=stats.used.slice().sort((x,y)=>x-y)
 if(expected.some(i=>!used.includes(i)))throw Error('Werkzeug fehlt. Erkannt wurden '+used.map(x=>x+1).join(', '))
 if(e.engine==='orca'){
  const index=field(code,'filament_self_index')
  if(index!==a.filament_self_index.join(','))throw Error('Spalten '+index)
  if(e.nozzles.length>1){
   const map=field(code,'filament_map'),mode=field(code,'filament_map_mode')
   if(mode!=='Manual'||map!==a.filament_map.join(','))throw Error('Werkzeugzuordnung '+mode+' '+map)
  }
 }
 const flow=sides(parsed,ctx,models)
 const ratio=flow[1]/flow[0]
 if(!Number.isFinite(ratio)||abs(ratio-1.05)>.008)throw Error('Flussverhältnis '+ratio.toFixed(5)+' statt 1,05')
 return {tools:used.length,layers:parsed.layers.length,changes:stats.changes,ratio:+ratio.toFixed(5)}
}
async function probe(catalog,id,n){
 const {e,m,preset}=catalog.get(id)
 if(e.tandem){
  const out=await slice(catalog,{id,models:[cube(e)]},{background:true,timeout:60000})
  const {stats:s,layers}=out.parsed||parseMotion(out.code,{geometry:false})
  if(e.cap!==1||s.tandem!==e.tandem||s.grams.length!==2||s.total!==2*s.grams[0]||!(s.total>0)||s.changes)throw Error('Kopplung der Druckköpfe nicht bestätigt.')
  return {tools:2,layers:layers.length,changes:0,tandem:s.tandem,grams:s.total}
 }
 const q=preset('process',e.proc),h=Math.max(.6,(parseFloat(q.initial_layer_print_height)||.2)+3*(parseFloat(q.layer_height)||.2))
 const colors=Array.from({length:n},(_,i)=>i===n-1?'#8D373A':'#373798')
 const tools=colors.map((color,i)=>({color,material:e.fil,overrides:{flow:i===n-1?1.05:1}}))
 const midY=e.purgeToTower?e.minY+e.D*.26:e.cy
 const models=[1,n].map((slot,i)=>{
  const midX=e.cx+(i?15:-15)
  return {...cube(e,{slot,w:14,h,x:midX,y:midY}),name:'Probe '+slot,midX,midY}
 })
 const job={id,tools,models,autoTower:true,matrix:defaultMatrix(colors),settings:{wall_loops:2,brim_type:'no_brim',skirt_loops:0,print_sequence:'by layer'}}
 const out=await slice(catalog,job,{geometry:true,background:true,timeout:60000})
 const check=reviewQueued(out.code,e)
 if(check.issue||check.slots!==n)throw Error('Warteschlange · '+(check.issue||check.slots+' statt '+n+' Plätze'))
 return summary(out,models)
}
async function main(){
 const catalog=init({base:path.join(__dirname,'..','test','stock-only')}),args=process.argv.slice(2)
 const filter=args.find(k=>!k.startsWith('--'))
 const dir=path.resolve(process.env.SLICER_REPORT||'report')
 fs.mkdirSync(dir,{recursive:true})
 const out=path.join(dir,'tools.json'),results={}
 const matches=catalog.catalog.filter(x=>(x.cap>1||catalog.get(x.id).e.tandem)&&!x.block&&!x.personal&&(!filter||new RegExp(filter,'i').test(x.id)))
 const queue=matches.map(x=>({id:x.id,n:x.cap===1?1:2}))
 if(args.includes('--extended'))for(let item of matches)if(item.cap>2)queue.push({id:item.id,n:item.cap})
 let done=0,bad=0
 async function run(){
  while(queue.length){
   const {id,n}=queue.shift(),key=id+' #'+n
   try{results[key]={pass:true,...await probe(catalog,id,n)}}
   catch(e){
    const reason=String(e.message).replace(/\s+/g,' ').replace(/([a-z]:\\|\/Users\/|\/home\/)\S+/gi,'[path]').slice(-300)
    results[key]={pass:false,reason}
    bad++
    console.error('Problem:',key,reason)
   }
   if(++done%20===0)console.log(done,'geprüft,',bad,'Probleme')
   fs.writeFileSync(out,JSON.stringify(results,null,2))
  }
 }
 await Promise.all(Array.from({length:Math.min(3,Number(process.env.SLICER_JOBS)||2)},run))
 console.log(done-bad,'/',done)
 if(bad)process.exitCode=1
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1})
module.exports={probe}
