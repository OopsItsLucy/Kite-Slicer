import {basis,cross,dot,norm,sub,unit} from './precision-math.mjs'
import {placePoint,rotateVector} from './precision-align.mjs'

// A radial comparison only has a defined direction for two parallel,
// complete cylindrical belts with flat end rings. Flat faces and fitted
// rim-only circles do not supply a shaft or bore profile.
function prepare(c,pose){
 if(!c?.complete||!c.closed||!c.perpendicularEnds||c.rings.length!==2)return null
 const move=p=>pose?placePoint(pose,p):p
 const axis=pose?unit(rotateVector(pose.rows,c.axis)):c.axis
 return {axis,center:move(c.center),inner:c.inner,radius:c.radius,
  rings:c.rings.map(r=>({center:move(r.center),points:r.points.map(move)}))}
}
function convex(points){
 let area=0
 const n=points.length
 for(let i=0;i<n;i++){
  const p=points[i],q=points[(i+1)%n]
  area+=p[0]*q[1]-p[1]*q[0]
 }
 if(!Number.isFinite(area)||Math.abs(area)<1e-12)return null
 if(area<0)points.reverse()
 const edges=[]
 for(let i=0;i<n;i++){
  const p=points[i],q=points[(i+1)%n],r=points[(i+2)%n]
  const x=q[0]-p[0],y=q[1]-p[1],size=Math.hypot(x,y)
  const dx=r[0]-q[0],dy=r[1]-q[1]
  if(size<1e-10||x*dy-y*dx< -1e-8*size*Math.hypot(dx,dy))return null
  edges.push({x:y/size,y:-x/size,p})
 }
 return {points,edges}
}
function support(point,edge){return point[0]*edge.x+point[1]*edge.y}
function compare(hole,shaft,offset,best){
 // Rotating calipers on two convex polygons. The farthest shaft vertex
 // advances monotonically as the bore edge normals make one turn.
 const poly=shaft.points,n=poly.length
 let at=0,advances=0
 for(let i=1;i<n;i++)if(support(poly[i],hole.edges[0])>support(poly[at],hole.edges[0]))at=i
 for(const edge of hole.edges){
  while(support(poly[(at+1)%n],edge)>support(poly[at],edge)+1e-13){
   at=(at+1)%n
   if(++advances>n+1)return false
  }
  if(support(poly[(at+n-1)%n],edge)>support(poly[at],edge)+1e-8)return false
  const gap=support(edge.p,edge)-support(poly[at],edge)
  if(gap<best.centered){
   best.centered=gap
   best.local={hole:hole.points,shaft:shaft.points,contact:poly[at],normal:[edge.x,edge.y]}
  }
  best.shifted=Math.min(best.shifted,gap-support(offset,edge))
 }
 return true
}

export function radialFit(a,b,pose=null){
 if(!a||!b||a.inner===b.inner)return null
 const A=prepare(a,pose),B=prepare(b,null)
 if(!A||!B)return null
 const hole=A.inner?A:B,shaft=A.inner?B:A
 if(norm(cross(hole.axis,shaft.axis))*Math.max(1,a.length,b.length)>1e-4)return null
 const {u,v,n}=basis(hole.axis)
 const xy=p=>[dot(p,u),dot(p,v)]
 const offset=xy(sub(shaft.center,hole.center))
 const ends=body=>body.rings.map(r=>dot(sub(r.center,hole.center),n)).sort((a,b)=>a-b)
 const H=ends(hole),S=ends(shaft)
 const overlap=Math.min(H[1],S[1])-Math.max(H[0],S[0])
 const profiles=body=>body.rings.map(r=>convex(r.points.map(p=>xy(sub(p,body.center)))))
 const holes=profiles(hole),shafts=profiles(shaft)
 const best={centered:Infinity,shifted:Infinity}
 for(const h of holes)for(const s of shafts){
  if(!h||!s||!compare(h,s,offset,best))return null
 }
 return {...best,offset:Math.hypot(...offset),overlap:Math.max(0,overlap),
  holeRadius:hole.radius,shaftRadius:shaft.radius,nominal:hole.radius-shaft.radius}
}

export function fitMessage(fit){
 if(!fit)return ''
 if(fit.centered<-.00001)return 'Bei gleicher Achse ragt das Zapfenprofil über den Bohrungsrand hinaus.'
 if(fit.overlap>.0001&&fit.offset<fit.holeRadius&&fit.shifted<-.00001)return 'Der Achsversatz bringt den Zapfen über den Bohrungsrand.'
 if(fit.centered<=.00001)return 'Bei gleicher Achse berühren sich die projizierten Profile.'
 return ''
}
