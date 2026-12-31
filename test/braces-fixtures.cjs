const {STRIDE}=require('../core/motion.mjs')
const {sectionsAt,insideSection}=require('../core/braces-shapes.mjs')
const {referenceMotion}=require('../core/braces-motion.mjs')
const {braceSettings,newBrace}=require('../core/braces-profile.mjs')
const {bracesSample}=require('../core/braces-sample.mjs')
const {createBraceContext}=require('../core/braces-geometry.mjs')
const bed={minX:0,maxX:220,minY:0,maxY:220,H:230,rectangle:true}
const sample=()=>({id:'s',name:'Brücke',points:bracesSample({center:[110,110]})})
const point=(id,x=102,y=110,shape='pad')=>newBrace(id,{x,y,z:22},braceSettings(),shape)
const trim=n=>Math.round(n*1e5)/1e5

// A synthetic motion stream exercises projection and rejected-job paths
// without an installed engine. Separate native tests use the actual engines.
function motion(settings=braceSettings(),design=null,alter=null){
 const {first,layer}=settings
 const rows=[],layers=[]
 const target=Math.round((22-first)/layer)+1
 for(let k=0;k<target+5;k++){
  const z=trim(first+k*layer),h=k?layer:first
  const lines=[]
  const add=(x,y,X,Y,role=1,width=.4,tip=null)=>lines.push({x,y,X,Y,role,width,tip})
  if(k<target){
   add(83.8,102.2,83.8,117.8)
   add(120.2,102.2,120.2,117.8)
   add(125.8,102.2,125.8,117.8)
  }else{
   for(let j=0;j<40;j++){
    const y=102.2+.4*j
    add(83.8,y,120.2,y,k===target?8:1)
    add(125.8,y,141.8,y,k===target?8:1)
   }
  }
  if(design)for(const tree of design.trees){
   for(const p of sectionsAt(tree,z-h*.5)){
    for(let y=p.minY+.2;y<p.maxY-.13;y+=.37){
     let start=null,end=null
     for(let x=p.minX;x<=p.maxX;x+=.04)if(insideSection(p,x,y)){
      if(start===null)start=x
      end=x
     }
     if(end-start>.46)add(start+.17,y,end-.17,y,1,.4,p.contact??-1)
    }
   }
  }
  const start=rows.length
  const changed=alter?.(k,lines,add)??lines
  for(const s of changed)rows.push([s.x,s.y,z,s.X,s.Y,z,s.role,0,45,1,s.width,h,1,1])
  layers.push({start,end:rows.length,z,height:h})
 }
 const chunkSize=83
 const chunks=[]
 for(let i=0;i<rows.length;i+=chunkSize)chunks.push(new Float32Array(rows.slice(i,i+chunkSize).flat()))
 if(rows[0].length!==STRIDE)throw Error('Stale synthetic stride')
 return {layers,chunks,segments:rows.length,chunkSize,
  stats:{nozzle:.4,pathBounds:[74,96,first,148,127,24],total:design?5.4:4.7,seconds:design?1200:1080,firstPrint:1,used:[0]}}
}
async function fixture(options={}){
 const settings=braceSettings(options.settings)
 const reference=referenceMotion(motion(settings),settings)
 const ctx=await createBraceContext(options.models||[sample()],options.bed||bed,options.tools)
 return {settings,reference,ctx,layout:(families,values=settings)=>ctx.layout(families,reference,values)}
}
const box=(x,y,z,w,d,h)=>{
 const mask=[
  [0,2,3,1],[4,5,7,6],[0,1,5,4],[2,6,7,3],[0,4,6,2],[1,3,7,5]
 ]
 const v=q=>[x+(q&1?w:0),y+(q&2?d:0),z+(q&4?h:0)]
 return new Float32Array(mask.flatMap(([a,b,c,d])=>[a,b,c,a,c,d].flatMap(v)))
}
module.exports={bed,sample,point,motion,fixture,box}
