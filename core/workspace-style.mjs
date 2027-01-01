// Deliberately keep appearance profiles separate from machine, job and account state.
export const schemes=['dark','light','night']
export const toolsInBar=['move','rotate','scale','lay','cut','paint','layers','measure','stamp']
export const maxLayouts=24
export const defaultAccents={dark:'#52e0bc',light:'#087c67',night:'#e7ad73'}
const oneOf=(x,values,fallback)=>values.includes(x)?x:fallback
const clock=s=>typeof s==='string'&&/^(?:2[0-3]|[01]\d):[0-5]\d$/.test(s)?s:''
const hex=s=>typeof s==='string'&&/^#[a-f\d]{6}$/i.test(s)?s.toLowerCase():null
const keys=['hints','grid','bedLabel','clearUnderside','shadows','motion','volume']
export const layoutName=name=>typeof name==='string'?name.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim().normalize('NFC').slice(0,55):''
export function normalizeLayout(source,clean){
 const c=source&&typeof source==='object'&&!Array.isArray(source)?source:{}
 const nightStart=clock(c.nightStart)||'21:00',nightEnd=clock(c.nightEnd)||'07:00'
 const out={theme:oneOf(c.theme,schemes,'dark'),systemTheme:c.systemTheme===true,nightSchedule:c.nightSchedule===true&&nightStart!==nightEnd,
  nightStart,nightEnd,accent:hex(c.accent),
  mode:oneOf(c.mode,['easy','advanced','expert'],'easy'),density:oneOf(c.density,['compact','normal','large'],'normal'),
  graphics:c.graphics==='low'?'low':'auto',railSide:c.railSide==='right'?'right':'left',
  railWidth:Number.isInteger(c.railWidth)&&c.railWidth>=310&&c.railWidth<=480?c.railWidth:0,
  hiddenTools:toolsInBar.filter(id=>Array.isArray(c.hiddenTools)&&c.hiddenTools.includes(id))}
 for(const k of keys)out[k]=typeof c[k]==='boolean'?c[k]:k!=='volume'
 const {pins,bindings,show}=clean(c.toolbox)
 out.toolbox={pins:[...pins],bindings:{...bindings},show}
 return out
}
export function normalizeLayouts(items,clean){
 const layouts=[],used=new Set()
 if(!Array.isArray(items))return layouts
 for(const x of items.slice(0,maxLayouts*2)){
  const name=layoutName(x?.name),key=name.toLowerCase()
  if(name&&!used.has(key)&&x.style&&typeof x.style==='object'&&!Array.isArray(x.style)){
   layouts.push({name,style:normalizeLayout(x.style,clean)})
   used.add(key)
   if(layouts.length>=maxLayouts)break
  }
 }
 return layouts
}
export function encodeLayout(name,style,clean){
 const title=layoutName(name)
 if(!title)throw Error('Dem Arbeitsplatz einen Namen geben.')
 return JSON.stringify({format:'Kite Workspace',version:1,name:title,style:normalizeLayout(style,clean)},null,2)
}
export function decodeLayout(bytes,clean){
 if(!bytes?.byteLength||bytes.byteLength>131072)throw Error('Die Arbeitsplatzdatei ist leer oder größer als 128 KiB.')
 let x
 try{x=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}
 catch{throw Error('Eine Arbeitsplatzdatei im JSON-Format wählen.')}
 if(x?.format!=='Kite Workspace'||x.version!==1||!layoutName(x.name)||!x.style||typeof x.style!=='object'||Array.isArray(x.style)||!schemes.includes(x.style.theme))
  throw Error('Keine unterstützte Kite-Arbeitsplatzdatei.')
 return {name:layoutName(x.name),style:normalizeLayout(x.style,clean)}
}
export function nightActive(c,date=new Date()){
 if(!c.nightSchedule)return false
 const a=clock(c.nightStart)||'21:00',b=clock(c.nightEnd)||'07:00'
 const time=String(date.getHours()).padStart(2,'0')+':'+String(date.getMinutes()).padStart(2,'0')
 return a<b?time>=a&&time<b:a>b&&(time>=a||time<b)
}
export function activeScheme(c,dark=false,now=new Date()){
 if(nightActive(c,now))return 'night'
 return c.systemTheme?(dark?'dark':'light'):oneOf(c.theme,schemes,'dark')
}
const channels=value=>value.slice(1).match(/../g).map(x=>parseInt(x,16))
const relative=value=>{
 const a=channels(value).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
 return .2126*a[0]+.7152*a[1]+.0722*a[2]
}
export function contrast(a,b){
 const ca=relative(a),cb=relative(b)
 return (Math.max(ca,cb)+.05)/(Math.min(ca,cb)+.05)
}
// Find the first point on the shade ramp with enough separation from the control surface.
// Keep the original value in the profile so a change of theme is reversible.
export function accentFor(value,scheme){
 const fallback=defaultAccents[scheme]||defaultAccents.dark
 const color=hex(value)||fallback
 const panel=scheme==='light'?'#edf1f5':scheme==='night'?'#201f23':'#252c36'
 const end=scheme==='light'?0:255
 const blend=t=>'#'+channels(color).map(x=>Math.round(x*(1-t)+end*t).toString(16).padStart(2,'0')).join('')
 let accent=color
 for(let i=1;i<=100&&contrast(accent,panel)<4.5;i++)accent=blend(i/100)
 const on=contrast(accent,'#ffffff')>=contrast(accent,'#071219')?'#ffffff':'#071219'
 return {accent,on,adjusted:accent!==color}
}
export const templates=[
 {name:'Basis',icon:'sprout',description:'Einfacher Einstieg',style:{mode:'easy',hiddenTools:['cut','paint','layers','stamp'],toolbox:{pins:['open','shape/gear','guideOverhang','ears/sample','diagnosis','stockTab/rolls']}}},
 {name:'Konstruktion',icon:'ruler',description:'Maße und Passungen',style:{mode:'expert',density:'compact',volume:true,railWidth:374,accent:'#8ac4ff',toolbox:{pins:['precision/measure','precision/wall','precision/align','bores','joints','lattice','trial/fit','inspectMesh']}}},
 {name:'Mehrfarbig',icon:'palette',description:'Farbe und Wechsel',style:{mode:'advanced',railSide:'right',accent:'#c19dff',toolbox:{pins:['channels','syncColors','tool/paint','flushDialog','optimizeMaterial','stockTab/rolls','materialBook','materialLab']}}},
 {name:'Handwerk',icon:'wrench',description:'Serien und Schilder',style:{mode:'advanced',theme:'light',accent:'#036c83',toolbox:{pins:['plaque','plaque/qr','tool/stamp','pattern','nest','costDialog','photoRelief','library']}}},
 {name:'Nachtschicht',icon:'moon',description:'Ruhige Darstellung',style:{theme:'night',mode:'advanced',motion:false,shadows:false,bedLabel:false,graphics:'low',toolbox:{pins:['imprint','analyzeBearing','diagnosis','stockTab/rolls','openDesk','notifications']}}}
]
