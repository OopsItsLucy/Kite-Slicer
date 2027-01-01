// Weld once at the same precision as inspect.topology. Store offsets in
// typed tables instead of allocating strings and maps for millions of edges.
// Hash collisions always compare the full coordinates or both vertex IDs.
const rounded=x=>Math.round(x*1e5)
function capacity(n){
 let size=8
 while(size<n*4/3)size*=2
 return size
}
function hash(a,b,c=0){
 let h=Math.imul(a,73856093)^Math.imul(b,19349663)^Math.imul(c,83492791)
 h=Math.imul(h^(h>>>16),0x7feb352d)
 return h^(h>>>15)
}
function weld(p,faces){
 const slots=new Uint32Array(capacity(faces.length)),mask=slots.length-1
 let count=0
 for(let corner=0,i=0;corner<faces.length;corner++,i+=3){
  const x=rounded(p[i]),y=rounded(p[i+1]),z=rounded(p[i+2])
  if(!Number.isSafeInteger(x)||!Number.isSafeInteger(y)||!Number.isSafeInteger(z))throw Error('Ungültige Modellgeometrie.')
  let index=hash(x,y,z)&mask
  for(;;){
   const offset=slots[index]-1
   if(offset<0){
    slots[index]=corner+1
    faces[corner]=count++
    break
   }
   const j=offset*3
   if(x===rounded(p[j])&&y===rounded(p[j+1])&&z===rounded(p[j+2])){
    faces[corner]=faces[offset]
    break
   }
   index=(index+1)&mask
  }
 }
 const vertices=new Float32Array(count*3)
 // The first occurrence of each vertex has the next consecutive ID.
 for(let k=0,v=0;v<count;k++)if(faces[k]===v){
  vertices[3*v]=p[3*k]
  vertices[3*v+1]=p[3*k+1]
  vertices[3*v+2]=p[3*k+2]
  v++
 }
 return vertices
}
const next=i=>i%3===2?i-2:i+1
function closed(faces){
 // Every edge must occur twice, with opposite directions. Positive offsets
 // are open, negative ones are paired, zero means the slot is unused.
 if(!faces.length||faces.length%2!==0)return false
 const slots=new Int32Array(capacity(faces.length/2)),mask=slots.length-1
 let edges=0
 for(let i=0;i<faces.length;i++){
  const a=faces[i],b=faces[next(i)]
  if(a===b)return false
  let index=hash(Math.min(a,b),Math.max(a,b))&mask
  for(;;){
   const first=slots[index]
   if(!first){
    if(++edges>faces.length/2)return false
    slots[index]=i+1
    break
   }
   const j=Math.abs(first)-1,c=faces[j],d=faces[next(j)]
   if(a===c&&b===d)return false
   if(a===d&&b===c){
    if(first<0)return false
    slots[index]=-first
    break
   }
   index=(index+1)&mask
  }
 }
 return edges*2===faces.length
}
export function closedMesh(points,name){
 if(!points?.length||points.length%9)throw Error('Ungültige Modellgeometrie.')
 const faces=new Uint32Array(points.length/3)
 const vertices=weld(points,faces)
 if(!closed(faces))throw Error(name+' hat offene oder widersprüchliche Kanten. Zuerst das Netz reparieren.')
 return {vertices,faces}
}
