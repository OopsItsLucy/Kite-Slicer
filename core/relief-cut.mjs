// Geometric cutaway for the preview. Clip every crossing triangle before
// projecting its upper polygon onto the cap. This preserves the visible
// slope below the selected layer and avoids shearing the relief's outlines.
// Only the uncut solid from buildRelief() is inserted on the print plate.
export function cutRelief(result,height){
 const {points,faceSlots,slot}=result
 if(!Number.isFinite(height)||height<=0)throw Error('Schnitthöhe prüfen.')
 if(height>=result.height-1e-6)return {points,faceSlots}
 let mixed=0
 const high=height+1e-6
 for(let i=0;i<points.length;i+=9){
  const a=points[i+2],b=points[i+5],c=points[i+8]
  if(Math.max(a,b,c)>high&&Math.min(a,b,c)<height-1e-6)mixed++
 }
 const out=new Float32Array(points.length+mixed*18)
 const ids=faceSlots?new Uint8Array(out.length/9):null
 let off=0
 function emit(a,b,c,id,flat){
  if(flat&&Math.abs((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]))<1e-10)return
  if(ids)ids[off/9]=id
  for(const p of [a,b,c]){out[off++]=p[0];out[off++]=p[1];out[off++]=flat?height:p[2]}
 }
 for(let i=0;i<points.length;i+=9){
  const a=points[i+2],b=points[i+5],c=points[i+8]
  const id=faceSlots?.[i/9]
  if(Math.max(a,b,c)<=high){
   if(ids)ids[off/9]=id
   for(let j=0;j<9;j++)out[off++]=points[i+j]
   continue
  }
  if(Math.min(a,b,c)>=height-1e-6){
   if(ids)ids[off/9]=slot
   for(let j=0;j<9;j+=3){out[off++]=points[i+j];out[off++]=points[i+j+1];out[off++]=height}
   continue
  }
  const v=[[points[i],points[i+1],a],[points[i+3],points[i+4],b],[points[i+6],points[i+7],c]]
  const low=[],upper=[]
  for(let k=0;k<3;k++){
   const p=v[k],q=v[(k+1)%3]
   if(p[2]<=height)low.push(p)
   if(p[2]>=height)upper.push(p)
   if((p[2]-height)*(q[2]-height)<0){
    const t=(height-p[2])/(q[2]-p[2])
    const cut=[p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1]),height]
    low.push(cut);upper.push(cut)
   }
  }
  for(let j=2;j<low.length;j++)emit(low[0],low[j-1],low[j],id,false)
  for(let j=2;j<upper.length;j++)emit(upper[0],upper[j-1],upper[j],slot,true)
 }
 return {points:out.subarray(0,off),faceSlots:ids?.subarray(0,off/9)||null}
}
