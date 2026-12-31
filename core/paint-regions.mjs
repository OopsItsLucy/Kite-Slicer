// Connected paint islands across native, possibly non-conforming 3MF subdivisions.
// A node exposes three oriented interval partitions of its boundary. Compose them
// bottom-up, matching intervals only along common edges. Corner contacts do not
// connect regions and a coarse edge can border an arbitrary number of fine ones.
import { annotate, children, leafCount, leaves, locateMask, readMask, remapMask, vertexTriplet } from './annotations.mjs'
import { facets, topology } from './inspect.mjs'

const patterns=new Map()
function pattern(splits,side){
 const key=4*side+splits
 if(patterns.has(key))return patterns.get(key)
 // Unique names for the three corners and their three possible midpoints.
 const names=[[0],[2],[8]],outer=new Map(),interior=new Map()
 const edges=[[],[],[]],pairs=[]
 for(let j=0;j<3;j++){
  const a=names[j][0],b=names[(j+1)%3][0],m=(a+b)/2
  outer.set(10*a+b,[j,0]);outer.set(10*a+m,[j,0]);outer.set(10*m+b,[j,1])
 }
 for(const [i,t] of children(names,splits,side).entries()){
  for(let j=0;j<3;j++){
   const a=t[j][0],b=t[(j+1)%3][0],out=outer.get(10*a+b)
   if(out)edges[out[0]][out[1]]=[i,j]
   else if(interior.has(10*b+a))pairs.push([interior.get(10*b+a),[i,j]])
   else interior.set(10*a+b,[i,j])
  }
 }
 const result={edges,pairs}
 patterns.set(key,result)
 return result
}

// A single number denotes the complete edge. Otherwise the list stores
// [upper bound, leaf, upper bound, leaf, ...] in increasing parameter order.
function appendHalf(list,part,offset){
 if(typeof part==='number')list.push(offset+.5,part)
 else for(let j=0;j<part.length;j+=2)list.push(offset+.5*part[j],part[j+1])
}
function pairIntervals(a,b,reverse,length,link){
 if(typeof a==='number'&&typeof b==='number'){link(a,b,length);return}
 if(typeof a==='number')a=[1,a]
 if(typeof b==='number')b=[1,b]
 let i=0,j=reverse?b.length-2:0,last=0
 while(i<a.length&&j>=0&&j<b.length){
  const endA=a[i],endB=reverse?1-(j?b[j-2]:0):b[j]
  const end=Math.min(endA,endB)
  if(end>last)link(a[i+1],b[j+1],(end-last)*length)
  if(endA<=endB)i+=2
  if(endB<=endA)j+=reverse?-2:2
  last=end
 }
}
function length(a,b){
 return Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
}

export function paintRegions(points,paint,kind='color',base=1,{geometry,mesh,measure=false,canCross}={}){
 const n=points.length/9
 if(n>600000)throw Error('Für die Inselauswahl das Netz auf höchstens 600.000 Dreiecke vereinfachen.')
 const trees=new Map(),starts=new Int32Array(n+1),solids=new Map()
 const detail=paint.detail?.[kind],flat=paint[kind]||{}
 for(let f=0;f<n;f++){
  let count=1
  if(detail?.[f]){
   const tree=readMask(detail[f],32).root
   if(typeof tree!=='number'){trees.set(f,tree);count=leafCount(tree)}
   else solids.set(f,tree)
  }
  starts[f+1]=starts[f]+count
  if(starts[f+1]>1200000)throw Error('Zu viele Farbdetails für die Inselauswahl. Kleinere Teile einzeln bearbeiten.')
 }
 const total=starts[n],parent=new Int32Array(total),rank=new Uint8Array(total)
 const values=new Uint8Array(total),area=new Float64Array(total),face=new Int32Array(total)
 const fallback=kind==='color'?base:0
 const {adj,idx}=mesh||topology(points,true),info=geometry||facets(points)
 const borders=new Map(),contacts=[]
 let count=total,id=0
 function find(k){
  while(parent[k]!==k){parent[k]=parent[parent[k]];k=parent[k]}
  return k
 }
 function link(a,b,mm){
  if(values[a]!==values[b]){
   if(measure&&mm>0)contacts.push(a,b,mm)
   return
  }
  let x=find(a),y=find(b)
  if(x===y)return
  if(rank[x]<rank[y]){const tmp=x;x=y;y=tmp}
  if(rank[x]===rank[y])rank[x]++
  parent[y]=x;area[x]+=area[y];count--
 }
 function insert(f,val,size){
  parent[id]=id;values[id]=val||fallback;face[id]=f;area[id]=size
  return id++
 }
 function subdivide(f,tree,vertices,size){
  if(typeof tree==='number'){
   const k=insert(f,tree,size)
   return [k,k,k]
  }
  const {splits,side}=tree,{edges,pairs}=pattern(splits,side)
  const tris=children(vertices,splits,side)
  const inner=tris.map((v,i)=>subdivide(f,tree.parts[i],v,size*(splits===1||splits===2&&i===2?.5:.25)))
  for(const [[a,i],[b,j]] of pairs){
   const mm=measure?length(tris[a][i],tris[a][(i+1)%3]):0
   pairIntervals(inner[a][i],inner[b][j],true,mm,link)
  }
  return edges.map(([first,second])=>{
   const a=inner[first[0]][first[1]]
   if(!second)return a
   const list=[]
   appendHalf(list,a,0)
   appendHalf(list,inner[second[0]][second[1]],.5)
   return list
  })
 }
 for(let f=0;f<n;f++){
  if(trees.has(f))borders.set(f,subdivide(f,trees.get(f),vertexTriplet(points,f),info.area[f]))
  else insert(f,solids.get(f)??flat[f]??0,info.area[f])
  if(!info.area[f])continue
  for(let i=3*f;i<3*f+3;i++){
   const other=adj[i]
   if(other<0||other>=f||!info.area[other]||canCross&&!canCross(f,other))continue
   const next=i%3===2?i-2:i+1
   let mm=0
   if(measure)mm=Math.hypot(points[i*3]-points[next*3],points[i*3+1]-points[next*3+1],points[i*3+2]-points[next*3+2])
   if(!borders.has(f)&&!borders.has(other)){link(starts[f],starts[other],mm);continue}
   for(let j=3*other;j<3*other+3;j++){
    if(adj[j]!==f)continue
    const to=j%3===2?j-2:j+1
    if(!((idx[i]===idx[j]&&idx[next]===idx[to])||(idx[i]===idx[to]&&idx[next]===idx[j])))continue
    pairIntervals(borders.get(f)?.[i%3]??starts[f],borders.get(other)?.[j%3]??starts[other],idx[i]!==idx[j],mm,link)
    break
   }
  }
 }
 const head=new Int32Array(total).fill(-1),next=new Int32Array(total)
 for(let i=total-1;i>=0;i--){
  const root=find(i)
  parent[i]=root;next[i]=head[root];head[root]=i
 }
 return {points,paint,kind,base:fallback,starts,trees,solids,roots:parent,head,next,values,area,contacts,face,total,count}
}

export function regionAt(g,face,point){
 const i=g.starts[face],tree=g.trees.get(face)
 return g.roots[i+(tree?locateMask(vertexTriplet(g.points,face),tree,point).index:0)]
}
function eachFace(g,id,fn){
 for(let k=g.head[id];k>=0;){
  const f=g.face[k]
  fn(f)
  do{k=g.next[k]}while(k>=0&&g.face[k]===f)
 }
}
export function visitRegion(g,id,fn){
 eachFace(g,id,f=>{
  const tree=g.trees.get(f),v=vertexTriplet(g.points,f)
  if(!tree){fn(v,f);return}
  let j=g.starts[f]
  leaves(v,tree,part=>{if(g.roots[j++]===id)fn(part,f)})
 })
}

// Simultaneous rewrite keeps every other annotation channel and unaffected
// leaf intact. After committing, discard the graph before the next pick.
export function replaceRegions(g,replacements,target=g.paint){
 const affected=new Set(),changed=[]
 for(const id of replacements.keys())eachFace(g,id,f=>affected.add(f))
 for(const f of affected){
  let j=g.starts[f],dirty=false
  const root=g.trees.get(f)??g.solids.get(f)??g.paint[g.kind]?.[f]??0
  const updated=remapMask(root,old=>{
   const val=replacements.get(g.roots[j++])??old
   if(val!==old)dirty=true
   return val
  })
  if(dirty){annotate(target,g.kind,f,updated);changed.push(f)}
 }
 return changed
}

// Only absorb a speck into a larger neighbour outside the cleanup threshold.
// This prevents two small islands trading colours, and protects isolated shells.
export function speckPlan(g,limit,{source=null,includeBase=false}={}){
 if(!(limit>0&&Number.isFinite(limit)))throw Error('Grenzfläche in mm² prüfen.')
 const votes=new Map(),changes=new Map()
 function vote(a,b,mm){
  const x=g.roots[a],y=g.roots[b],value=g.values[x]
  if(g.area[x]>limit||g.area[x]<=0||g.area[y]<=limit)return
  if(source!=null?value!==source:!includeBase&&value===g.base)return
  let choices=votes.get(x)
  if(!choices)votes.set(x,choices=new Map())
  const to=g.values[y]===g.base?0:g.values[y]
  choices.set(to,(choices.get(to)||0)+mm)
 }
 const c=g.contacts
 for(let i=0;i<c.length;i+=3){vote(c[i],c[i+1],c[i+2]);vote(c[i+1],c[i],c[i+2])}
 let area=0
 for(const [id,choices] of votes){
  const [to]=[...choices.entries()].sort((a,b)=>b[1]-a[1]||a[0]-b[0])[0]
  changes.set(id,to);area+=g.area[id]
 }
 return {changes,area}
}
