import {lx,numberLocale} from './language.mjs'
import {h,ic,ib,act,fmt,grams,time,date} from './base.mjs'

const percent=n=>fmt(n,1)+' %'
const mass=n=>n>=1000?fmt(n/1000,2)+' kg':grams(n)
const metrics={
 success:{label:'Abschlussquote',tone:'accent',max:100,format:percent,count:'closed',caption:'fertig'},
 quality:{label:'Qualität',tone:'warm',max:5,format:n=>fmt(n,2)+' ★',count:'rated',caption:'bewertet'},
 unsuccessful:{label:'Nicht fertig',tone:'bad',format:n=>fmt(n,1),count:'closed',caption:'mit Ergebnis'},
 seconds:{label:'Druckdauer',tone:'sky',format:n=>n?time(n):'0 min',count:'timed',caption:'mit Dauer'},
 actual:{label:'Filament',tone:'purple',format:mass,count:'withUsage',caption:'mit Menge'}
}
export function intervalName(bin){
 const start=date(bin.from),end=date(bin.to-1)
 return start===end?start:start+' – '+end
}
function tooltip(b,key){
 const s=b.summary,m=metrics[key]
 const value=s[m.count]?m.format(s[key]):lx('Keine Angabe')
 const sample=key==='success'?s.finished+' '+lx('von')+' '+s.closed:s[m.count]+' '+lx('von')+' '+s.closed
 return intervalName(b)+' · '+lx(m.label)+' '+value+' · '+sample+' '+lx(m.caption)
}
export function trend(report,state){
 const {bins,unit,step}=report.trend
 if(!bins.length)return ''
 const key=state.metric,m=metrics[key],ticks=new Intl.DateTimeFormat(numberLocale(),unit==='month'?{month:'short',year:'2-digit'}:{day:'2-digit',month:'2-digit'})
 const peak=m.max||Math.max(1,...bins.map(b=>b.summary[key]))
 const unitText=unit==='day'?lx('Tage'):unit==='week'?lx('Wochen'):step===1?lx('Monate'):step+(' '+lx('Monate je Abschnitt'))
 const buttons=Object.entries(metrics).map(([v,item])=>'<button type="button" class="'+(v===key?'active':'')+'"'+
  act('journalMetric',v)+' aria-pressed="'+(v===key)+'">'+lx(item.label)+'</button>').join('')
 const axis=[peak,peak/2,0].map(v=>'<span>'+(key==='unsuccessful'&&!Number.isInteger(v)?'':h(m.format(v)))+'</span>').join('')
 const spacing=Math.ceil(bins.length/9)
 const bars=bins.map((b,i)=>{
  const s=b.summary,known=s[m.count]>0
  const tag=s.total?'button':'span'
  const attrs=s.total?'type="button"'+act('journalPeriod',i,tooltip(b,key)):'data-tip="'+h(intervalName(b)+(' '+lx('· Keine Drucke')))+'"'
  const height=known?Math.max(1.7,s[key]/peak*100):0
  const label=i%spacing===0?'<small>'+h(ticks.format(b.from))+'</small>':''
  return '<'+tag+' '+attrs+' class="journal-bin'+(!known?' without-value':!s[key]?' zero':'')+'">'+
   '<i style="height:'+height+'%"></i>'+label+'</'+tag+'>'
 }).join('')
 const known=bins.filter(b=>b.summary[m.count]).length
 const explanation=known?known+' '+lx('von')+' '+bins.length+' '+(bins.length===1?lx('Abschnitt'):lx('Abschnitten'))+(' '+lx('mit Angaben')):
  lx('Keine Angaben für diese Auswahl')
 return '<section class="page-card journal-trend" style="--trend:var(--'+m.tone+')">'+
  '<div class="line"><h3 class="row">'+ic('chart-column',17)+(lx('Entwicklung')+' <small>· ')+unitText+'</small></h3>'+
  '<div class="row"><div class="segment">'+buttons+'</div>'+ib('exportTrend','download',lx('Zeitreihe als CSV speichern'))+'</div></div>'+
  '<div class="journal-plot"><div class="journal-axis">'+axis+'</div><div class="journal-bins">'+bars+'</div></div>'+
  '<div class="line journal-legend"><small>'+explanation+('</small><small><i></i> '+lx('Ohne Angabe · Balken öffnen die zugehörigen Drucke')+'</small></div></section>')
}
