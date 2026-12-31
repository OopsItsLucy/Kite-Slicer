import {facets,topology} from './inspect.mjs'
import {triplet} from './precision-math.mjs'

export const nextEdge=i=>i%3===2?i-2:i+1
export const previousEdge=i=>i%3===0?i+2:i-1

// Half-edge ids follow STL order, edge = face*3 + local start vertex.
// Coincident points use the same weld policy as the mesh inspector. Only
// oppositely wound neighbours are traversable. Broken seams remain visible.
export function precisionIndex(points,{planeTolerance}={}){
 if(!points?.length||points.length%9||points.length>18000000||!points.every(Number.isFinite))
  throw Error('Ein gültiges Dreiecksnetz mit höchstens zwei Millionen Flächen wählen.')
 const {n,area,normals,b,volume,broken}=facets(points)
 const {idx,adj,vertices,open,nonmanifold,reverse}=topology(points,true)
 const magnitude=Math.max(1,...[b.minX,b.minY,b.minZ,b.maxX,b.maxY,b.maxZ].map(Math.abs))
 const tolerance=planeTolerance??Math.max(3e-5,magnitude*3.5e-7)
 if(!(Number.isFinite(tolerance)&&tolerance>0&&tolerance<=1))throw Error('Ebenentoleranz prüfen.')
 const twin=new Int32Array(n*3).fill(-1)
 for(let i=0;i<adj.length;i++){
  const other=adj[i]
  if(other<0||other*3>=i||!area[other]||!area[(i/3)|0])continue
  const p=idx[i],q=idx[nextEdge(i)]
  for(let j=other*3;j<other*3+3;j++){
   if(idx[j]===q&&idx[nextEdge(j)]===p&&twin[j]<0){
    twin[i]=j;twin[j]=i
    break
   }
  }
 }
 const plane=new Int32Array(n).fill(-1),first=new Int32Array(n).fill(-1)
 const next=new Int32Array(n).fill(-1),queue=new Int32Array(n)
 const minDot=Math.cos(.075*Math.PI/180)
 let planes=0
 for(let seed=0;seed<n;seed++){
  if(plane[seed]!==-1||!area[seed])continue
  planes++
  const k=3*seed,x=normals[k],y=normals[k+1],z=normals[k+2]
  const X=points[3*k],Y=points[3*k+1],Z=points[3*k+2]
  let length=1
  queue[0]=seed
  plane[seed]=seed
  for(let i=0;i<length;i++){
   const f=queue[i]
   next[f]=first[seed];first[seed]=f
   for(let j=3*f;j<3*f+3;j++){
    const t=twin[j]
    if(t<0)continue
    const g=(t/3)|0,l=3*g
    if(plane[g]!==-1||x*normals[l]+y*normals[l+1]+z*normals[l+2]<minDot)continue
    // The two shared endpoints are already in the plane of the seed.
    const tip=3*previousEdge(t)
    if(Math.abs(x*(points[tip]-X)+y*(points[tip+1]-Y)+z*(points[tip+2]-Z))>tolerance)continue
    plane[g]=seed
    queue[length++]=g
   }
  }
 }
 const boundary=new Int32Array(n).fill(-1),after=new Int32Array(n*3).fill(-1)
 for(let i=3*n-1;i>=0;i--){
  const a=plane[(i/3)|0],t=twin[i]
  if(a<0||t>=0&&a===plane[(t/3)|0])continue
  after[i]=boundary[a];boundary[a]=i
 }
 return {n,area,normals,b,volume,broken,idx,vertices,open,nonmanifold,reverse,tolerance,twin,plane,planes,first,next,boundary,after}
}

export function planeFaces(index,seed){
 const root=index.plane[seed]
 if(!(root>=0))return []
 const faces=[]
 for(let i=index.first[root];i>=0;i=index.next[i])faces.push(i)
 return faces
}

// Follow an ordered perimeter. Branches or open edge chains have no unique
// circular contour and must never be treated as a complete rim.
export function boundaryLoops(points,index,edges){
 const {idx,twin}=index
 const start=new Map()
 for(const e of edges){
  if(start.has(idx[e]))return null
  start.set(idx[e],e)
 }
 const loops=[]
 while(start.size){
  const [id,first]=start.entries().next().value
  let e=first
  const loop={edges:[],points:[],neighbors:[]}
  for(;;){
   if(e==null||!start.delete(idx[e]))return null
   loop.points.push(triplet(points,e))
   loop.edges.push(e)
   loop.neighbors.push(twin[e]<0?-1:Math.floor(twin[e]/3))
   const next=idx[nextEdge(e)]
   if(next===id)break
   e=start.get(next)
  }
  if(loop.edges.length<3)return null
  loops.push(loop)
 }
 return loops
}
