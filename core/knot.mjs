// A closed tube around a (2,3) torus knot, shared by the welcome artwork and the optional model.
const {sin,cos,hypot,PI}=Math
const TAU=PI*2
export function knotCenter(t){
  const r=2.04+cos(3*t),a=2*t+.45
  return [r*cos(a),r*sin(a),1.04*sin(3*t)]
}
const scale=12
const unit=v=>v.map(n=>n/hypot(...v))
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a]
export function knotRings(count=432,sides=64){
  return Array.from({length:count},(_,i)=>{
    const t=TAU*i/count,c=knotCenter(t),next=knotCenter(t+.0001),prev=knotCenter(t-.0001)
    const tangent=unit(next.map((v,k)=>v-prev[k]))
    const a=unit(cross([0,0,1],tangent)),b=cross(tangent,a)
    return Array.from({length:sides},(_,j)=>{
      const phi=j*TAU/sides
      const normal=a.map((v,k)=>v*cos(phi)+b[k]*sin(phi))
      const point=c.map((v,k)=>v+.69*normal[k])
      return {point,normal}
    })
  })
}
export function knot(){
  const rings=knotRings(),data=new Float32Array(18*rings.length*rings[0].length)
  let index=0,low=Infinity
  for(const row of rings)for(const {point} of row)low=Math.min(low,point[2])
  function vertex({point:[x,y,z]}){
    data[index++]=scale*x
    data[index++]=scale*y
    data[index++]=scale*(z-low)
  }
  rings.forEach((row,i)=>{
    const next=rings[(i+1)%rings.length]
    for(let j=0;j<row.length;j++){
      const k=(j+1)%row.length
      vertex(row[j]);vertex(row[k]);vertex(next[k])
      vertex(row[j]);vertex(next[k]);vertex(next[j])
    }
  })
  return data
}
