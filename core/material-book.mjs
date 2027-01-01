// Product information is independent of slicer profiles and the physical
// inventory. An edit never rewrites spool values or a historical measurement.
export const text=(v,max=120)=>typeof v==='string'?v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').trim().slice(0,max):''
export const label=v=>text(v,280).replace(/\s+/g,' ').toLocaleLowerCase('de-DE')
export const ensure=(ok,message)=>{if(!ok)throw Error(message)}
export const identifier=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,120}$/.test(v)
export const instant=t=>Number.isSafeInteger(t)&&t>=1e11&&t<253402300800000
const data=v=>v!=null&&typeof v==='object'&&!Array.isArray(v)
const validText=(s,max,required=false)=>typeof s==='string'&&s.length<=max&&(!required||!!s.trim())
const range=(n,lo,hi,whole=false)=>Number.isFinite(n)&&n>=lo&&n<=hi&&(!whole||Number.isSafeInteger(n))
const hex=v=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v)
const pad=n=>String(n).padStart(2,'0')
export function decimal(v,caption,lo,hi,required=false,integer=false){
 if(v==null||typeof v==='string'&&!v.trim()){
  ensure(!required,caption+' fehlt.')
  return null
 }
 const raw=typeof v==='number'||typeof v==='string'?String(v).trim():''
 const n=/^-?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(raw)?Number(raw.replace(',','.')):NaN
 ensure(range(n,lo,hi,integer),caption+' prüfen.')
 return n
}

// A date is a local calendar day. A duration is elapsed time. The distinction
// matters over daylight-saving changes and when an old record is reopened.
export function localDay(t){
 const d=new Date(t)
 return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())
}
export function localStamp(t){
 const d=new Date(t)
 return localDay(t)+'T'+pad(d.getHours())+':'+pad(d.getMinutes())+':'+pad(d.getSeconds())
}
// datetime-local cannot encode which occurrence of a repeated hour the user
// means. Show both offsets in that case. Discard gaps and normalized dates.
export function stampChoices(v){
 if(typeof v!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?$/.test(v))return []
 const stamp=v.length===16?v+':00':v
 const utc=Date.parse(stamp+'Z'),local=Date.parse(stamp)
 if(!instant(utc)||!instant(local)||localStamp(local)!==stamp)return []
 const options=new Set([local])
 for(const shift of [-86400000,86400000]){
  const t=utc+new Date(local+shift).getTimezoneOffset()*60000
  if(instant(t)&&localStamp(t)===stamp)options.add(t)
 }
 return [...options].sort((a,b)=>a-b)
}
export function offsetLabel(t){
 const n=-new Date(t).getTimezoneOffset(),v=Math.abs(n)
 return 'UTC'+(n<0?'−':'+')+pad(Math.floor(v/60))+':'+pad(v%60)
}
export function readStamp(v,choice){
 const options=stampChoices(v)
 ensure(options.length,'Lokales Datum und Uhrzeit prüfen.')
 if(options.length===1)return options[0]
 const t=options.find(t=>String(t)===String(choice))
 ensure(t,'Diese Uhrzeit kommt zweimal vor. Gültige Ortszeit auswählen.')
 return t
}
export function dayNumber(v){
 if(typeof v!=='string'||!/^\d{4}-\d\d-\d\d$/.test(v))return null
 const t=Date.parse(v+'T00:00:00Z')
 return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===v?t/86400000:null
}
export const addDays=(v,n)=>new Date((dayNumber(v)+n)*86400000).toISOString().slice(0,10)
export const dayLabel=v=>dayNumber(v)==null?'–':v.split('-').reverse().join('.')

export const templateFields={
 diameter:['Durchmesser',.5,5,'mm'],density:['Dichte',.1,10,'g/cm³'],total:['Nenngewicht',1,200000,'g'],
 tare:['Leerspule',0,30000,'g'],price:['Preis je kg',0,9999,'€'],threshold:['Warnschwelle',0,200000,'g']
}
export const ruleFields={
 maxRH:['Luftfeuchte höchstens',0,100,'% rF'],checkDays:['Sichtprüfung alle',1,3650,'Tage',true],
 dryMaxC:['Filament höchstens',0,1000,'°C'],bodyMaxC:['Spulenkörper höchstens',0,1000,'°C'],
 dryMinMinutes:['Dauer mindestens',1,525600,'min',true],dryMaxMinutes:['Dauer höchstens',1,525600,'min',true],
 nozzleMin:['Düse ab',0,2000,'°C'],nozzleMax:['Düse bis',0,2000,'°C'],
 bedMin:['Bett ab',0,1000,'°C'],bedMax:['Bett bis',0,1000,'°C']
}
const descriptions={brand:80,name:100,article:80,type:32,profile:256,source:280,notes:2400}
const fieldValues=(v,definitions)=>Object.fromEntries(Object.entries(definitions).map(([k,[caption,lo,hi,,whole]])=>
 [k,decimal(v[k],caption,lo,hi,k==='diameter',!!whole)]))
const acceptable=(v,definitions)=>data(v)&&Object.entries(definitions).every(([k,[,lo,hi,,whole]])=>
 v[k]===null?k!=='diameter':range(v[k],lo,hi,!!whole))
function paired(r){
 for(const [a,b,name] of [['nozzleMin','nozzleMax','Düse'],['bedMin','bedMax','Bett'],['dryMinMinutes','dryMaxMinutes','Dauer']])
  ensure(r[a]==null||r[b]==null||r[a]<=r[b],name+' · Untere Grenze liegt über der oberen.')
}
export function templateData(input){
 const info=Object.fromEntries(Object.entries(descriptions).map(([k,n])=>[k,text(input[k],n)]))
 ensure(info.name&&info.type,'Sortenname und Materialart ausfüllen.')
 const color=text(input.color,30).toUpperCase()
 ensure(!color||hex(color),'Farbwert im Format #RRGGBB eingeben.')
 const rules=fieldValues(input.rules||input,ruleFields)
 paired(rules)
 return {...info,color,...fieldValues(input,templateFields),rules}
}
export function fromSpool(s){
 // A template has no remaining balance, location, lot, opening or drying date.
 return Object.fromEntries([...Object.keys(templateFields),'brand','name','type','profile','color'].map(k=>[k,s[k]]))
}
export const templateName=t=>[t.brand,t.name].filter(Boolean).join(' · ')
const productKey=t=>JSON.stringify([label(t.brand),label(t.name),label(t.type),t.diameter,label(t.article)])
export const careKinds={link:'Sorte zugeordnet',unlink:'Zuordnung gelöst',seal:'Original verschlossen',open:'Geöffnet',
 move:'Umgeräumt',air:'Luft gemessen',check:'Sichtprüfung',dry:'Trocknungszyklus'}
const validTemplate=t=>data(t)&&identifier(t.id)&&range(t.revision,1,1e9,true)&&instant(t.created)&&instant(t.updated)&&
 t.updated>=t.created&&typeof t.archived==='boolean'&&Object.entries(descriptions).every(([k,n])=>validText(t[k],n,k==='type'||k==='name'))&&
 (t.color===''||hex(t.color))&&acceptable(t,templateFields)&&acceptable(t.rules,ruleFields)
const optional=(n,lo,hi)=>n===null||range(n,lo,hi)
const optionalDate=v=>v===''||dayNumber(v)!=null
function validEvent(e,spools,templates){
 if(!data(e)||!identifier(e.id)||!identifier(e.group)||typeof e.kind!=='string'||!Object.hasOwn(careKinds,e.kind)||!spools.has(e.spool)||
    !instant(e.at)||!instant(e.logged)||e.at>e.logged||dayNumber(e.day)==null||Math.abs(dayNumber(e.day)-Math.floor(e.at/86400000))>1||
    !validText(e.location,90)||!validText(e.lot,80)||!validText(e.note,600)||!validText(e.source,120))return false
 if(e.template!=null){
  const t=templates.get(e.template)
  if(!t||!range(e.revision,1,t.revision,true))return false
 }else if(e.template!==null||e.revision!==null)return false
 if(e.product!=null&&!validText(e.product,200))return false
 if(['link','unlink'].includes(e.kind)&&(!e.template||e.cancel))return false
 if(e.cancel!=null&&(!data(e.cancel)||!instant(e.cancel.at)||e.cancel.at<e.logged||!validText(e.cancel.note,240,true)))return false
 if(e.change){
  const field={open:'opened',move:'location',dry:'dried'}[e.kind]
  if(!field||e.change.field!==field||!validText(e.change.before,90)||!validText(e.change.after,90,true))return false
  if(field==='location'&&(e.change.before!==e.location||e.change.before===e.change.after))return false
  if(field!=='location'&&(e.change.after!==e.day||!optionalDate(e.change.before)))return false
  if(field==='opened'&&e.change.before)return false
 }
 if(e.kind==='move'||e.kind==='open')return !!e.change
 if(e.kind==='air')return range(e.rh,0,100)&&optional(e.ambient,-150,400)&&optional(e.maxRH,0,100)
 if(e.kind==='check')return ['ok','attention'].includes(e.outcome)
 if(e.kind==='dry'){
  if(!optionalDate(e.baseline)||!range(e.minutes,1,525600,true)||!instant(e.at-e.minutes*60000))return false
  if(!optional(e.temperature,0,1000)||!optional(e.beforeRH,0,100)||!optional(e.afterRH,0,100))return false
  if(!optional(e.dryMaxC,0,1000)||!optional(e.bodyMaxC,0,1000))return false
  if(![e.dryMinMinutes,e.dryMaxMinutes].every(n=>n===null||range(n,1,525600,true)))return false
  paired(e)
 }
 return true
}

// A round contains one observation per roll. A freshly created, sealed
// series shares a key for its link and seal events. In particular, prevent
// contradictory samples becoming a single point on a location chart.
function checkGroup(groups,e){
 const payload={air:[e.location,e.rh,e.ambient],dry:[e.minutes,e.temperature,e.beforeRH,e.afterRH],
  check:[e.outcome],move:[e.change?.after]}[e.kind]
 const signature=JSON.stringify([e.at,e.logged,e.day,e.source,e.note,...(payload||[])])
 if(!groups.has(e.group))groups.set(e.group,{signature,kinds:new Map()})
 const group=groups.get(e.group)
 if(group.signature!==signature)return false
 if(!group.kinds.has(e.kind))group.kinds.set(e.kind,new Set())
 const ids=group.kinds.get(e.kind)
 if(ids.has(e.spool))return false
 ids.add(e.spool)
 return group.kinds.size===1||group.kinds.size===2&&group.kinds.has('link')&&group.kinds.has('seal')
}

// Called before backup restoration. Older workspaces legitimately lack the
// book. Never silently flatten a damaged book to an empty one.
export function assertMaterialBook(inv){
 const b=inv?.materialBook
 if(b==null)return true
 ensure(data(b)&&b.version===1&&Array.isArray(inv.spools)&&['templates','links','events'].every(k=>Array.isArray(b[k])),'Materialbuch · Format oder Version prüfen.')
 const templates=new Map(),products=new Set(),spools=new Set(),assigned=new Set(),events=new Set()
 for(const s of inv.spools||[])if(identifier(s?.id)){
  ensure(!spools.has(s.id),'Materialbuch · Doppelte Spulenkennung.')
  spools.add(s.id)
 }
 for(const t of b.templates){
  ensure(validTemplate(t)&&!templates.has(t.id)&&!products.has(productKey(t)),'Materialbuch · Ungültige oder doppelte Sorte.')
  paired(t.rules)
  templates.set(t.id,t);products.add(productKey(t))
 }
 for(const l of b.links){
  const t=templates.get(l?.template)
  ensure(data(l)&&t&&spools.has(l.spool)&&!assigned.has(l.spool)&&instant(l.at)&&range(l.revision,1,t.revision,true),
   'Materialbuch · Zuordnung von Spule und Sorte prüfen.')
  assigned.add(l.spool)
 }
 const groups=new Map()
 for(const e of b.events){
  ensure(validEvent(e,spools,templates)&&!events.has(e.id)&&checkGroup(groups,e),'Materialbuch · Prüfeintrag ungültig oder mehrfach vorhanden.')
  events.add(e.id)
 }
 for(const {kinds} of groups.values())if(kinds.size===2){
  const links=kinds.get('link'),sealed=kinds.get('seal')
  ensure(links.size===sealed.size&&[...sealed].every(id=>links.has(id)),'Materialbuch · Erfassung der Serie ist unvollständig.')
 }
 return true
}
export function bookOf(inv){
 assertMaterialBook(inv)
 return inv.materialBook||{version:1,templates:[],links:[],events:[]}
}
export function product(b,id){
 const t=b.templates.find(t=>t.id===id)
 ensure(t,'Diese Sorte ist nicht mehr verfügbar.')
 return t
}
export function saveTemplate(inv,input,previous=null,now=Date.now()){
 const b=bookOf(inv),old=previous?product(b,previous.id):null
 ensure(!old||old.revision===previous.revision,'Die Vorlage wurde inzwischen geändert. Erneut öffnen.')
 ensure(instant(now)&&(!old||now>=old.updated),'Datum der Änderung prüfen.')
 const fields=templateData(input)
 const next={id:old?.id||crypto.randomUUID(),revision:(old?.revision||0)+1,created:old?.created||now,
  updated:now,archived:old?.archived||false,...fields}
 ensure(validTemplate(next),'Angaben zur Sorte prüfen.')
 ensure(!b.templates.some(t=>t.id!==next.id&&productKey(t)===productKey(next)),'Diese Sorte ist schon vorhanden. Prüfe auch das Archiv.')
 if(old&&b.links.some(l=>l.template===old.id))ensure(label(old.type)===label(next.type)&&old.diameter===next.diameter,
  'Materialart oder Durchmesser ändern sich. Für andere Rollen eine eigene Sorte anlegen.')
 if(old)b.templates[b.templates.indexOf(old)]=next
 else b.templates.push(next)
 inv.materialBook=b
 return next
}
export function archiveTemplate(inv,t,archive=true,now=Date.now()){
 const b=bookOf(inv),current=product(b,t.id)
 ensure(current.revision===t.revision&&typeof archive==='boolean'&&instant(now)&&now>=current.updated,'Vorlage erneut prüfen.')
 const next={...current,archived:archive,revision:current.revision+1,updated:now}
 ensure(validTemplate(next),'Angaben zur Sorte prüfen.')
 b.templates[b.templates.indexOf(current)]=next
 return next
}
export function physical(inv,id){
 const s=inv.spools.find(s=>s.id===id)
 ensure(s&&identifier(s.id),'Die Spule ist nicht mehr verfügbar.')
 return s
}
export function baseEvent(kind,s,t,group,at,now){
 return {id:crypto.randomUUID(),group,kind,spool:s.id,template:t?.id||null,revision:t?.revision||null,
  product:t?templateName(t):'',at,logged:now,day:localDay(at),location:text(s.location,90),lot:text(s.lot,80),note:'',source:''}
}
export function groupKey(b,key){
 ensure(identifier(key)&&!b.events.some(e=>e.group===key),'Der Vorgang ist schon gespeichert oder die Kennung ist ungültig.')
 return key
}
export function sameReview(previous,current){
 ensure(JSON.stringify(previous)===JSON.stringify(current),'Daten haben sich inzwischen geändert. Angaben erneut prüfen.')
}
