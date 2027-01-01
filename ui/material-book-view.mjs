import {h,ic,ib,btn,act,opt,chip,empty,tag,fmt,grams,date} from './base.mjs'
import {templateName,careKinds,dayLabel} from '../core/material-book.mjs'
import {careTotals,careRows,gradeRows,careEvents,eventNotes,eventSummary,packagingNames} from '../core/storage-care.mjs'
import {locationSummary} from '../core/material-book-report.mjs'
import {interval} from '../core/stats.mjs'

const pageSize=10
export const units=(n,unit='',digits=3)=>Number.isFinite(n)?fmt(n,digits)+(unit?' '+unit:''):'–'
export const plural=(n,one,many)=>fmt(n,0)+' '+(n===1?one:many)
export const stack=(a,b='',cls='')=>'<span class="mb-stack '+cls+'"><b>'+h(a)+'</b>'+(b?'<small>'+h(b)+'</small>':'')+'</span>'
export const badge=(icon,cls='')=>'<span class="mb-icon '+cls+'">'+ic(icon,20)+'</span>'
export const identity=(mark,a,b)=>'<span class="mb-name">'+mark+stack(a,b)+'</span>'
export const facts=(values,cls='')=>'<div class="mb-facts '+cls+'">'+values.map(([k,v,s])=>
 '<div><small>'+h(k)+'</small><b>'+h(v)+'</b>'+(s?'<small>'+h(s)+'</small>':'')+'</div>').join('')+'</div>'
export const fieldRow=(label,value)=>'<div class="mb-field"><small>'+h(label)+'</small><b>'+h(value)+'</b></div>'
export const note=v=>v?'<p class="mb-text">'+h(v)+'</p>':''
export const methodIcon={link:'link-2',unlink:'unlink',seal:'package-check',open:'package-open',move:'map-pin',air:'droplets',dry:'thermometer',check:'eye'}
export const packaging=v=>tag(packagingNames[v.state],v.state==='sealed'?'good':'')
export const materialTitle=t=>[t.type,units(t.diameter,'mm'),t.article].filter(Boolean).join(' · ')
const rollTitle=s=>[s.code,s.lot&&'Charge '+s.lot,s.type,grams(s.remaining)].filter(Boolean).join(' · ')
export const rollMark=s=>identity(chip(s.color),s.name,rollTitle(s))
export const select=(key,label,values,current)=>'<select data-f="mbFilter" name="'+key+'" aria-label="'+h(label)+'">'+
 values.map(([k,v])=>opt(k,v,current)).join('')+'</select>'
export const activeTabs=[['grades','Sorten','library-big'],['care','Lagerpflege','warehouse'],['log','Protokoll','history']]
const filterOptions={
 grades:[['','Aktive Sorten'],['stock','Mit Vorrat'],['empty','Ohne Vorrat'],['due','Prüfbedarf'],['archive','Archiv']],
 care:[['','Aktive Spulen'],['due','Jetzt prüfen'],['soon','Nächste 7 Tage'],['humidity','Luft prüfen'],['open','Geöffnet oder angebrochen'],
  ['sealed','Original verschlossen'],['unknown','Status unbekannt'],['unlinked','Ohne passende Sorte'],['empty','Leere Spulen'],['archive','Archiv']],
 log:[['','Alle Pflegeeinträge'],['all','Pflege und Zuordnung'],['alerts','Auffälligkeiten'],['air','Luftmessung'],['dry','Trocknung'],['check','Sichtprüfung'],
  ['open','Öffnung'],['seal','Verpackung'],['move','Ortswechsel'],['membership','Sortenzuordnung'],['cancelled','Berichtigt']]
}
export function nav(s){
 const tabs=activeTabs.map(([key,title,icon])=>'<button type="button" class="mb-tab" aria-pressed="'+(s.tab===key)+'"'+act('mbTab',key)+'>'+
  ic(icon,16)+h(title)+(key==='care'&&s.index.totals.due?'<em>'+s.index.totals.due+'</em>':'')+'</button>').join('')
 const create=s.tab==='grades'?(s.index.grades.length?btn('mbNew','Sorte anlegen','plus','primary'):''):
  btn('mbRound',s.tab==='care'?'Messrunde':'Eintrag ergänzen',s.tab==='care'?'droplets':'plus','primary',s.tab==='care'?'air':'check','',!s.index.totals.count)
 return '<div class="line mb-top"><div class="mb-tabs" role="group" aria-label="Ansicht">'+tabs+'</div>'+create+'</div>'
}
export function toolbar(s){
 const f=s.filters[s.tab],locations=s.locations
 const places=[['','Alle Lagerorte'],['none','Ohne Ort'],...locations.map(v=>['at:'+v.name,v.name])]
 const query=s.tab==='grades'?'Hersteller, Sorte, Artikel …':s.tab==='care'?'Spule, Charge, Ort, Sorte …':'Spule, Messgerät, Notiz …'
 const choose=select('filter','Auswahl',filterOptions[s.tab],f.filter)
 const location=s.tab!=='grades'?select('place','Lagerort',places,f.place):''
 const period=s.tab==='log'?select('period','Zeitraum',[[0,'Alle Zeiten'],[7,'7 Tage'],[30,'30 Tage'],[90,'90 Tage'],[365,'1 Jahr']],f.period):''
 const other=s.tab==='grades'?btn('mbFrom','Aus Spule übernehmen','copy-plus','small','','',!s.index.rows.some(v=>!v.s.archived)):''
 const scope=f.template&&s.index.templates.get(f.template),spool=f.spool&&s.index.byId.get(f.spool)?.s
 const chip=scope||spool?'<div class="line mb-scope">'+(scope?identity(ic('book-open',17),templateName(scope),materialTitle(scope)):rollMark(spool))+
  btn('mbReset','Filter lösen','x','small ghost')+'</div>':''
 return chip+'<div class="mb-filters"><label class="search">'+ic('search',15)+
  '<input type="search" data-f="mbQuery" aria-label="Suche" maxlength="160" placeholder="'+query+'" value="'+h(f.query)+'"></label>'+
  choose+location+period+other+'</div>'
}
export const selectedPlace=f=>f.place==='none'?'':f.place.startsWith('at:')?f.place.slice(3):null
export function selectedRows(s){
 const f=s.filters[s.tab]
 if(s.tab==='grades')return gradeRows(s.index,f)
 const options={...f,location:selectedPlace(f)}
 if(s.tab==='care')return careRows(s.index,options)
 const [from,to]=interval(+f.period)
 return careEvents(s.index,options).filter(e=>e.at>=from&&e.at<to)
}

function swatches(v){
 const colors=new Set(v.assigned.filter(row=>row.active).map(row=>row.s.color))
 if(!colors.size&&v.t.color)colors.add(v.t.color)
 return colors.size?'<span class="mb-swatches">'+[...colors].slice(0,5).map(c=>chip(c)).join('')+
  (colors.size>5?'<small>+'+(colors.size-5)+'</small>':'')+'</span>':badge('book-marked')
}
function gradeCard(v){
 const {t,totals:n}=v
 const title=t.brand||'Hersteller offen'
 const status=t.archived?tag('Archiviert'):v.stale?tag(v.stale+' Zuordnung prüfen','warn'):n.due?tag(n.due+' prüfen','warn'):''
 const stock=n.count?plural(n.count,'Spule','Spulen')+' · '+grams(n.grams):'Noch kein Vorrat'
 return '<button type="button" class="mb-grade"'+act('mbGrade',t.id)+'>'+
  '<span class="line"><small>'+h(title)+'</small>'+status+'</span>'+
  '<span class="line">'+stack(t.name,materialTitle(t))+swatches(v)+'</span>'+
  '<span class="line mb-stock">'+stack(stock,n.count?[n.open+' angebrochen',n.sealed+' verschlossen',n.unknown?n.unknown+' unklar':''].filter(Boolean).join(' · '):'Vorlage für die nächste Rolle')+
  ic('chevron-right',17)+'</span></button>'
}
function stockSummary(n){
 return facts([['Spulen mit Rest',fmt(n.count,0),grams(n.grams)+' gesamt'],['Geöffnet oder angebrochen',fmt(n.open,0)],
  ['Original verschlossen',fmt(n.sealed,0),n.unknown?fmt(n.unknown,0)+' mit unbekanntem Status':''],['Jetzt prüfen',fmt(n.due,0),n.soon?fmt(n.soon,0)+' in den nächsten 7 Tagen':'']])
}
function library(s,items){
 const n=s.index.totals
 if(!s.index.grades.length)return '<section class="mb-empty">'+badge('book-plus')+
  '<h3>Deine erste Filamentsorte</h3><p>Lege die Angaben vom Etikett und aus dem Datenblatt einmal an. Damit kannst du neue Spulen erfassen und vorhandene Rollen zuordnen.</p>'+
  '<div class="row wrap">'+btn('mbNew','Eigene Vorlage','plus','primary')+(n.count?btn('mbFrom','Aus einer Spule übernehmen','copy-plus'):'')+'</div>'+
  '<small>Gewichte, Chargen und Kaufpreise bleiben bei jeder einzelnen Spule.</small></section>'
 const unbound=n.unlinked?'<div class="line mb-info">'+identity(ic('link-2',18),plural(n.unlinked,'Spule ohne passende Sorte','Spulen ohne passende Sorte'),
  'Vorhandene Rollen kannst du in der Sortenansicht gesammelt zuordnen.')+btn('mbUnlinked','Ansehen','arrow-right','small ghost')+'</div>':''
 return unbound+(items.length?'<div class="mb-products">'+items.map(gradeCard).join('')+'</div>':noMatches())
}
const noMatches=()=>empty('search-x','Keine passenden Einträge','Ändere die Suche oder die Auswahl.',btn('mbReset','Filter lösen','rotate-ccw'))
export function careRow(v){
 const due=v.due?tag('Jetzt prüfen','warn'):v.s.archived?tag('Archiviert'):v.soon?tag('Bald fällig'):packaging(v)
 const status=v.due?v.reasons[0].message:v.dueDate?'Nächste Sichtprüfung · '+dayLabel(v.dueDate):v.s.archived?'':v.t?templateName(v.t):'Keine Sorte zugeordnet'
 const measured=v.air?stack(units(v.air.rh,'% rF'),dayLabel(v.air.day)):stack('–','Ohne Messung')
 return '<button type="button" class="mb-row mb-roll"'+act('mbSpool',v.s.id)+'>'+rollMark(v.s)+
  stack(v.location||'Ohne Ort',v.due||v.s.archived||v.soon?packagingNames[v.state]:v.s.brand)+measured+
  '<span class="mb-progress">'+due+(status?'<small>'+h(status)+'</small>':'')+'</span>'+ic('chevron-right',16)+'</button>'
}
export function eventRow(index,e){
 const s=index.byId.get(e.spool).s
 const status=e.cancel?tag('Berichtigt'):eventNotes(e).length?tag('Prüfen','warn'):''
 const title=[e.location,e.lot&&'Charge '+e.lot].filter(Boolean).join(' · ')
 return '<button type="button" class="mb-row mb-event'+(e.cancel?' mb-void':'')+'"'+act('mbEvent',e.id)+'>'+
  identity(ic(methodIcon[e.kind],18),careKinds[e.kind],date(e.at,true))+identity(chip(s.color),s.name,title)+
  '<span class="mb-progress"><b>'+h(eventSummary(e))+'</b>'+status+'</span>'+ic('chevron-right',16)+'</button>'
}
export const rowList=html=>'<div class="mb-list">'+html+'</div>'

// Spacing reflects elapsed time. Only actual measurements are drawn. Shared
// rounds appear once per location and there is no interpolated humidity.
export function chart(samples){
 const data=samples.slice(-24)
 if(data.length<2)return ''
 const first=data[0].at,last=data.at(-1).at
 const x=(t,i)=>first===last?50+458*i/(data.length-1):50+458*(t-first)/(last-first)
 const y=n=>12+(100-n)*.66
 const grid=[0,50,100].map(n=>'<text x="0" y="'+(y(n)+4)+'">'+n+' %</text><line x1="44" x2="516" y1="'+y(n)+'" y2="'+y(n)+'"/>').join('')
 const marks=data.map((p,i)=>'<circle cx="'+x(p.at,i)+'" cy="'+y(p.rh)+'" r="4"><title>'+h(date(p.at,true)+' · '+units(p.rh,'% rF'))+'</title></circle>').join('')
 return '<div class="mb-chart"><svg viewBox="0 0 520 92" role="img" aria-label="Relative Luftfeuchtigkeit in zeitlichem Abstand">'+grid+marks+'</svg>'+
  '<small>'+h(date(first,true))+'</small><small>'+h(date(last,true))+'</small></div>'
}
function location(s){
 const place=selectedPlace(s.filters.care),area=place&&s.locations.find(v=>v.name===place)
 if(!area)return ''
 const last=area.last,desc=last?units(last.rh,'% rF')+(last.ambient!=null?' · '+units(last.ambient,'°C'):''):'Noch keine Messung'
 return '<section class="mb-place">'+
  '<div>'+identity(badge('warehouse'),area.name,plural(area.rows.length,'aktive Spule','aktive Spulen'))+
  stack(desc,last?'Letzte Ortsmessung · '+date(last.at,true):'Luftwerte vor Ort eingeben')+
  '<small>'+h(area.samples.length>1?'Bis zu 24 Messungen, eine je Messrunde. ':'')+'Gemeinsame Messungen gelten nur für die gewählten Spulen.</small></div>'+
  chart(area.samples)+'</section>'
}
function care(s,items,visible){
 const n=careTotals(items)
 return location(s)+(items.length?stockSummary(n)+rowList(visible.map(careRow).join('')):
  s.index.rows.length?noMatches():empty('spool','Noch keine Spulen','Lege in der Sortenansicht eine Vorlage an oder erfasse eine Spule im Filamentlager.',btn('mbTab','Sorten','library-big','','grades')))
}
function log(s,items,visible){
 if(!items.length)return s.index.events.some(e=>!['link','unlink'].includes(e.kind))||s.filters.log.filter?noMatches():
  empty('clipboard-list','Noch keine Pflegeeinträge','Erfasse eine Luftmessung, eine Sichtprüfung oder einen abgeschlossenen Trocknungszyklus.',btn('mbTab','Lagerpflege','warehouse','','care'))
 return rowList(visible.map(e=>eventRow(s.index,e)).join(''))
}
export function listing(s){
 const items=selectedRows(s)
 s.page=Math.max(0,Math.min(s.page,Math.ceil(items.length/pageSize)-1))
 const start=s.page*pageSize,visible=items.slice(start,start+pageSize)
 const next=start+visible.length
 const counter=s.tab==='grades'?'Sorten':s.tab==='care'?'Spulen':'Einträge'
 const summary=items.length?'<div class="line mb-index"><small>'+h(fmt(start+1,0)+'–'+fmt(next,0)+' von '+fmt(items.length,0)+' · '+counter)+'</small>'+
  (items.length>pageSize?'<div class="row gap6">'+ib('mbNext','chevron-left','Zurückblättern',-1,'',!start)+ib('mbNext','chevron-right','Weiterblättern',1,'',next===items.length)+'</div>':'')+'</div>':''
 const body=s.tab==='grades'?library(s,visible):s.tab==='care'?care(s,items,visible):log(s,items,visible)
 return {html:body+summary,disabled:!items.length}
}
export const refreshLocations=s=>{s.locations=locationSummary(s.index)}
