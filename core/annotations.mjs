// A 3MF painting is a nibble stream in reverse order. Leaves encode a tool
// or a binary mask. Branches subdivide one, two or three edges of a face.
const digits='0123456789ABCDEF'
export function solidPaint(n){
 if(!Number.isInteger(n)||n<0||n>32)throw Error('Markierung außerhalb des gültigen Bereichs.')
 return n<3?digits[n*4]:n<18?digits[n-3]+'C':digits[n-18]+'FC'
}
export function readMask(text,max=16){
 if(typeof text!=='string'||!text.length||text.length>262144||!/^[a-f\d]+$/i.test(text))throw Error('Ungültige Flächenmarkierung.')
 let i=text.length,largest=0,stats=new Map(),count=0
 function take(){if(i<=0)throw Error('Unvollständige Flächenmarkierung.');return parseInt(text[--i],16)}
 function descend(depth,weight){
  if(depth>32||++count>180000)throw Error('Die bemalte Fläche ist zu fein unterteilt.')
  const digit=take(),splits=digit&3,side=digit>>2
  if(!splits){
   let value=side
   if(value===3){value+=take();if(value===18)value+=take()}
   if(value>max)throw Error('Die Markierung verwendet Platz '+value+'.')
   largest=Math.max(value,largest)
   stats.set(value,(stats.get(value)||0)+weight)
   return value
  }
  if(side>2||splits===3&&side!==0)throw Error('Ungültige Unterteilung.')
  const parts=[]
  for(let n=splits;n>=0;n--)parts[n]=descend(depth+1,weight*(splits===1||splits===2&&n===2?.5:.25))
  return {splits,side,parts}
 }
 const root=descend(0,1)
 if(i)throw Error('Zusätzliche Daten in Markierung.')
 return {root,largest,stats,dominant:[...stats].sort((a,b)=>b[1]-a[1])[0][0]}
}
export function writeMask(tree){
 if(Number.isInteger(tree))return solidPaint(tree)
 return tree.parts.map(writeMask).join('')+digits[(tree.side<<2)+tree.splits]
}
export function children(vertices,splits=3,side=0){
 const a=vertices[side],b=vertices[(side+1)%3],c=vertices[(side+2)%3]
 const mid=(p,q)=>p.map((x,i)=>(x+q[i])*.5)
 if(splits===1){const bc=mid(b,c);return [[a,b,bc],[bc,c,a]]}
 const ab=mid(a,b),ca=mid(c,a)
 if(splits===2)return [[a,ab,ca],[ab,b,ca],[b,c,ca]]
 const bc=mid(b,c)
 return [[a,ab,ca],[ab,b,bc],[bc,c,ca],[ab,bc,ca]]
}
export function leaves(input,tree,fn){
 if(Number.isInteger(tree)){fn(input,tree);return}
 const branch=children(input,tree.splits,tree.side)
 for(let i=0;i<branch.length;i++)leaves(branch[i],tree.parts[i],fn)
}
export function remapMask(tree,convert){
 if(Number.isInteger(tree))return convert(tree)
 const parts=tree.parts.map(t=>remapMask(t,convert))
 if(parts.every(n=>n===parts[0]))return parts[0]
 return {...tree,parts}
}
export function maskTree(paint,kind,face){
 const raw=paint.detail?.[kind]?.[face]
 return raw?readMask(raw,32).root:paint[kind]?.[face]||0
}
export function leafCount(tree){
 if(typeof tree==='number')return 1
 let n=0
 for(const child of tree.parts)n+=leafCount(child)
 return n
}
// Return the actual sub-triangle under the pointer. The index follows leaves()
// and remapMask(), which also makes mixed native 1/2/3-edge trees editable.
export function locateMask(vertices,tree,point){
 let index=0
 while(typeof tree!=='number'){
  const tris=children(vertices,tree.splits,tree.side)
  let winner=0,best=-Infinity
  for(let i=0;i<tris.length;i++){
   const [a,b,c]=tris[i]
   let uu=0,vv=0,uv=0,pu=0,pv=0
   for(let j=0;j<a.length;j++){
    const u=b[j]-a[j],v=c[j]-a[j],p=point[j]-a[j]
    uu+=u*u;vv+=v*v;uv+=u*v;pu+=p*u;pv+=p*v
   }
   const det=uu*vv-uv*uv
   if(det<=0)continue
   const s=(pu*vv-pv*uv)/det,t=(pv*uu-pu*uv)/det
   const score=Math.min(s,t,1-s-t)
   if(score>best){winner=i;best=score}
   if(score>=-1e-10)break
  }
  for(let i=0;i<winner;i++)index+=leafCount(tree.parts[i])
  vertices=tris[winner]
  tree=tree.parts[winner]
 }
 return {index,value:tree}
}
export function vertexTriplet(p,idx){
 let i=idx*9
 return [[p[i],p[i+1],p[i+2]],[p[i+3],p[i+4],p[i+5]],[p[i+6],p[i+7],p[i+8]]]
}
export function annotate(paint,k,i,tree){
 const raws=paint.detail??={color:{},support:{},seam:{}}
 const dict=raws[k]??={}
 const flat=paint[k]??={}
 if(typeof tree==='number'){
  delete dict[i]
  if(tree===0)delete flat[i];else flat[i]=tree
 }else{
  let encoded=writeMask(tree)
  if(encoded.length>262144)throw Error('Eine bemalte Fläche enthält zu viele Details. Gröbere Auflösung oder ein kleineres Motiv wählen.')
  const {dominant}=readMask(encoded,32)
  dict[i]=encoded
  if(dominant)flat[i]=dominant;else delete flat[i]
 }
}
export function remapSlots(paint,fn){
 for(let key of Object.keys(paint.color||{}))paint.color[key]=fn(paint.color[key])
 for(let [key,encoded] of Object.entries(paint.detail?.color||{})){
  const {root}=readMask(encoded,32)
  annotate(paint,'color',key,remapMask(root,n=>n?fn(n):0))
 }
}
// Keep sub-face annotations in world triangle order when a reflection swaps vertex 1 and 2.
export function reorderMask(tree,order){
 if(Number.isInteger(tree)||order.join('')==='012')return tree
 if(tree.splits===2){
  // Two single-edge splits express the original diagonal even after reflection.
  const [a,b,c]=tree.parts
  const temp={splits:1,side:(tree.side+1)%3,parts:[c,{splits:1,side:0,parts:[reorderMask(a,[2,0,1]),b]}]}
  return reorderMask(temp,order)
 }
 const side=tree.splits===1?order.indexOf(tree.side):0
 const src=[[0],[2],[8]]
 const prior=children(src,tree.splits,tree.side).map(v=>v.flat())
 const next=children(order.map(i=>src[i]),tree.splits,side)
 const parts=next.map(c=>{
  const v=c.flat()
  const n=prior.findIndex(t=>v.every(i=>t.includes(i)))
  return reorderMask(tree.parts[n],v.map(i=>prior[n].indexOf(i)))
 })
 return {side,splits:tree.splits,parts}
}
export function flipPaint(paint){
 for(const [k,dict] of Object.entries(paint.detail||{})){
  for(const [key,raw] of Object.entries(dict))annotate(paint,k,key,reorderMask(readMask(raw,32).root,[0,2,1]))
 }
}
