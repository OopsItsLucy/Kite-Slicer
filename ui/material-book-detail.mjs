import {lx,uiLanguage} from './language.mjs'
import {S,h,ic,ib,btn,chip,tag,fmt,grams,date,hint,shortMat} from './base.mjs'
import {plateSetup} from './document.mjs'
import {bed} from './document.mjs'
import {labContext} from '../core/lab-plan.mjs'
import {templateName,careKinds,dayLabel,offsetLabel} from '../core/material-book.mjs'
import {eventNotes,eventSummary,packagingNames} from '../core/storage-care.mjs'
import {profileCheck} from '../core/material-book-report.mjs'
import {units,plural,stack,identity,badge,facts,note,fieldRow,materialTitle,rollMark,packaging,methodIcon,careRow,eventRow,rowList,chart} from './material-book-view.mjs'

const section=(title,body,action='')=>'<section class="mb-section"><div class="line"><h3>'+h(title)+'</h3>'+action+'</div>'+body+'</section>'
const explain=v=>'<small>'+h(v)+'</small>'
const range=(min,max,u)=>min==null&&max==null?'–':min==null?(lx('Bis')+' ')+units(max,u):max==null?(lx('Ab')+' ')+units(min,u):units(min)+' – '+units(max,u)
const properties=rows=>'<div class="mb-properties">'+rows.map(([k,v])=>fieldRow(k,v)).join('')+'</div>'
const warn=messages=>messages.length?'<div class="mb-warning">'+ic('triangle-alert',17)+'<div>'+messages.map(m=>'<p>'+h(m)+'</p>').join('')+'</div></div>':''
const heading=(mark,a,b,tools='')=>'<div class="line mb-heading">'+identity(mark,a,b)+'<div class="row wrap">'+tools+'</div></div>'
const action=(kind,id,title='')=>btn('mbRound',title||lx(careKinds[kind]),methodIcon[kind],'small',kind+'@'+id)
const dual=v=>v==null?'–':units(v,'°C')

function datasheet(t){
 const r=t.rules
 const base=properties([[lx('Dichte'),units(t.density,'g/cm³')],[lx('Nenngewicht'),units(t.total,'g')],[lx('Leerspule'),units(t.tare,'g')],
  [lx('Preis je kg'),units(t.price,'€',2)],[lx('Warnschwelle'),units(t.threshold,'g')],[lx('Materialprofil'),shortMat(t.profile)||'–']])
 const limits=properties([[lx('Lagerluft bis'),units(r.maxRH,lx('% rF'))],[lx('Sichtprüfung alle'),units(r.checkDays,lx('Tage'))],
  [lx('Trocknung · Filament bis'),dual(r.dryMaxC)],[lx('Trocknung · Spulenkörper bis'),dual(r.bodyMaxC)],
  [lx('Dauer laut Datenblatt'),range(r.dryMinMinutes,r.dryMaxMinutes,'min')],[lx('Düse'),range(r.nozzleMin,r.nozzleMax,'°C')],[lx('Bett'),range(r.bedMin,r.bedMax,'°C')]])
 const source=(t.source?stack(lx('Quelle oder Stand'),t.source):explain(lx('Keine Quelle angegeben.')))+note(t.notes)
 return section(lx('Vorlage für neue Spulen'),base)+section(lx('Eigene Angaben zum Material'),limits+source,
  tag((lx('Version')+' ')+t.revision+' · '+date(t.updated)))
}
export function gradeDetail(s,id){
 const group=s.index.grades.find(v=>v.t.id===id)
 if(!group)throw Error(lx('Diese Sorte wurde geändert. Materialbuch erneut öffnen.'))
 const {t,totals:n,members,stale}=group
 const tools=(t.archived?tag(lx('Archiviert')):'')+btn('mbEdit',lx('Bearbeiten'),'pencil','small',id)+
  ib('mbClone','copy-plus',lx('Als neue Sorte kopieren'),id)+ib('mbArchive',t.archived?'archive-restore':'archive',t.archived?lx('Wieder aktivieren'):lx('Archivieren'),id)
 const title=heading(t.color?chip(t.color,'','big'):badge('book-open'),templateName(t),materialTitle(t),tools)
 const summary=facts([[lx('Vorrat'),grams(n.grams),plural(n.count,lx('aktive Spule'),lx('aktive Spulen'))],[lx('Geöffnet oder angebrochen'),fmt(n.open,0)],
  [lx('Original verschlossen'),fmt(n.sealed,0),n.unknown?fmt(n.unknown,0)+(' '+lx('mit unbekanntem Status')):''],[lx('Jetzt prüfen'),fmt(n.due,0)]])
 const problem=stale?hint(plural(stale,lx('Spule passt'),lx('Spulen passen'))+(' '+lx('nicht zur Vorlage. Diese Bestände zählen hier nicht mit.')),'triangle-alert','warn'):''
 const visible=members.toSorted((a,b)=>+!!b.match?.problem-+!!a.match?.problem||+b.active-+a.active||+b.due-+a.due).slice(0,6)
 const list=visible.length?rowList(visible.map(careRow).join('')):explain(lx('Noch keine Rollen zugeordnet. Neue Spulen anlegen oder vorhandene Bestände ohne Umbuchung übernehmen.'))
 const action=members.length?btn('mbMembers',lx('In der Lagerpflege öffnen'),'arrow-right','small ghost',id):''
 const foot=(members.length?btn('mbRecords',lx('Protokoll'),'history','ghost small',id):'')+
  (t.archived?btn('mbArchive',lx('Aktivieren'),'archive-restore','primary',id):
   btn('mbExisting',lx('Spulen zuordnen'),'link-2','',id,'',!s.index.rows.some(v=>!v.s.archived))+btn('mbCreate',lx('Neue Spulen'),'plus','primary',id))
 return {title:lx('Filamentsorte'),subtitle:lx('Herstellerdaten und zugehöriger Bestand'),body:title+summary+problem+section(lx('Zugeordnete Rollen'),list,action)+datasheet(t),foot}
}
function linkedProfile(r){
 if(!r.grade||!S.tools.some(t=>t.spool===r.s.id))return ''
 let cards
 try{
  cards=profileCheck(r,labContext({meta:S.meta,setup:plateSetup(),spools:S.inventory.spools,area:bed()}).materials)
 }catch{return hint(lx('Die Projektwerte konnten gerade nicht gelesen werden. Prüfe das aktive Profil.'),'triangle-alert','warn')}
 return section(lx('Projekt und eigenes Datenblatt'),cards.map(c=>{
  const line=c.lines.map(l=>'<div class="mb-compare'+(l.outside?' mb-flag':'')+'">'+
   fieldRow(l.label,dual(l.value))+explain((lx('Vorlage ·')+' ')+range(l.min,l.max,'°C'))+
   (l.outside?tag(lx('Außerhalb'),'warn'):l.known?tag(lx('Im Bereich')):'')+'</div>').join('')
  return stack((lx('Platz')+' ')+c.slot+' · '+shortMat(c.material),(lx('Düse')+' ')+units(c.nozzle,'mm'))+warn(c.alerts)+'<div class="mb-comparison">'+line+'</div>'
 }).join('')+explain(lx('Verglichen werden gespeicherte Sollwerte. Gerätefreigaben und Messwerte am Drucker bleiben separat.')),
  btn('mbLab',lx('Materiallabor'),'flask-conical','small',r.s.id))
}
function selectedGrade(v){
 const t=v.t
 const content=t?identity(t.color?chip(t.color):badge('book-marked'),templateName(t),materialTitle(t)):
  stack(lx('Noch keine Sorte zugeordnet'),lx('Vorhandene Rollen behalten ihre eigenen Werte und Buchungen.'))
 const actions=(t?btn('mbGrade',lx('Datenblatt'),'book-open','small',t.id):'')+
  (!v.s.archived?btn('mbAssign',t?lx('Sorte ändern'):lx('Sorte wählen'),'link-2','small',v.s.id)+
   (!t?btn('mbFrom',lx('Vorlage anlegen'),'copy-plus','small',v.s.id):ib('mbUnbind','unlink',lx('Zuordnung lösen'),v.s.id)):'')
 return '<div class="line mb-info">'+content+'<div class="row wrap">'+actions+'</div></div>'
}
function stockData(v){
 const n=v.s
 const began=v.state==='open'?dayLabel(n.opened):v.state==='used'?lx('Öffnungsdatum offen'):n.opened?dayLabel(n.opened):''
 return facts([[lx('Verpackung'),lx(packagingNames[v.state]),began],[lx('Lagerort'),v.location||'–',n.lot?(lx('Charge')+' ')+n.lot:''],
  [lx('Luft zuletzt'),units(v.air?.rh,lx('% rF')),v.air?date(v.air.at,true):lx('Kein zugehöriger Wert')],
  [lx('Nächste Sichtprüfung'),dayLabel(v.dueDate),v.basis?(lx('Ab')+' ')+dayLabel(v.basis):'']])
}
function operations(v){
 if(!v.active)return ''
 const id=v.s.id
 const buttons=[action('air',id,lx('Luft messen')),action('check',id,lx('Sichtprüfung')),action('dry',id,lx('Trocknung eintragen')),action('move',id,lx('Ort ändern'))]
 if(!v.s.opened)buttons.push(action('open',id,lx('Öffnung eintragen')))
 if(v.state==='unknown'&&v.s.remaining===v.s.total&&!v.s.opened&&!v.s.dried)buttons.push(action('seal',id,lx('Original verschlossen')))
 return '<div class="row wrap mb-operations">'+buttons.join('')+'</div>'
}
function measurements(v){
 const readings=v.valid.filter(e=>e.kind==='air'&&e.location===v.location&&(!v.move||e.at>=v.move.at)).reverse()
 const limit=v.grade?.rules.maxRH
 const humidity=v.air?stack(units(v.air.rh,lx('% rF'))+(v.air.ambient!=null?' · '+units(v.air.ambient,'°C'):''),date(v.air.at,true)):
  stack(lx('Keine zugehörige Messung'),v.latest?lx('Der letzte Wert gehört zu einem früheren Lagerort.'):lx('Nur die Luft an diesem Lagerort erfassen.'))
 const cap=limit==null?lx('Kein Luftfeuchtelimit hinterlegt.'):(lx('Eingetragenes Limit ·')+' ')+units(limit,lx('% rF'))+'.'
 const climate='<div class="mb-place"><div>'+humidity+explain(cap+(' '+lx('Die Luftmessung ist keine Messung der Feuchte im Filament.')))+'</div>'+
  chart(readings)+'</div>'
 const cycle=v.dry&&v.s.dried===v.dry.day?eventSummary(v.dry,uiLanguage()):null
 const log=properties([[lx('Sichtprüfung'),v.check?dayLabel(v.check.day)+' · '+eventSummary(v.check,uiLanguage()):'–'],
  [lx('Prüfintervall'),units(v.grade?.rules.checkDays,lx('Tage'))],[lx('Getrocknet'),dayLabel(v.s.dried)],
  [lx('Letzter Zyklus'),cycle||'–']])
 return section(lx('Lagerbedingungen'),climate+log)
}
export function spoolDetail(s,id){
 const v=s.index.byId.get(id)
 if(!v)throw Error(lx('Spule erneut öffnen.'))
 const heading='<div class="line mb-heading">'+rollMark(v.s)+
  '<div class="row wrap">'+(v.s.archived?tag(lx('Archiviert')):packaging(v))+btn('mbStock',lx('Spulendetails'),'spool','small',id)+'</div></div>'
 const status=warn(v.reasons.map(x=>x.message))
 const events=v.history.slice(0,6)
 const history=events.length?section(lx('Letzte Einträge'),rowList(events.map(e=>eventRow(s.index,e)).join('')),
  btn('mbSpoolLog',lx('Alle anzeigen'),'history','small ghost',id)):''
 return {title:lx('Lagerpflege'),subtitle:lx('Angaben zu einer einzelnen Rolle'),body:heading+selectedGrade(v)+stockData(v)+status+
  operations(v)+measurements(v)+linkedProfile(v)+history,foot:btn('mbTab',lx('Alle Spulen'),'warehouse','ghost','care')}
}
export function eventDetail(s,id){
 const e=s.index.events.find(e=>e.id===id)
 if(!e)throw Error(lx('Eintrag nicht mehr verfügbar.'))
 const v=s.index.byId.get(e.spool),t=s.index.templates.get(e.template)
 const related=s.index.events.filter(a=>a.group===e.group&&a.kind===e.kind)
 const head=heading(badge(methodIcon[e.kind]),lx(careKinds[e.kind]),date(e.at,true)+' · '+offsetLabel(e.at),e.cancel?tag(lx('Berichtigt')):tag(lx('Protokolliert')))
 const key=properties([[lx('Rolle'),v.s.name],[lx('Charge beim Eintrag'),e.lot||'–'],[lx('Lagerort beim Eintrag'),e.location||'–'],
  [lx('Sorte'),t?(e.product||templateName(t))+(' '+lx('· Version')+' ')+e.revision:'–'],[lx('Quelle oder Messgerät'),e.source||'–'],[lx('Erfasst'),date(e.logged,true)]])
 const feedback=e.cancel?hint((lx('Berichtigt am')+' ')+date(e.cancel.at,true)+' · '+e.cancel.note,'archive'):warn(eventNotes(e,uiLanguage()))
 let extra=''
 if(e.kind==='dry'){
  extra=properties([[lx('Beginn'),date(e.at-60000*e.minutes,true)],[lx('Ende'),date(e.at,true)],[lx('Luft vorher'),units(e.beforeRH,lx('% rF'))],
   [lx('Luft nachher'),units(e.afterRH,lx('% rF'))],[lx('Filament bis'),dual(e.dryMaxC)],[lx('Spulenkörper bis'),dual(e.bodyMaxC)],
   [lx('Dauer laut Vorlage'),range(e.dryMinMinutes,e.dryMaxMinutes,'min')]])
 }else if(e.kind==='air')extra=fieldRow(lx('Eingetragenes Limit beim Erfassen'),units(e.maxRH,lx('% rF')))
 const group=related.length>1?section((lx('Gemeinsamer Vorgang ·')+' ')+plural(related.length,lx('Rolle'),lx('Rollen')),'<div class="mb-related">'+
  related.map(x=>{const r=s.index.byId.get(x.spool);return btn('mbSpool',r.s.name+(x.cancel?(' '+lx('· berichtigt')):''),'spool','small',x.spool)}).join('')+'</div>'):''
 const foot=(!e.cancel&&!['link','unlink'].includes(e.kind)&&!v.s.archived?btn('mbCancel',lx('Eintrag berichtigen'),'undo-2','',id):'')+
  btn('mbSpool',lx('Zur Spule'),'spool','primary',v.s.id)
 return {title:lx('Eintrag im Protokoll'),subtitle:lx('Lokale Dokumentation'),body:head+section(eventSummary(e,uiLanguage()),extra+feedback+note(e.note))+key+group,foot}
}
