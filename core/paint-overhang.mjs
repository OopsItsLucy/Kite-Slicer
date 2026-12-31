// Geometric overhang selection. A tilted face contributes only its area
// inside the requested height interval. Shared edges below or above that
// interval must not merge two disconnected patches across a clipped valley.
import {facets,topology} from './inspect.mjs'
import {bandSampler,paintFace} from './paint-masks.mjs'

const epsilon=1e-6
function above(low,mid,high,z){
 if(high<=z)return 0
 if(low>=z)return 1
 // Intersections with two edges cut off a similar triangle at one end.
 if(mid<z)return (high-z)**2/((high-low)*(high-mid))
 return 1-(z-low)**2/((high-low)*(mid-low))
}

export function overhangs(points,{angle,lo,hi,minimum=0},cache={}){
 if(!Number.isFinite(angle)||angle<=0||angle>90)throw Error('Eine Neigung zwischen 1° und 90° wählen.')
 if(!Number.isFinite(lo)||!Number.isFinite(hi)||lo<0||hi-lo<.001)throw Error('Höhenbereich über dem Druckbett prüfen.')
 if(!Number.isFinite(minimum)||minimum<0)throw Error('Eine gültige Mindestfläche wählen.')
 const geometry=cache.slopes??=facets(points)
 cache.sizes=geometry.area
 const {n,area,normals}=geometry
 const sizes=new Float64Array(n)
 const low=lo+epsilon,high=hi+epsilon,limit=Math.sin(angle*Math.PI/180)
 let candidates=0
 for(let f=0;f<n;f++){
  if(-normals[f*3+2]+1e-7<limit||!area[f])continue
  const i=f*9,a=points[i+2],b=points[i+5],c=points[i+8]
  const bottom=Math.min(a,b,c),top=Math.max(a,b,c),middle=Math.min(top,Math.max(bottom,a+b+c-top-bottom))
  if(top<=low||bottom>high)continue
  const share=above(bottom,middle,top,low)-above(bottom,middle,top,high)
  if(share>0){sizes[f]=area[f]*share;candidates++}
 }
 const faces=new Uint32Array(candidates)
 const metrics={islands:0,found:0,selectedArea:0,projected:0}
 if(!candidates)return {faces,metrics}
 const adj=cache.adjacency??=topology(points,true).adj
 let length=0
 for(let start=0;start<n;start++){
  if(sizes[start]<=0)continue
  metrics.found++
  const from=length
  faces[length++]=start
  let sum=sizes[start],projected=sizes[start]*-normals[start*3+2]
  sizes[start]=0
  for(let i=from;i<length;i++){
   const first=faces[i]*3
   for(let j=first;j<first+3;j++){
    const other=adj[j]
    if(other<0||sizes[other]<=0)continue
    const a=points[j*3+2],b=points[(j===first+2?first:j+1)*3+2]
    if(Math.max(a,b)<=low||Math.min(a,b)>high||a!==b&&Math.min(a,b)===high)continue
    sum+=sizes[other]
    projected+=sizes[other]*-normals[other*3+2]
    sizes[other]=0
    faces[length++]=other
   }
  }
  if(sum+1e-9<minimum){length=from;continue}
  metrics.islands++
  metrics.selectedArea+=sum
  metrics.projected+=projected
 }
 return {faces:faces.subarray(0,length),metrics}
}

export function paintOverhangs(model,paint,kind,options,cache){
 const {faces,metrics}=overhangs(model.points,options,cache)
 const {lo,hi,value,protect,resolution=.1}=options
 const sampler=bandSampler([{lo:lo+epsilon,hi:hi+epsilon,value}])
 sampler.protect=!!protect&&value!==0
 let edits=0
 for(const f of faces)if(paintFace(paint,kind,model.points,f,value,sampler,resolution))edits++
 return {edits,metrics}
}
