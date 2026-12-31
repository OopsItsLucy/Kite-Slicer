import {h,ic,ib,btn,act,opt,tag,fmt,grams,time,money,date,chip,empty,hint} from './base.mjs'
import {jobStates} from '../core/ledger.mjs'
import {issues,stages,verdicts,recommendations,coverageLabels} from '../core/journal.mjs'
import {dimensions} from '../core/journal-report.mjs'
import {stars,verdictBadge} from './journal-review.mjs'
import {trend} from './journal-trend.mjs'

const quantity=(n,one,many)=>fmt(n,0)+' '+(n===1?one:many)
const prints=n=>quantity(n,'Druck','Drucke')
const rating=n=>n==null?'–':fmt(n,2)+' / 5'
const percent=n=>n==null?'–':fmt(n,1)+' %'
const mass=n=>n>=1000?fmt(n/1000,2)+' kg':grams(n)
function signed(n,suffix=''){
 if(n==null)return '–'
 const precision=Math.abs(n)<1?2:1,rounded=+n.toFixed(precision)||0
 return (rounded>0?'+':'')+fmt(rounded,precision)+suffix
}
const signedTime=n=>n==null?'–':n===0?'0 min':(n>0?'+':'−')+time(Math.abs(n))
const worth=s=>s.actual>s.unpriced?(s.unpriced?'ab ':'')+money(s.cost):'–'
const statuses={finished:'good',failed:'bad',cancelled:'warn',unfinished:'warn',paused:'warn',printing:'good'}
const status=r=>tag(jobStates[r.state],statuses[r.state]||'')
const colourSwatches=r=>{
 const hex=[...new Set(r.usage.materials.flatMap(m=>[...m.colours]))]
 return hex.length?'<span class="journal-swatches">'+hex.slice(0,5).map(c=>chip(c,'','tiny')).join('')+'</span>':''
}
const actions=(id,review)=>ib('jobDetail','arrow-up-right','Auftrag öffnen',id,'tiny')+btn('journalReview',review?'Eintrag':'Bewerten',review?'notebook-pen':'star','small',id)
const detailPill=(icon,label,tip)=>'<span class="row gap6" data-tip="'+h(tip)+'" aria-label="'+h(tip+' · '+label)+'">'+ic(icon,14)+h(label)+'</span>'
const heading=(icon,title,tip='')=>'<h3 class="row">'+ic(icon,17)+h(title)+(tip?'<small>'+h(tip)+'</small>':'')+'</h3>'

function jobCard(r){
 const v=r.review,u=r.usage
 const indicators=[v?.rating?stars(v.rating):'',verdictBadge(v),v?.issue?tag(issues[v.issue]):'',v?.stage?tag(stages[v.stage]):''].filter(Boolean).join('')
 const data=[u.actual?detailPill('spool',mass(u.actual),'Zugeordnetes Filament'):'',r.seconds?detailPill('clock-3',time(r.seconds),'Druckdauer'):'',
  v?.scrap!=null?detailPill('trash-2',mass(v.scrap),'Verworfenes Filament'):'',v?.minutes!=null?detailPill('wrench',fmt(v.minutes,2)+' min','Nacharbeit'):''].filter(Boolean).join('')
 const details=v?
  (indicators?'<div class="row wrap gap6">'+indicators+'</div>':'')+
  (v.observation?'<p class="journal-note">'+h(v.observation)+'</p>':'')+
  (v.next?'<p class="journal-note journal-next">'+ic('arrow-right',14)+' '+h(v.next)+'</p>':'')+
  (v.tags.length?'<p class="journal-note small">'+v.tags.map(t=>'#'+h(t)).join('  ')+'</p>':'')+
  (r.previousId?btn('journalPair','Mit früherem Versuch vergleichen','git-compare','link small',r.id):''):
  '<p class="journal-empty">'+h(r.closed?'Noch keine Bewertung.':r.active?'Laufender Auftrag.':'Ergebnis ungeklärt.')+'</p>'
 return '<article class="page-card journal-card"><div class="line"><button type="button" class="journal-stack grow"'+act('jobDetail',r.id)+'>'+
  '<b class="clip" data-tip="'+h(r.name)+'">'+(r.job.star?ic('star',13,'accent')+' ':'')+h(r.name)+'</b>'+
  '<small class="clip">'+h(r.device)+' · '+date(r.start,true)+'</small></button>'+status(r)+'</div>'+
  (u.name||u.status!=='unknown'||r.process?'<div class="row journal-material">'+colourSwatches(r)+'<small class="clip">'+
   h([u.name||coverageLabels[u.status],r.process].filter(Boolean).join(' · '))+'</small></div>':'')+
  '<div class="journal-copy">'+details+'</div><div class="line journal-card-foot"><div class="row gap12 wrap">'+data+'</div>'+
  '<div class="row gap6">'+actions(r.id,v)+'</div></div></article>'
}
export function diary(rows,limit){
 const entered=rows.filter(r=>r.review).length
 const todo=rows.filter(r=>r.closed&&!r.review)
 const head='<div class="line journal-list-head"><span class="muted">'+prints(rows.length)+' · '+quantity(entered,'Eintrag','Einträge')+
  (todo.length?' · '+todo.length+' offen':'')+'</span>'+(todo.length?btn('journalReview','Nächsten Druck bewerten','star','link small',todo[0].id):'')+'</div>'
 if(!rows.length)return '<div class="page-card">'+empty('notebook','Keine passenden Drucke','Ändere Zeitraum oder Filter oder erfasse einen Auftrag.',btn('resetHistoryView','Filter löschen','rotate-ccw')+btn('addJob','Druck erfassen','plus','primary'))+'</div>'
 return head+'<div class="journal-cards">'+rows.slice(0,limit).map(jobCard).join('')+'</div>'+
 (rows.length>limit?'<div class="row-center mt20">'+btn('journalMore','Weitere Drucke · '+(rows.length-limit),'chevron-down')+'</div>':'')
}

const change=(v,old,unit='',format=signed)=>{
 if(v==null||old==null)return ''
 const delta=v-old
 return '<small class="journal-delta" data-tip="Veränderung zur Vorperiode">'+h(format(delta,unit))+'</small>'
}
function kpis(report){
 const s=report.summary,b=report.prior
 const data=[
  ['circle-check','Abschlussquote',percent(s.success),s.finished+' von '+s.closed+' fertig',change(s.success,b?.success,' Pp.')],
  ['star','Druckqualität',rating(s.quality),quantity(s.rated,'Bewertung','Bewertungen'),change(s.quality,b?.quality)],
  ['clock-3','Druckdauer',time(s.seconds),s.lostTimed?time(s.lostSeconds)+' ohne Abschluss':s.timed+' mit Dauer',change(s.seconds,s.timed&&b?.timed?b.seconds:null,'',signedTime)],
  ['spool','Zugeordnet',s.withUsage?mass(s.actual):'–',s.withUsage?s.actual>s.unpriced?worth(s)+' Material':'Preis offen':'Keine Buchungen',change(s.actual,s.withUsage&&b?.withUsage?b.actual:null,' g')]
 ]
 return '<div class="history-facts journal-kpis">'+data.map(([icon,name,value,info,diff])=>
  '<div class="page-card"><div class="line"><small>'+name+'</small>'+ic(icon,17)+'</div><strong>'+h(value)+'</strong><div class="line"><p>'+h(info)+'</p>'+diff+'</div></div>').join('')+'</div>'
}
function groupRow(g,i){
 const s=g.summary
 const ratio=percent(s.success),rate=rating(s.quality)
 const sub=g.profile||[s.closed+' mit Ergebnis',s.closed<5?'Kleine Auswahl':''].filter(Boolean).join(' · ')
 return '<button type="button" class="journal-group-row"'+act('journalGroup',i)+'>'+
  '<span class="journal-stack"><b class="clip" data-tip="'+h(g.label)+'">'+h(g.label)+'</b><small class="clip">'+h(sub)+'</small></span>'+
  '<span class="journal-stack"><b>'+ratio+'</b><small>'+s.finished+' / '+s.closed+' fertig</small></span>'+
  '<span class="journal-stack"><b>'+rate+'</b><small>'+quantity(s.rated,'Wert','Werte')+'</small></span>'+
  '<span class="journal-stack"><b>'+time(s.medianSeconds)+'</b><small>'+s.timed+' mit Dauer</small></span>'+
  '<span class="journal-stack"><b>'+(s.withUsage?mass(s.actual):'–')+'</b><small>'+s.withUsage+' mit Menge</small></span>'+
  '<b>'+worth(s)+'</b>'+ic('chevron-right',16)+'</button>'
}
function comparisonTable(report,st){
 const count=st.groupLimit
 const caption=report.dimension==='material'?
  'Ein Mehrmaterialdruck zählt einmal als Kombination. Offene, geschätzte und ältere Mengen ohne Materialdaten bilden keine eigene Materialbewertung.':
  report.dimension==='process'?'Das Druckprofil stammt aus der zugeordneten Druckdatei. Ohne eindeutige Übertragung bleibt es offen.':
  'Die Abschlussquote zählt fertige Drucke unter allen bekannten Ergebnissen. Öffne eine Zeile für den Vergleich zur Vorperiode.'
 return '<section class="page-card journal-comparison"><div class="line journal-section-title">'+heading('columns-2','Vergleich')+
  '<div class="row"><div class="segment">'+Object.entries(dimensions).map(([v,name])=>'<button type="button" class="'+(report.dimension===v?'active':'')+'"'+act('journalDimension',v)+'>'+name+'</button>').join('')+'</div>'+
  '<select data-f="journalSort" aria-label="Vergleich sortieren">'+[['closed','Meiste Drucke'],['success','Abschlussquote'],['quality','Qualität'],['medianSeconds','Median je Druck'],['actual','Materialmenge']].map(([v,name])=>opt(v,name,st.sort)).join('')+'</select></div></div>'+
  '<div class="journal-group-row journal-group-header"><span>'+dimensions[report.dimension]+'</span><span>Abschluss</span><span>Qualität</span><span>Median je Druck</span><span>Filament</span><span>Materialkosten</span><span></span></div>'+
  report.groups.slice(0,count).map(groupRow).join('')+
  '<div class="line journal-section-note"><small>'+h(caption)+'</small>'+
  (report.groups.length>count?btn('journalGroupsMore','Weitere Gruppen','chevron-down','small'):'')+'</div></section>'
}
function problems(report){
 const total=report.issues.reduce((n,x)=>n+x.count,0)
 const rows=report.issues.slice(0,5).map(x=>{
  return '<button type="button" class="journal-rank"'+act('journalReason',x.key)+'><span class="clip">'+h(x.label)+'</span>'+
   '<span class="meter"><i style="width:'+100*x.count/total+'%"></i></span><b>'+x.count+'</b>'+ic('chevron-right',14)+'</button>'
 }).join('')
 return '<section class="page-card journal-problems"><div class="line">'+heading('list-filter','Häufige Hinweise',total?'· '+total:'')+
  (report.issues.length>5?btn('journalReasons','Alle','chevron-right','link small icon-r'):'')+'</div>'+
  (rows?'<div class="mt">'+rows+'</div>':'<p class="muted mt">Für die Auswahl wurde noch kein Hauptgrund festgehalten.</p>')+
  (report.summary.unexplained?'<div class="mt">'+btn('journalFilter',report.summary.unexplained+' ohne Angabe prüfen','notebook-pen','link small','unexplained')+'</div>':'')+
  '<p class="journal-caption">Ein Hauptgrund je beurteiltem Druck. Auch fertige Bauteile können Auffälligkeiten haben.</p></section>'
}
function quality(report){
 const s=report.summary
 const breakdown=[['Direkt nutzbar',s.ready,'accent'],['Nacharbeit',s.rework,'warm'],['Ausschuss',s.scrapped,'bad']]
 const bars=s.histogram.map((n,i)=>'<div><span class="journal-stars">'+(i+1)+ic('star',13,'filled')+'</span><div class="meter"><i style="width:'+100*n/Math.max(1,s.rated)+'%"></i></div><b>'+n+'</b></div>').reverse().join('')
 return '<section class="page-card journal-scores">'+heading('star','Qualität und Nutzbarkeit')+
  '<div class="journal-quality mt"><div class="journal-histogram">'+bars+'</div><div class="journal-verdicts">'+
  breakdown.map(([label,n,c])=>'<div class="line"><span class="row">'+
   '<i class="dot-square" style="--key:var(--'+c+')"></i>'+label+'</span><b>'+(s.judged?n:'–')+'</b></div>').join('')+
   '<div class="line"><small>Nicht beurteilt</small><small>'+fmt(s.closed-s.judged,0)+'</small></div></div></div>'+
   '<p class="journal-caption">'+(s.reportedScrap?mass(s.scrap)+' als verworfen dokumentiert':'Keine Ausschussmenge erfasst')+
   ' · '+(s.reportedWork?fmt(s.minutes,2)+' min Nacharbeit':'Nacharbeit ohne Zeitangabe')+'</p></section>'
}
function guidance(report){
 const s=report.summary,first=report.issues[0],items=[]
 if(first)items.push(['lightbulb',first.label+' · '+prints(first.count),recommendations[first.key],btn('journalReason','Einträge','arrow-up-right','link small',first.key)])
 if(s.comparable>=3&&Math.abs(s.deviation)>=10)items.push(['clock-3','Zeitabweichung · '+signed(s.deviation,' %'),
  'Median aus '+s.comparable+' fertigen Drucken mit passender Druckdatei und ohne vermerkte Pause. Prüfe, welche Profile abweichen.',
  btn('journalDimension','Profile','arrow-up-right','link small','process')])
 if(s.open)items.push(['link-2','Offene Länge · '+fmt(s.openMM/1000,2)+' m',
  'Prüfe die historischen Mengen. Ordne nur Verbrauch zu, der noch nicht vom Bestand abgezogen wurde.',
  btn('journalFilter','Prüfen','arrow-up-right','link small','open')])
 if(!first&&s.closed>s.reviewed)items.push(['notebook-pen','Bewertungen ergänzen',
  'Halte beim nächsten Versuch fest, was du am Bauteil siehst und welche einzelne Änderung du testen möchtest.',
  btn('journalFilter','Bewerten','arrow-up-right','link small','todo')])
 if(!items.length)items.push(['git-compare','Versuche vergleichen','Verknüpfe zwei tatsächlich vergleichbare Drucke im Tagebuch. Hier siehst du anschließend, wie sich Qualität, Zeit und Verbrauch geändert haben.',btn('historyTab','Tagebuch','arrow-up-right','link small','journal')])
 return '<section class="page-card journal-tips">'+heading('lightbulb','Nächste Schritte')+
  items.map(([icon,title,copy,button])=>'<div class="journal-tip"><div class="line"><b>'+h(title)+'</b>'+button+'</div><p>'+h(copy)+'</p></div>').join('')+'</section>'
}
function materials(report){
 const s=report.summary,max=Math.max(1,...report.materials.map(m=>m.grams))
 const items=report.materials.slice(0,7).map((m,i)=>{
  const palette=[...m.colours].slice(0,4)
  return '<button type="button" class="journal-use-row"'+act('journalMaterial',i)+'><span class="row"><b class="clip">'+h(m.name)+'</b><span class="journal-swatches">'+palette.map(hex=>chip(hex,'','tiny')).join('')+'</span></span>'+
   '<span class="meter"><i style="width:'+100*m.grams/max+'%"></i></span><span>'+mass(m.grams)+'</span>'+ic('chevron-right',14)+'</button>'
 }).join('')
 const notes=[s.untyped?mass(s.untyped)+' ohne Materialdaten':'',s.estimated?mass(s.estimated)+' geschätzt':'',s.unpriced?mass(s.unpriced)+' ohne Preis':''].filter(Boolean)
 return '<section class="page-card journal-use"><div class="line">'+heading('spool','Verbrauch nach Material')+
  (report.materials.length>7?btn('journalAllMaterials','Alle','chevron-right','link small icon-r'):'')+'</div>'+
  (items?'<div class="mt">'+items+'</div>':'<p class="copy mt">Keine Buchung mit gesicherten Materialdaten.</p>')+
  '<p class="journal-caption">'+(notes.length?h(notes.join(' · ')):'Die tatsächlichen Buchungen eines Mehrmaterialdrucks verteilen sich hier auf die verwendeten Materialien.')+'</p></section>'
}
function attempts(report){
 if(!report.attempts.length)return ''
 return '<section class="page-card journal-comparison"><div class="line journal-section-title">'+heading('git-compare','Verknüpfte Versuche','· '+report.attempts.length)+
 btn('journalFilter','Im Tagebuch','arrow-up-right','link small','retry')+'</div>'+
 '<div class="journal-attempt journal-group-header"><span>Früherer Versuch</span><span>Folgedruck</span><span>Qualität</span><span>Dauer</span><span>Filament</span><span></span></div>'+
 report.attempts.slice(0,6).map(p=>'<button type="button" class="journal-attempt"'+act('journalPair',p.row.id)+'>'+
 [p.before,p.row].map(r=>'<span class="journal-stack"><b class="clip">'+h(r.name)+'</b><small>'+date(r.start,true)+'</small></span>').join('')+
 '<span>'+signed(p.ratingDelta,' ★')+'</span><span>'+signedTime(p.timeDelta)+'</span><span>'+signed(p.gramsDelta,' g')+'</span>'+ic('chevron-right',14)+'</button>').join('')+
 '<div class="journal-section-note"><small>Werte zeigen die Änderung gegenüber dem verknüpften Versuch. Materialvergleiche benötigen zwei vollständige Zuordnungen.</small></div></section>'
}

export function overview(report,st){
 const s=report.summary
 if(!s.total)return '<div class="page-card">'+empty('chart-column','Keine passenden Drucke','Mit Drucker- und Zeitraumfiltern kannst du die Vergleichsgruppe ändern.',btn('resetHistoryView','Filter löschen','rotate-ccw')+btn('addJob','Druck erfassen','plus','primary'))+'</div>'
 if(!s.closed)return '<div class="page-card">'+empty('clock-3','Noch kein bekanntes Ergebnis',s.active+' aktiv · '+s.unknown+' ungeklärt. Der Vergleich berücksichtigt nur beendete Drucke mit Ergebnis.',btn('historyTab','Zu den Aufträgen','history','primary','jobs'))+'</div>'
 const prior=report.previous&&report.prior?'<span>Vorperiode · '+date(report.previous.from)+' – '+date(report.previous.to-1)+'</span>':''
 const notes=[s.active?s.active+' aktiv':'',s.unknown?s.unknown+' ungeklärt':'',s.closed-s.timed?s.closed-s.timed+' ohne Dauer':'',
  s.withoutLength?s.withoutLength+' ohne Längenangabe':'',s.over?s.over+' mit Mehrbuchung':''].filter(Boolean)
 return kpis(report)+
  '<div class="line journal-scope"><span>'+[prints(s.closed)+' mit Ergebnis',...notes].join(' · ')+'</span>'+prior+'</div>'+
  '<div class="journal-analysis">'+comparisonTable(report,st)+trend(report,st)+'<div class="journal-panes">'+quality(report)+problems(report)+'</div>'+
  '<div class="journal-panes">'+materials(report)+guidance(report)+'</div>'+attempts(report)+'</div>'
}
export function shortRows(rows){
 return rows.map(r=>'<div class="journal-short row"><button type="button" class="journal-stack grow"'+act('jobDetail',r.id)+'><b class="clip">'+h(r.name)+'</b><small class="clip">'+date(r.start,true)+' · '+h(r.device)+'</small></button>'+
 status(r)+stars(r.review?.rating)+'<span class="journal-stack align-right"><b>'+time(r.seconds)+'</b><small>'+(r.usage.actual?mass(r.usage.actual):'–')+'</small></span>'+actions(r.id,r.review)+'</div>').join('')
}
export function groupInfo(group){
 const s=group.summary,p=group.prior
 const metrics=[
  ['Abschlussquote',percent(s.success),percent(p?.success)],
  ['Druckqualität',rating(s.quality),rating(p?.quality)],
  ['Median je Druck',time(s.medianSeconds),time(p?.medianSeconds)],
  ['Gesamtdauer',time(s.seconds),time(p?.seconds)],
  ['Zugeordnetes Filament',s.withUsage?mass(s.actual):'–',p?.withUsage?mass(p.actual):'–'],
  ['Materialkosten',worth(s),p?worth(p):'–'],
  ['Dateischätzung',s.estimated?mass(s.estimated):'–',p?.estimated?mass(p.estimated):'–'],
  ['Dauer gegenüber Druckdatei',signed(s.deviation,' %'),signed(p?.deviation,' %')]
 ]
 return '<div class="journal-detail-stats"><div><small>Merkmal</small><small>Auswahl</small><small>Vorperiode</small></div>'+
 metrics.map(([label,v,b])=>'<div><span>'+h(label)+'</span><b>'+v+'</b><span>'+b+'</span></div>').join('')+'</div>'+
 '<p class="copy mt small">'+s.finished+' fertig · '+s.failed+' fehlgeschlagen · '+s.cancelled+' abgebrochen · '+s.unfinished+' unvollständig. '+s.active+' aktiv und '+s.unknown+' ungeklärt.</p>'+
 (s.untyped||s.uncovered||s.openMM?'<div class="mt">'+hint([s.untyped?mass(s.untyped)+' ohne Materialdaten':'',s.uncovered?mass(s.uncovered)+' über Bestand':'',s.openMM?fmt(s.openMM/1000,2)+' m ohne Zuordnung':''].filter(Boolean).join(' · '),'triangle-alert','warn')+'</div>':'')
}
export function pairInfo(before,after){
 const values=[
  ['Gerät',r=>r.device],['Ergebnis',r=>jobStates[r.state]],['Qualität',r=>rating(r.review?.rating)],
  ['Nutzbarkeit',r=>verdicts[r.review?.verdict]||'–'],
  ['Auffälligkeit',r=>issues[r.review?.issue]||'–'],['Dauer',r=>time(r.seconds)],
  ['Material',r=>r.usage.name||coverageLabels[r.usage.status]],
  ['Filament',r=>r.usage.status==='complete'?mass(r.usage.actual):'–'],
  ['Beobachtung',r=>r.review?.observation||'–'],['Nächster Versuch',r=>r.review?.next||'–']
 ]
 return '<div class="journal-pair"><div><small>Versuch</small>'+[before,after].map(r=>'<div class="journal-stack"><b>'+h(r.name)+'</b><small>'+date(r.start,true)+'</small></div>').join('')+'</div>'+
 values.map(([label,fn])=>'<div><small>'+label+'</small><span>'+h(fn(before))+'</span><span>'+h(fn(after))+'</span></div>').join('')+'</div>'
}
