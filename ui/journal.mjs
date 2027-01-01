import {lx} from './language.mjs'
import {S,api,$,h,ic,ib,btn,act,opt,modal,toast,grams,use} from './base.mjs'
import {issues,groupLabel} from './journal-labels.mjs'
import {journalRows,selectJournal,journalCSV} from '../core/journal.mjs'
import {comparePrints,comparisonCSV,trendCSV} from '../core/journal-report.mjs'
import {localISO} from '../core/stats.mjs'
import {reviewDialog} from './journal-review.mjs'
import {diary,overview,groupInfo,pairInfo,shortRows} from './journal-view.mjs'
import {trend,intervalName} from './journal-trend.mjs'

const defaults=()=>({query:'',material:'',issue:'',filter:'',dimension:'device',sort:'closed',metric:'success',limit:32,groupLimit:12})
let state=defaults(),workspace,source,rows=[],report
export const resetJournal=()=>{state=defaults()}
function read(){
 if(workspace!==S.inventory){resetJournal();workspace=S.inventory}
 rows=journalRows(S.inventory,S.devices)
 return rows
}
function scope(){
 const [from,to]=source.period()
 return {from,to,device:source.device(),dimension:state.dimension,material:state.material}
}
function select(){
 return selectJournal(rows,{...scope(),query:state.query,issue:state.issue,filter:state.filter})
}
function compare(){
 const result=comparePrints(rows,scope())
 const key=state.sort
 result.groups.sort((a,b)=>+a.unclassified- +b.unclassified||
  (b.summary[key]??-1)-(a.summary[key]??-1)||b.summary.closed-a.summary.closed)
 return result
}
export function historyTabs(tab){
 const tabs=[['jobs',lx('Aufträge'),'history'],['journal',lx('Tagebuch'),'notebook-pen'],['compare',lx('Auswertung'),'chart-column']]
 const nav='<div class="segment history-modes">'+tabs.map(([v,label,icon])=>'<button type="button" class="'+(tab===v?'active':'')+'"'+act('historyTab',v)+' aria-pressed="'+(tab===v)+'">'+ic(icon,16)+label+'</button>').join('')+'</div>'
 const side=tab==='jobs'?btn('statsHelp',lx('Wie wird gerechnet?'),'circle-help','small ghost'):
  ib('journalHelp','circle-help',lx('Hinweise zur Auswertung'))+btn(tab==='journal'?'exportJournal':'exportComparison',lx('Auswahl als CSV'),'download','outline small')
 return '<div class="line history-nav">'+nav+'<div class="row gap6">'+side+'</div></div>'
}
function materialFilter(){
 const variants=new Map(rows.filter(r=>r.usage.key).map(r=>[r.usage.key,r.usage.name]))
 if(state.material&&state.material!=='unclassified'&&!variants.has(state.material))state.material=''
 return ('<select aria-label="'+lx('Materialgruppe')+'" data-f="journalType">')+opt('',lx('Alle Materialien'),state.material)+
  [...variants].sort((a,b)=>a[1].localeCompare(b[1],'de')).map(([v,label])=>opt(v,label,state.material)).join('')+
  opt('unclassified',lx('Zuordnung offen'),state.material)+'</select>'
}
function controls(){
 const filters=[['',lx('Alle Drucke')],['reviewed',lx('Mit Eintrag')],['todo',lx('Ohne Eintrag')],['notFinished',lx('Nicht fertig')],['unexplained',lx('Ohne Fehlergrund')],['rework',lx('Nacharbeit')],['scrap',lx('Ausschuss')],['retry',lx('Vergleichsdruck')],['open',lx('Verbrauch offen')],['closed',lx('Mit Ergebnis')]]
 const clear=ib('journalReset','rotate-ccw',lx('Filter zurücksetzen'))
 const materials=materialFilter()
 if(source.tab()==='compare')return ('<div class="line journal-controls"><small>'+lx('Auswertung nach Druckbeginn · abgeschlossene Aufträge mit bekanntem Ergebnis')+'</small><div class="row">')+materials+clear+'</div></div>'
 return '<div class="row journal-controls"><label class="search grow">'+ic('search',15)+
  ('<input type="search" placeholder="'+lx('Auftrag, Notiz oder Stichwort')+'" aria-label="'+lx('Drucktagebuch durchsuchen')+'" data-f="journalSearch" value="')+h(state.query)+'"></label>'+
  ('<select data-f="journalState" aria-label="'+lx('Bewertungsstand')+'">')+filters.map(([v,label])=>opt(v,label,state.filter)).join('')+'</select>'+
  ('<select data-f="journalIssue" aria-label="'+lx('Hauptgrund')+'">')+opt('',lx('Alle Gründe'),state.issue)+Object.entries(issues).map(([v,label])=>opt(v,label,state.issue)).join('')+'</select>'+materials+clear+'</div>'
}
function content(){
 const el=$('#journal-content')
 if(!el)return
 if(source.tab()==='journal')el.innerHTML=diary(select(),state.limit)
 else{
  report=compare()
  el.innerHTML=overview(report,state)
 }
}
export function drawJournal(){
 const el=$('#journal-root')
 if(!el)return
 const active=document.activeElement,focused=el.contains(active)&&active?.dataset?.f
 const cursor=focused&&active.type==='search'?[active.selectionStart,active.selectionEnd]:null
 read()
 el.innerHTML=controls()+'<div id="journal-content"></div>'
 content()
 if(focused){
  const input=$('[data-f="'+focused+'"]',el)
  input?.focus({preventScroll:true})
  if(cursor)input?.setSelectionRange(...cursor)
 }
}
function review(id){
 read()
 const visible=S.view==='history'&&source.tab()==='journal'&&!$('dialog[open]')?select():[]
 const current=visible.findIndex(r=>r.id===id),pending=r=>r.closed&&!r.review
 const next=visible.find((r,i)=>i>current&&pending(r))||visible.find((r,i)=>i<current&&pending(r))
 reviewDialog(id,nextId=>{
  if(nextId)review(nextId)
  else source.refresh()
 },next?.id,rows)
}
function listModal(title,items,before='',subtitle=''){
 const body=before+('<div class="line journal-list-head"><h3>'+lx('Drucke ·')+' ')+items.length+'</h3>'+
 '<label class="search">'+ic('search',15)+('<input type="search" placeholder="'+lx('Auftrag suchen')+'" aria-label="'+lx('Auftrag suchen')+'"></label></div>')+
 '<div class="journal-short-list"></div>'
 const d=modal({title,subtitle,width:790,icon:'list-filter',body,
  foot:btn('dismiss',lx('Fertig'),'','primary')})
 const list=$('.journal-short-list',d),search=$('[type=search]',d)
 function draw(){
  const q=search.value.toLowerCase().trim()
  const subset=items.filter(r=>[r.name,r.device,r.job.file].join(' ').toLowerCase().includes(q))
  list.innerHTML=shortRows(subset.slice(0,100))+
   (subset.length>100?('<p class="small mt">'+lx('100 von')+' ')+subset.length+(' '+lx('Treffern. Suche eingrenzen.')+'</p>'):'')+
   (!subset.length?('<p class="copy">'+lx('Keine Treffer.')+'</p>'):'')
 }
 search.oninput=draw
 list.onclick=e=>{if(e.target.closest('[data-a]'))d.close()}
 draw()
}
function group(index){
 const g=report?.groups[index]
 if(!g)return
 listModal(groupLabel(g,report.dimension),g.rows,groupInfo(g),g.profile||lx('Ergebnisse im gewählten Zeitraum'))
}
function chooseMetric(key){
 const current=$('.journal-trend')
 if(!current||!report)return
 state.metric=key
 current.outerHTML=trend(report,state)
 $('.journal-trend [aria-pressed=true]')?.focus({preventScroll:true})
}
function period(index){
 const bin=report?.trend.bins[index]
 if(!bin?.rows.length)return
 const {from,to}=bin
 const slice=comparePrints(rows,{...scope(),from,to})
 listModal(intervalName(bin),slice.rows,groupInfo(slice),
  slice.prior?(lx('Vorperiode ·')+' ')+intervalName(slice.previous):lx('Ausgewählter Zeitabschnitt'))
}
function material(index){
 const m=report?.materials[index]
 if(!m)return
 listModal(m.name,m.rows,('<p class="copy">'+lx('Die Liste zeigt vollständige Druckaufträge. Die Gesamtsumme oben umfasst nur die zugeordneten Anteile des ausgewählten Materials.')+'</p>'),grams(m.grams)+(' '+lx('aus den zugeordneten Buchungen')))
}
function pair(id){
 read()
 const after=rows.find(r=>r.id===id),before=rows.find(r=>r.id===after?.previousId)
 if(!before||!after)throw Error(lx('Vergleichsdruck nicht mehr im Verlauf.'))
 const d=modal({title:lx('Versuche vergleichen'),subtitle:lx('Früherer Druck und verknüpfter Folgedruck'),icon:'git-compare',width:815,
  body:pairInfo(before,after),foot:btn('jobDetail',lx('Früherer Versuch'),'history','ghost',before.id)+btn('jobDetail',lx('Folgedruck'),'arrow-up-right','ghost',after.id)+'<span class="grow"></span>'+btn('dismiss',lx('Fertig'),'','primary')})
 d.addEventListener('click',e=>{if(e.target.closest('[data-a=jobDetail]'))d.close()})
}
function breakdown(materials){
 const source=materials?report?.materials:report?.issues
 if(!source?.length)return
 const body=source.map((r,i)=>{
  const attrs=materials?act('journalMaterial',i):act('journalReason',r.key)
  return '<button type="button" class="journal-ref row"'+attrs+'><b class="grow clip">'+h(materials?r.name:lx(r.label))+'</b>'+
   '<span>'+(materials?grams(r.grams):r.count)+'</span>'+ic('chevron-right',16)+'</button>'
 }).join('')
 const d=modal({title:materials?lx('Verbrauch nach Material'):lx('Erfasste Hinweise'),icon:materials?'spool':'list-filter',body,foot:btn('dismiss',lx('Fertig'),'','primary')})
 $('.dialog-body',d).onclick=e=>{if(e.target.closest('[data-a]'))d.close()}
}
function help(){
 const notes=[
  [lx('Ergebnis und Bewertung'),lx('Die Abschlussquote ist der Anteil fertiger Drucke an allen beendeten Aufträgen mit bekanntem Ergebnis. Abbrüche zählen als nicht fertig. Die Nutzbarkeit und die Sterne stammen nur aus deinen Tagebucheinträgen. Fehlende Bewertungen bleiben offen.')],
  [lx('Zeitraum'),lx('Es zählt der Druckbeginn in deiner Ortszeit. Bei einem festen Zeitraum bezieht sich die Vorperiode auf dieselbe Zahl an Kalendertagen davor. Ist heute enthalten, endet der Vergleich jeweils zur gleichen Uhrzeit. „Pp.“ steht für Prozentpunkte.')],
  [lx('Entwicklung'),lx('Wähle die Kennzahl über der Grafik. Ein farbiger Strich auf der Grundlinie steht für null, ein grauer Punkt für fehlende Werte. Öffne einen Balken, um die zugehörigen Aufträge zu prüfen. Der erste oder letzte Zeitabschnitt kann kürzer sein.')],
  [lx('Mehrere Materialien'),lx('Ein Druck mit mehreren vollständig zugeordneten Materialien zählt im Vergleich einmal für die Kombination. Die Verbrauchsanzeige teilt die Gramm nach den einzelnen Buchungen auf. Ohne gespeicherten Materialtyp und Farbwert ist eine historische Zuordnung nicht gesichert.')],
  [lx('Mengen und Kosten'),lx('Der Vergleich berücksichtigt Live-Messungen und manuelle Zuordnungen mit ihren gespeicherten Materialkosten. Schätzungen aus der Druckdatei und noch offene Längen bleiben getrennt. Eingetragener Ausschuss ist eine Zusatzangabe ohne weitere Buchung.')],
  [lx('Druckdauer und Schätzung'),lx('Die Gesamtdauer addiert bekannte Druckzeiten. Für einen typischen Druck wird der Median gezeigt. Der Zeitvergleich berücksichtigt fertige Drucke mit passender Übertragung und ohne vermerkte Pause.')],
  [lx('Was der Vergleich aussagt'),lx('Die Ergebnisse beschreiben die ausgewählten Aufträge. Unterschiedliche Modelle, Anforderungen und kleine Stichproben können den Vergleich beeinflussen. Verknüpfe für gezielte Tests zwei vergleichbare Aufträge im Tagebuch.')]
 ]
 modal({title:lx('Tagebuch und Auswertung'),width:653,icon:'circle-help',body:notes.map(([title,copy])=>'<section class="journal-exp"><h3>'+title+'</h3><p class="copy mt6">'+copy+'</p></section>').join(''),foot:btn('dismiss',lx('Fertig'),'','primary')})
}
async function exportData(kind){
 read()
 const comparison=kind!=='journal'
 const items=comparison?compare():select()
 if(!(comparison?items.groups:items).length)throw Error(lx('Für die aktuelle Auswahl liegen keine Drucke vor.'))
 const data=kind==='trend'?trendCSV(items):comparison?comparisonCSV(items):journalCSV(items,rows)
 const name=(kind==='trend'?lx('Druckentwicklung-'):comparison?lx('Druckvergleich-'):lx('Drucktagebuch-'))+localISO(Date.now())
 if(await api.saveFile({name,format:'csv',data}))toast(lx('Auswahl als CSV gespeichert.'))
}
function filter(v){
 Object.assign(state,{query:'',issue:'',filter:v,limit:32})
 return source.show('journal')
}
export function registerJournal(context){
 source=context
 use({
  journalReview:review,journalGroup:group,journalPair:pair,journalMaterial:material,journalHelp:help,
  journalMetric:chooseMetric,journalPeriod:period,
  journalDimension:v=>{state.dimension=v;state.groupLimit=12;content()},
  journalFilter:filter,
  journalReason:v=>{Object.assign(state,{query:'',issue:v,filter:'closed',limit:32});return source.show('journal')},
  journalReasons:()=>breakdown(false),journalAllMaterials:()=>breakdown(true),
  journalReset:()=>{resetJournal();drawJournal()},
  journalMore:()=>{state.limit+=48;content()},journalGroupsMore:()=>{state.groupLimit+=30;content()},
  exportJournal:()=>exportData('journal'),exportComparison:()=>exportData('comparison'),exportTrend:()=>exportData('trend')
 },{
  journalType:v=>{state.material=v;state.limit=32;state.groupLimit=12;content()},
  journalIssue:v=>{state.issue=v;state.limit=32;content()},
  journalState:v=>{state.filter=v;state.limit=32;content()},
  journalSort:v=>{state.sort=v;content()}
 },{journalSearch:v=>{state.query=v;state.limit=32;content()}})
}
