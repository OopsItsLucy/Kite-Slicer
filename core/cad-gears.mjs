// Standard, unshifted external spur gears. Lengths in mm, angles in radians
// except for the editable pressure angle. j is the total circumferential
// backlash of a pair: each wheel loses j/2 at its reference circle.
const {PI,cos,sin,acos,tan,sqrt,hypot}=Math
const TAU=2*PI
const inv=a=>tan(a)-a
const polar=(r,a)=>[r*cos(a),r*sin(a)]
export function wheel({module:m,pressure,backlash:j},z){
 if(!Number.isInteger(z)||z<8||z>240||!(m>=.25&&m<=12&&pressure>=14&&pressure<=30&&j>=0&&j<=m))throw Error('Modul, Zähnezahl, Eingriffswinkel und Spiel prüfen.')
 const angle=pressure*PI/180,step=TAU/z,r=m*z/2
 const b=r*cos(angle),a=r+m,f=r-1.25*m
 const half=step/4-j/(4*r)
 const thickness=2*half*r
 const flank=radius=>half+inv(angle)-inv(acos(Math.min(1,b/radius)))
 const tip=flank(a),start=Math.max(f,b)
 if(tip*a<.03||flank(start)>=step/2-1e-6)throw Error('Die Zahnspitzen oder Zahnlücken sind zu schmal. Spiel und Eingriffswinkel verringern.')
 const pitch=PI*m,basePitch=pitch*cos(angle)
 const minTeeth=Math.ceil(2/sin(angle)**2-1e-8)
 return {z,m,angle,step,r,b,a,f,half,thickness,pitch,basePitch,minTeeth,tipWidth:2*a*tip,undercut:z<minTeeth}
}
export function flankAngle(g,rho){
 return g.half+inv(g.angle)-inv(acos(Math.min(1,g.b/rho)))
}
export function wheelPair(v){
 const first=wheel(v,v.teeth),second=wheel(v,v.mate)
 const center=first.r+second.r,ratio=second.z/first.z
 const path=g=>sqrt(g.a**2-g.b**2)
 const contact=(path(first)+path(second)-center*sin(first.angle))/first.basePitch
 const phase=PI+second.step/2
 return {first,second,center,ratio,contact,phase}
}
// The outer contour is CCW. Below the base circle use short radial
// extensions, not a purported cutter-generated trochoidal root.
export function wheelOutline(g,phase=0){
 const {a,b,f,z,step}=g,start=Math.max(b,f)
 const t0=sqrt(Math.max(0,(start/b)**2-1)),t1=sqrt((a/b)**2-1)
 const count=Math.max(9,Math.ceil((t1-t0)*sqrt(b/.035)))
 const offsets=[]
 for(let i=0;i<=count;i++){
  const t=t0+(t1-t0)*i/count,rho=b*hypot(1,t)
  offsets.push([rho,flankAngle(g,rho)])
 }
 const root=offsets[0][1],tip=offsets.at(-1)[1]
 if(start-f>.00001)offsets.unshift([f,root])
 const loop=[]
 function arc(radius,from,to,includeEnd){
  const n=Math.max(2,Math.ceil((to-from)*sqrt(radius/.04)))
  for(let k=1;k<n+(includeEnd?1:0);k++)loop.push(polar(radius,from+(to-from)*k/n))
 }
 for(let i=0;i<z;i++){
  const p=phase+i*step
  for(const [radius,angle] of offsets)loop.push(polar(radius,p-angle))
  arc(a,p-tip,p+tip,false)
  for(let k=offsets.length-1;k>=0;k--)loop.push(polar(offsets[k][0],p+offsets[k][1]))
  arc(f,p+root,p+step-root,false)
 }
 return loop
}
// A straight rack with the same module, pressure angle and half share of
// the pair backlash. The reference line lies on y=0, teeth face positive Y.
export function rackOutline(v){
 const {module:m,pressure,backlash:j,teeth:n,base}=v
 const g=wheel(v,n),run=g.pitch*n/2
 const half=g.thickness/2,slope=tan(pressure*PI/180)
 const foot=half+1.25*m*slope,top=half-m*slope
 if(top<=.03||foot>=g.pitch/2||!(base>0))throw Error('Zahnstange zu spitz. Spiel oder Eingriffswinkel verringern.')
 const low=-1.25*m
 const loop=[[-run,low-base],[run,low-base],[run,low]]
 for(let i=0;i<n;i++){
  const x=run-(i+.5)*g.pitch
  loop.push([x+foot,low],[x+top,m],[x-top,m],[x-foot,low])
 }
 loop.push([-run,low])
 return loop
}
