// Binary union of extruded paths, represented as capsules in the XY plane.
// Intersect only the rows spanned by each segment, including both round caps.
// Counts are projected occupied area, not extruder volume or an adhesion force.
export function grid(bounds,target,limit){
 const {minX,minY,maxX,maxY}=bounds
 const w=maxX-minX,h=maxY-minY
 let step=Math.max(target,Math.sqrt((w+1)*(h+1)/limit))
 let width,height
 for(let i=0;i<5;i++){
  width=4+Math.ceil(w/step);height=4+Math.ceil(h/step)
  if(width*height<=limit)break
  step*=Math.max(1.05,Math.sqrt(width*height/limit))
 }
 if(!(width>4&&height>4&&width*height<=limit))throw Error('Die Bodenfläche ist zu groß für den Bahnvergleich.')
 const x=minX-1.5*step,y=minY-1.5*step
 const cells=new Uint8Array(width*height)
 const index=(u,v)=>{
  const i=Math.round((u-x)/step),j=Math.round((v-y)/step)
  return i>=0&&j>=0&&i<width&&j<height?j*width+i:-1
 }
 return {cells,step,width,height,x,y,index}
}
const clamp=v=>v<0?0:v>1?1:v

export function ink(grid,paths,flag){
 const {cells,step,width,height,x:x0,y:y0}=grid
 const inv=1/step
 for(const s of paths){
  const r=s.width*.5
  const x=s.x-x0,y=s.y-y0,X=s.X-x0,Y=s.Y-y0
  if(Math.max(x,X)<-r||Math.min(x,X)>width*step+r||Math.max(y,Y)<-r||Math.min(y,Y)>height*step+r)continue
  const dx=X-x,dy=Y-y,d2=dx*dx+dy*dy,r2=r*r
  const lo=Math.max(0,Math.ceil((Math.min(y,Y)-r)*inv))
  const hi=Math.min(height-1,Math.floor((Math.max(y,Y)+r)*inv))
  for(let j=lo;j<=hi;j++){
   const h=j*step-y
   const start=dy?x+dx*clamp((h-r)/dy):x
   const end=dy?x+dx*clamp((h+r)/dy):X
   const from=Math.max(0,Math.ceil((Math.min(start,end)-r)*inv))
   const to=Math.min(width-1,Math.floor((Math.max(start,end)+r)*inv))
   for(let i=from,k=j*width+from;i<=to;i++,k++){
    const u=i*step-x,t=d2?clamp((u*dx+h*dy)/d2):0
    const a=u-t*dx,b=h-t*dy
    if(a*a+b*b<=r2)cells[k]|=flag
   }
  }
 }
}

export function flood(grid,seed,required,visited){
 const {cells,width}=grid
 if(seed<0||!(cells[seed]&required))return 0
 const queue=new Int32Array(cells.length)
 let end=0
 const push=k=>{
  if((cells[k]&required)&&!(cells[k]&visited)){
   queue[end++]=k;cells[k]|=visited
  }
 }
 push(seed)
 for(let j=0;j<end;j++){
  const k=queue[j]
  if(k%width)push(k-1)
  if(k%width<width-1)push(k+1)
  if(k>=width)push(k-width)
  if(k+width<cells.length)push(k+width)
 }
 return end
}

export function pathArea(paths,line){
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity
 for(const s of paths){
  const r=s.width*.5
  minX=Math.min(minX,s.x-r,s.X-r);maxX=Math.max(maxX,s.x+r,s.X+r)
  minY=Math.min(minY,s.y-r,s.Y-r);maxY=Math.max(maxY,s.y+r,s.Y+r)
 }
 const mask=grid({minX,minY,maxX,maxY},Math.max(.024,line/10),6200000)
 ink(mask,paths,1)
 let count=0
 for(const c of mask.cells)if(c)count++
 return {area:count*mask.step**2,step:mask.step}
}
