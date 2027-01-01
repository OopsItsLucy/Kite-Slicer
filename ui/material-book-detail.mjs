import {S,h,ic,ib,btn,chip,tag,fmt,grams,date,hint,shortMat} from './base.mjs'
import {bed} from './document.mjs'
import {labContext} from '../core/lab-plan.mjs'
import {templateName,careKinds,dayLabel,offsetLabel} from '../core/material-book.mjs'
import {eventNotes,eventSummary,packagingNames} from '../core/storage-care.mjs'
import {profileCheck} from '../core/material-book-report.mjs'
import {units,plural,stack,identity,badge,facts,note,fieldRow,materialTitle,rollMark,packaging,methodIcon,careRow,eventRow,rowList,chart} from './material-book-view.mjs'

const section=(title,body,action='')=>'<section class="mb-section"><div class="line"><h3>'+h(title)+'</h3>'+action+'</div>'+body+'</section>'
const explain=v=>'<small>'+h(v)+'</small>'
const range=(min,max,u)=>min==null&&max==null?'–':min==null?'Bis '+units(max,u):max==null?'Ab '+units(min,u):units(min)+' – '+units(max,u)
const properties=rows=>'<div class="mb-properties">'+rows.map(([k,v])=>fieldRow(k,v)).join('')+'</div>'
const warn=messages=>messages.length?'<div class="mb-warning">'+ic('triangle-alert',17)+'<div>'+messages.map(m=>'<p>'+h(m)+'</p>').join('')+'</div></div>':''
const heading=(mark,a,b,tools='')=>'<div class="line mb-heading">'+identity(mark,a,b)+'<div class="row wrap">'+tools+'</div></div>'
const action=(kind,id,title='')=>btn('mbRound',title||careKinds[kind],methodIcon[kind],'small',kind+'@'+id)
const dual=v=>v==null?'–':units(v,'°C')

function datasheet(t){
 const r=t.rules
 const base=properties([['Dichte',units(t.density,'g/cm³')],['Nenngewicht',units(t.total,'g')],['Leerspule',units(t.tare,'g')],
  ['Preis je kg',units(t.price,'€',2)],['Warnschwelle',units(t.threshold,'g')],['Materialprofil',shortMat(t.profile)||'–']])
 const limits=properties([['Lagerluft bis',units(r.maxRH,'% rF')],['Sichtprüfung alle',units(r.checkDays,'Tage')],
  ['Trocknung · Filament bis',dual(r.dryMaxC)],['Trocknung · Spulenkörper bis',dual(r.bodyMaxC)],
  ['Dauer laut Datenblatt',range(r.dryMinMinutes,r.dryMaxMinutes,'min')],['Düse',range(r.nozzleMin,r.nozzleMax,'°C')],['Bett',range(r.bedMin,r.bedMax,'°C')]])
 const source=(t.source?stack('Quelle oder Stand',t.source):explain('Keine Quelle angegeben.'))+note(t.notes)
 return section('Vorlage für neue Spulen',base)+section('Eigene Angaben zum Material',limits+source,
  tag('Version '+t.revision+' · '+date(t.updated)))
}
export function gradeDetail(s,id){
 const group=s.index.grades.find(v=>v.t.id===id)
 if(!group)throw Error('Diese Sorte wurde geändert. Materialbuch erneut öffnen.')
 const {t,totals:n,members,stale}=group
 const tools=(t.archived?tag('Archiviert'):'')+btn('mbEdit','Bearbeiten','pencil','small',id)+
  ib('mbClone','copy-plus','Als neue Sorte kopieren',id)+ib('mbArchive',t.archived?'archive-restore':'archive',t.archived?'Wieder aktivieren':'Archivieren',id)
 const title=heading(t.color?chip(t.color,'','big'):badge('book-open'),templateName(t),materialTitle(t),tools)
 const summary=facts([['Vorrat',grams(n.grams),plural(n.count,'aktive Spule','aktive Spulen')],['Geöffnet oder angebrochen',fmt(n.open,0)],
  ['Original verschlossen',fmt(n.sealed,0),n.unknown?fmt(n.unknown,0)+' mit unbekanntem Status':''],['Jetzt prüfen',fmt(n.due,0)]])
 const problem=stale?hint(plural(stale,'Spule passt','Spulen passen')+' nicht zur Vorlage. Diese Bestände zählen hier nicht mit.','triangle-alert','warn'):''
 const visible=members.toSorted((a,b)=>+!!b.match?.problem-+!!a.match?.problem||+b.active-+a.active||+b.due-+a.due).slice(0,6)
 const list=visible.length?rowList(visible.map(careRow).join('')):explain('Noch keine Rollen zugeordnet. Neue Spulen anlegen oder vorhandene Bestände ohne Umbuchung übernehmen.')
 const action=members.length?btn('mbMembers','In der Lagerpflege öffnen','arrow-right','small ghost',id):''
 const foot=(members.length?btn('mbRecords','Protokoll','history','ghost small',id):'')+
  (t.archived?btn('mbArchive','Aktivieren','archive-restore','primary',id):
   btn('mbExisting','Spulen zuordnen','link-2','',id,'',!s.index.rows.some(v=>!v.s.archived))+btn('mbCreate','Neue Spulen','plus','primary',id))
 return {title:'Filamentsorte',subtitle:'Herstellerdaten und zugehöriger Bestand',body:title+summary+problem+section('Zugeordnete Rollen',list,action)+datasheet(t),foot}
}
function linkedProfile(r){
 if(!r.grade||!S.tools.some(t=>t.spool===r.s.id))return ''
 let cards
 try{
  cards=profileCheck(r,labContext({meta:S.meta,setup:S.setup,spools:S.inventory.spools,area:bed()}).materials)
 }catch{return hint('Die Projektwerte konnten gerade nicht gelesen werden. Prüfe das aktive Profil.','triangle-alert','warn')}
 return section('Projekt und eigenes Datenblatt',cards.map(c=>{
  const line=c.lines.map(l=>'<div class="mb-compare'+(l.outside?' mb-flag':'')+'">'+
   fieldRow(l.label,dual(l.value))+explain('Vorlage · '+range(l.min,l.max,'°C'))+
   (l.outside?tag('Außerhalb','warn'):l.known?tag('Im Bereich'):'')+'</div>').join('')
  return stack('Platz '+c.slot+' · '+shortMat(c.material),'Düse '+units(c.nozzle,'mm'))+warn(c.alerts)+'<div class="mb-comparison">'+line+'</div>'
 }).join('')+explain('Verglichen werden gespeicherte Sollwerte. Gerätefreigaben und Messwerte am Drucker bleiben separat.'),
  btn('mbLab','Materiallabor','flask-conical','small',r.s.id))
}
function selectedGrade(v){
 const t=v.t
 const content=t?identity(t.color?chip(t.color):badge('book-marked'),templateName(t),materialTitle(t)):
  stack('Noch keine Sorte zugeordnet','Vorhandene Rollen behalten ihre eigenen Werte und Buchungen.')
 const actions=(t?btn('mbGrade','Datenblatt','book-open','small',t.id):'')+
  (!v.s.archived?btn('mbAssign',t?'Sorte ändern':'Sorte wählen','link-2','small',v.s.id)+
   (!t?btn('mbFrom','Vorlage anlegen','copy-plus','small',v.s.id):ib('mbUnbind','unlink','Zuordnung lösen',v.s.id)):'')
 return '<div class="line mb-info">'+content+'<div class="row wrap">'+actions+'</div></div>'
}
function stockData(v){
 const n=v.s
 const began=v.state==='open'?dayLabel(n.opened):v.state==='used'?'Öffnungsdatum offen':n.opened?dayLabel(n.opened):''
 return facts([['Verpackung',packagingNames[v.state],began],['Lagerort',v.location||'–',n.lot?'Charge '+n.lot:''],
  ['Luft zuletzt',units(v.air?.rh,'% rF'),v.air?date(v.air.at,true):'Kein zugehöriger Wert'],
  ['Nächste Sichtprüfung',dayLabel(v.dueDate),v.basis?'Ab '+dayLabel(v.basis):'']])
}
function operations(v){
 if(!v.active)return ''
 const id=v.s.id
 const buttons=[action('air',id,'Luft messen'),action('check',id,'Sichtprüfung'),action('dry',id,'Trocknung eintragen'),action('move',id,'Ort ändern')]
 if(!v.s.opened)buttons.push(action('open',id,'Öffnung eintragen'))
 if(v.state==='unknown'&&v.s.remaining===v.s.total&&!v.s.opened&&!v.s.dried)buttons.push(action('seal',id,'Original verschlossen'))
 return '<div class="row wrap mb-operations">'+buttons.join('')+'</div>'
}
function measurements(v){
 const readings=v.valid.filter(e=>e.kind==='air'&&e.location===v.location&&(!v.move||e.at>=v.move.at)).reverse()
 const limit=v.grade?.rules.maxRH
 const humidity=v.air?stack(units(v.air.rh,'% rF')+(v.air.ambient!=null?' · '+units(v.air.ambient,'°C'):''),date(v.air.at,true)):
  stack('Keine zugehörige Messung',v.latest?'Der letzte Wert gehört zu einem früheren Lagerort.':'Nur die Luft an diesem Lagerort erfassen.')
 const cap=limit==null?'Kein Luftfeuchtelimit hinterlegt.':'Eingetragenes Limit · '+units(limit,'% rF')+'.'
 const climate='<div class="mb-place"><div>'+humidity+explain(cap+' Die Luftmessung ist keine Messung der Feuchte im Filament.')+'</div>'+
  chart(readings)+'</div>'
 const cycle=v.dry&&v.s.dried===v.dry.day?eventSummary(v.dry):null
 const log=properties([['Sichtprüfung',v.check?dayLabel(v.check.day)+' · '+eventSummary(v.check):'–'],
  ['Prüfintervall',units(v.grade?.rules.checkDays,'Tage')],['Getrocknet',dayLabel(v.s.dried)],
  ['Letzter Zyklus',cycle||'–']])
 return section('Lagerbedingungen',climate+log)
}
export function spoolDetail(s,id){
 const v=s.index.byId.get(id)
 if(!v)throw Error('Spule erneut öffnen.')
 const heading='<div class="line mb-heading">'+rollMark(v.s)+
  '<div class="row wrap">'+(v.s.archived?tag('Archiviert'):packaging(v))+btn('mbStock','Spulendetails','spool','small',id)+'</div></div>'
 const status=warn(v.reasons.map(x=>x.message))
 const events=v.history.slice(0,6)
 const history=events.length?section('Letzte Einträge',rowList(events.map(e=>eventRow(s.index,e)).join('')),
  btn('mbSpoolLog','Alle anzeigen','history','small ghost',id)):''
 return {title:'Lagerpflege',subtitle:'Angaben zu einer einzelnen Rolle',body:heading+selectedGrade(v)+stockData(v)+status+
  operations(v)+measurements(v)+linkedProfile(v)+history,foot:btn('mbTab','Alle Spulen','warehouse','ghost','care')}
}
export function eventDetail(s,id){
 const e=s.index.events.find(e=>e.id===id)
 if(!e)throw Error('Eintrag nicht mehr verfügbar.')
 const v=s.index.byId.get(e.spool),t=s.index.templates.get(e.template)
 const related=s.index.events.filter(a=>a.group===e.group&&a.kind===e.kind)
 const head=heading(badge(methodIcon[e.kind]),careKinds[e.kind],date(e.at,true)+' · '+offsetLabel(e.at),e.cancel?tag('Berichtigt'):tag('Protokolliert'))
 const key=properties([['Rolle',v.s.name],['Charge beim Eintrag',e.lot||'–'],['Lagerort beim Eintrag',e.location||'–'],
  ['Sorte',t?(e.product||templateName(t))+' · Version '+e.revision:'–'],['Quelle oder Messgerät',e.source||'–'],['Erfasst',date(e.logged,true)]])
 const feedback=e.cancel?hint('Berichtigt am '+date(e.cancel.at,true)+' · '+e.cancel.note,'archive'):warn(eventNotes(e))
 let extra=''
 if(e.kind==='dry'){
  extra=properties([['Beginn',date(e.at-60000*e.minutes,true)],['Ende',date(e.at,true)],['Luft vorher',units(e.beforeRH,'% rF')],
   ['Luft nachher',units(e.afterRH,'% rF')],['Filament bis',dual(e.dryMaxC)],['Spulenkörper bis',dual(e.bodyMaxC)],
   ['Dauer laut Vorlage',range(e.dryMinMinutes,e.dryMaxMinutes,'min')]])
 }else if(e.kind==='air')extra=fieldRow('Eingetragenes Limit beim Erfassen',units(e.maxRH,'% rF'))
 const group=related.length>1?section('Gemeinsamer Vorgang · '+plural(related.length,'Rolle','Rollen'),'<div class="mb-related">'+
  related.map(x=>{const r=s.index.byId.get(x.spool);return btn('mbSpool',r.s.name+(x.cancel?' · berichtigt':''),'spool','small',x.spool)}).join('')+'</div>'):''
 const foot=(!e.cancel&&!['link','unlink'].includes(e.kind)&&!v.s.archived?btn('mbCancel','Eintrag berichtigen','undo-2','',id):'')+
  btn('mbSpool','Zur Spule','spool','primary',v.s.id)
 return {title:'Eintrag im Protokoll',subtitle:'Lokale Dokumentation',body:head+section(eventSummary(e),extra+feedback+note(e.note))+key+group,foot}
}
