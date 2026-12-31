const round=v=>Math.round(v*100000)/100000
const valid=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi
export const axisDistance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
export const braceLimit=24

export function braceSettings(values={}){
 const nozzle=Number(values.nozzle??.4)
 const line=Number(values.line??nozzle*1.05)
 const layer=Number(values.layer??.2),first=Number(values.first??layer)
 const gap=Number(values.gap??1)
 if(!valid(nozzle,.15,1.5)||!valid(line,.12,2.4)||!valid(layer,.035,1)||!valid(first,.035,1.5))
  throw Error('Düse, Linienbreite und feste Schichthöhe prüfen.')
 if(!Number.isInteger(gap)||gap<1||gap>3)throw Error('Eine bis drei freie Schichten wählen.')
 if(gap*layer>2)throw Error('Für die Auflageprüfung höchstens 2 mm Luftspalt einstellen.')
 if(!valid(layer/line,.08,.91))throw Error('Für diese Linienbreite eine passende Schichthöhe wählen.')
 const neck=Number(values.neck??round(3.2*line))
 const stem=Number(values.stem??round(6.6*line))
 const foot=Number(values.foot??round(Math.max(6,17*line)))
 if(!valid(neck,line*2.7,line*6))throw Error('Die Sollbruchstelle braucht 2,7 bis 6 Linienbreiten.')
 if(!valid(stem,Math.max(neck+1.25*line,line*5),Math.max(14,14*line)))throw Error('Den Stamm breiter als den Hals und mindestens fünf Linien breit anlegen.')
 if(!valid(foot,stem+3*line,Math.max(32,line*32)))throw Error('Der Fuß muss mindestens drei Linienbreiten breiter als der Stamm sein.')
 const slope=Math.min(.72,line*.36/layer)
 return {nozzle,line,layer,first,gap,neck,stem,foot,slope}
}

// A study owns the process of its copy. Object-specific height ranges,
// support paint and overrides must not change its layer sequence.
export function braceProcess(settings,automatic=false){
 const {first,layer,gap}=braceSettings(settings)
 const fixed={layer_height:String(layer),initial_layer_print_height:String(first),raft_layers:'0',
  enable_support:'0',make_overhang_printable:'0',spiral_mode:'0',print_sequence:'by layer',thick_bridges:'0',
  brim_type:'no_brim',brim_width:'0',xy_hole_compensation:'0',xy_contour_compensation:'0',
  elefant_foot_compensation:'0',slice_closing_radius:'0.02'}
 return automatic?{...fixed,enable_support:'1',support_type:'normal(auto)',support_style:'default',
  support_on_build_plate_only:'1',bridge_no_support:'0',support_threshold_angle:'45',
  independent_support_layer_height:'0',support_top_z_distance:String(round(gap*layer))}:fixed
}

export function braceHead(contact,settings,angle=0){
 const {neck,line}=settings
 const shape=contact.shape??'pad'
 if(!['pin','pad','bridge'].includes(shape))throw Error('Form der Auflage wählen.')
 const r=Math.max(neck*.5+line*.16,line*(shape==='pin'?1.7:shape==='pad'?3:2.35))
 const half=shape==='bridge'?Number(contact.span??Math.max(6,line*12))*.5:r
 const turn=shape==='bridge'?Number(contact.turn??angle):0
 if(!valid(half,r,Math.max(14,r))||!valid(turn,-360,360))throw Error('Länge und Richtung des Auflagestegs prüfen.')
 return {shape,r,half,turn}
}

export function newBrace(id,{x,y,z},settings,shape='pad'){
 const p={id,x:round(x),y:round(y),z:round(z),shape,span:round(Math.min(28,Math.max(6,settings.line*12))),turn:null}
 return {id,style:'round',base:{x:p.x,y:p.y},fork:65,contacts:[p]}
}
export function normalizeBraces(families){
 if(!Array.isArray(families)||families.length>braceLimit)throw Error('Bis zu '+braceLimit+' Stützpunkte wählen.')
 const familyIds=new Set(),ids=new Set()
 const key=k=>Number.isSafeInteger(k)&&k>0
 const vector=p=>p&&valid(p.x,-100000,100000)&&valid(p.y,-100000,100000)
 for(const f of families){
  if(!f||!key(f.id)||familyIds.has(f.id)||!vector(f.base)||!['round','rib','hollow'].includes(f.style)||
   !valid(f.fork,0,100)||!Array.isArray(f.contacts)||!f.contacts.length||f.contacts.length>6)
   throw Error('Je Stamm einen bis sechs Kontakte mit gültiger Fußposition wählen.')
  familyIds.add(f.id)
  for(const p of f.contacts){
   if(!key(p.id)||ids.has(p.id)||!vector(p)||!valid(p.z,0,100000))throw Error('Kontaktposition prüfen.')
   ids.add(p.id)
  }
 }
 if(ids.size>braceLimit)throw Error('Bis zu '+braceLimit+' Stützpunkte wählen.')
 return ids.size
}
