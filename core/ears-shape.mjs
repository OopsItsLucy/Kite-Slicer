// Distances in mm. The user chooses a contact on the outer loop, never an
// unanchored circle. Positive turns are counter-clockwise in machine XY.
export const earLimit=32
export const earKinds=['ear','disc','tab']
const between=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b
export const cut=n=>Math.round(n*1e5)/1e5

export function earSettings(input={}){
 const nozzle=Number(input.nozzle??.4)
 const first=Number(input.first??.2),line=Number(input.line??.5)
 if(!between(nozzle,.1,1.6)||!between(first,.025,1.5)||!between(line,.08,2.4)||first>line*1.12)
  throw Error('Für Haftohren zuerst Düse, Linienbreite und Höhe der ersten Schicht prüfen.')
 return {nozzle:cut(nozzle),first:cut(first),line:cut(line),native:input.native!==false}
}

export function profileEars(machine,process){
 const nozzle=Number(machine.nozzle)
 const first=+process.initial_layer_print_height||+process.layer_height||Math.min(nozzle*.5,.2)
 const raw=String(process.initial_layer_line_width||'0').trim()
 const line=(raw.endsWith('%')?parseFloat(raw)*nozzle/100:+raw)||nozzle*1.15
 return earSettings({nozzle,first,line,native:['cp','orca'].includes(machine.engine)})
}

export function earProcess(preferences,auto=''){
 const {first,line}=earSettings(preferences)
 const type=auto==='corners'?'brim_ears':auto==='outer'?'outer_only':'no_brim'
 return {
  brim_type:type,brim_width:'5',brim_object_gap:'0',raft_layers:'0',skirt_loops:'0',
  initial_layer_print_height:String(first),initial_layer_line_width:String(line),
  print_sequence:'by layer',spiral_mode:'0',elefant_foot_compensation:'0',
  xy_contour_compensation:'0',xy_hole_compensation:'0',fuzzy_skin:'none'
 }
}

export function earDefaults(settings=earSettings()){
 const {line,native}=settings
 return {kind:native?'ear':'disc',r:Math.max(7,Math.ceil(line*5)),out:0,
  neck:cut(Math.max(1.6,line*3.2)),span:cut(Math.max(2,line*2)),turn:0}
}
export const minRadius=line=>Math.max(2,Math.ceil(line*45)/10)
export const minNeck=line=>Math.max(.7,Math.ceil(line*21)/10)
export function earStyle(point,settings){
 const {kind,r,out,neck,span,turn}=point
 const {line}=settings
 if(!earKinds.includes(kind))throw Error('Art des Haftohrs prüfen.')
 if(kind==='ear'&&settings.native===false)throw Error('Für dieses Profil die Scheibe oder Lasche wählen.')
 if(!between(r,minRadius(line),18))throw Error('Radius außerhalb des druckbaren Bereichs.')
 if(!between(out,0,10.8)||kind!=='tab'&&out>r*.6+.00001)
  throw Error('Kreismitte näher an den Rand rücken. Höchstens 60 % des Radius nach außen versetzen.')
 if(!between(neck,.7,12)||!between(span,.6,12)||!between(turn,-35,35))
  throw Error('Breite, Steglänge oder Winkel der Lasche prüfen.')
 if(kind==='tab'&&(!between(neck,minNeck(line),r*1.45)||span<line*.95))
  throw Error('Abreißsteg breiter als zwei Drucklinien und schmaler als die Scheibe wählen.')
 return {kind,r:cut(r),out:cut(out),neck:cut(neck),span:cut(span),turn:cut(turn)}
}
export function normalizeEar(p,settings){
 if(!p||!Number.isSafeInteger(p.id)||p.id<1||p.id>10000000||
    !between(p.x,-100000,100000)||!between(p.y,-100000,100000)||
    !between(p.nx,-1.0001,1.0001)||!between(p.ny,-1.0001,1.0001)||
    Math.abs(Math.hypot(p.nx,p.ny)-1)>.0005)throw Error('Ungültiger Haftpunkt am Umriss.')
 return {id:p.id,x:cut(p.x),y:cut(p.y),nx:cut(p.nx),ny:cut(p.ny),...earStyle(p,settings)}
}
export function earShape(p){
 const tab=p.kind==='tab'
 const angle=(tab?p.turn:0)*Math.PI/180
 const ux=p.nx*Math.cos(angle)-p.ny*Math.sin(angle),uy=p.ny*Math.cos(angle)+p.nx*Math.sin(angle)
 const advance=tab?p.span+p.r:p.out
 const at=(u,v)=>[p.x+u*ux-v*uy,p.y+u*uy+v*ux]
 const [cx,cy]=at(advance,0)
 const w=p.neck/2
 // The internal end is clipped against the model before extrusion.
 const neck=tab?[at(-w*2,-w),at(advance,-w),at(advance,w),at(-w*2,w)]:[]
 return {...p,cx,cy,ux,uy,neckPath:neck,advance}
}
export function earBox(s,extra=0){
 const x=Math.min(s.cx-s.r,s.x,...s.neckPath.map(p=>p[0]))-extra
 const y=Math.min(s.cy-s.r,s.y,...s.neckPath.map(p=>p[1]))-extra
 const X=Math.max(s.cx+s.r,s.x,...s.neckPath.map(p=>p[0]))+extra
 const Y=Math.max(s.cy+s.r,s.y,...s.neckPath.map(p=>p[1]))+extra
 return {minX:x,minY:y,maxX:X,maxY:Y,w:X-x,d:Y-y}
}
export function inEar(x,y,s,extra=0){
 if((x-s.cx)**2+(y-s.cy)**2<=(s.r+extra)**2)return true
 if(s.kind!=='tab')return false
 const a=x-s.x,b=y-s.y,u=a*s.ux+b*s.uy
 return u>=-s.neck-extra&&u<=s.advance+extra&&Math.abs(b*s.ux-a*s.uy)<=s.neck*.5+extra
}
