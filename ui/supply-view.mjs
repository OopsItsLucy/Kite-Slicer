import {lx,labels,numberLocale,isEnglish} from './language.mjs'
import {h,ic,ib,btn,act,opt,chip,tag,fmt,money,date,hint,empty,time} from './base.mjs'
import {horizons} from '../core/supply.mjs'

const shortDate=ms=>new Date(ms).toLocaleDateString(numberLocale(),{day:'2-digit',month:'2-digit'})
export const weight=n=>Math.abs(n)>=10000?fmt(n/1000,2)+' kg':
 Math.abs(n)>0&&Math.abs(n)<.01?(n<0?'−':'')+'<0,01 g':fmt(n,Math.abs(n)>=10?1:2)+' g'
export const mass=n=>Math.abs(n)>=1000?fmt(n/1000,2)+' kg':weight(n)
export const variantName=g=>g.rolls[0]?.name||g.goal?.note||g.type
export const spec=g=>g.type+' · '+g.color+' · Ø '+fmt(g.diameter,3)+' mm'
export const sourceName=labels({active:'Laufend',queue:'Vorgemerkt',receipt:'Übertragen',preview:'Druckplatte'})
const quantity=(n,one,many)=>n+' '+(n===1?one:many)
export const packs=n=>quantity(n,lx('Spule'),lx('Spulen'))
const orders=n=>quantity(n,lx('Auftrag'),lx('Aufträge'))
export const budget=(value,unknown,all)=>unknown===all&&all?lx('Preis offen'):(unknown?(isEnglish()?'from ':'ab '):'')+money(value)
export const usageCost=hist=>budget(hist.cost,hist.unpriced,hist.grams)
const activeOrders=r=>r.orders.filter(j=>j.active).length
const badge=(s,c)=>'<span class="supply-legend"><i style="background:var(--'+c+')"></i>'+h(s)+'</span>'
const fromToday=(cross,r)=>cross<=r.today?lx('Heute'):shortDate(cross)
export function typeLabel(g){
 return '<span class="row gap12">'+chip(g.color,'','big')+'<span class="supply-label">'+
  '<b class="clip" data-tip="'+h(variantName(g))+'">'+h(variantName(g))+'</b>'+
  '<small class="clip">'+h(spec(g))+'</small></span></span>'
}
function heading(label,icon,action='',button=''){
 return '<div class="line"><h3 class="row gap6">'+ic(icon,17)+h(label)+'</h3>'+
  (action?ib(action,'arrow-up-right',button,'','tiny'):'')+'</div>'
}

export function usageBars(data,metric='grams'){
 const max=Math.max(1,...data.daily.map(d=>d[metric]))
 return ('<div class="supply-bars" role="img" aria-label="'+lx('Verbrauch je Buchungstag')+'">')+data.daily.map(row=>{
  const tip=date(row.at)+' · '+weight(row.grams)+' · '+usageCost(row)
  const height=row[metric]>0?Math.max(3,100*row[metric]/max):0
  return '<span data-tip="'+h(tip)+'"'+(row.full?'':' class="partial"')+'><i style="height:'+height+'%"></i></span>'
 }).join('')+'</div><div class="line supply-caption"><small>'+shortDate(data.start)+'</small><small>'+shortDate(data.end)+'</small></div>'
}
export function historyDelta(history,metric='grams'){
 const before=history.prior?.[metric]
 if(!before||metric==='cost'&&(history.unpriced||history.prior.unpriced))return ''
 const change=+((history[metric]/before-1)*100).toFixed(1)||0
 return ('<small data-tip="'+lx('Veränderung zum vorherigen Zeitraum')+'">')+(change>0?'+':'')+fmt(change,1)+' %</small>'
}
function usageCard(r,metric){
 const hist=r.history,byPrice=metric==='cost'
 const buttons='<div class="segment supply-metric">'+[['grams','g'],['cost','€']].map(([key,title])=>'<button type="button" class="'+(key===metric?'active':'')+'"'+act('supplyMetric',key,key==='grams'?lx('Gramm anzeigen'):lx('Kosten anzeigen'))+'>'+title+'</button>').join('')+'</div>'
 return ('<section class="page-card supply-card supply-consumption"><div class="line"><h3>'+lx('Verbrauch ·')+' ')+r.config.history+(' '+lx('Tage')+'</h3>')+buttons+'</div>'+
  '<div class="row gap12 supply-value"><strong>'+(byPrice?usageCost(hist):mass(hist.grams))+'</strong>'+historyDelta(hist,metric)+'</div>'+
 (hist.grams>0?usageBars(hist,metric):('<div class="supply-no-data">'+lx('Noch keine Verbrauchsbuchungen im Zeitraum.')+'</div>'))+
  '<div class="line supply-bottom"><small>'+(byPrice?mass(hist.grams)+' verbraucht':usageCost(hist)+(hist.unpriced?'':(' '+lx('Material'))))+'</small>'+btn('supplyHistory',lx('Verlauf'),'chart-column','link small icon-r')+'</div></section>'
}
function demandCard(r){
 const n=activeOrders(r),extra=r.orders.filter(j=>['preview','receipt'].includes(j.source)).length
 const risks=r.groups.filter(g=>g.unplaced>0||g.swaps).length
 const q=r.orders.length-n-extra
 return '<section class="page-card supply-card">'+heading(lx('Druckbedarf'),'layers','supplyOrders',lx('Aufträge und Plätze prüfen'))+
 '<div class="row gap12 supply-value"><strong>'+mass(r.required)+'</strong><small>'+orders(r.orders.length)+'</small></div>'+
 '<div class="supply-facts"><span>'+badge(lx('Laufend'),'accent')+'<b>'+n+'</b></span><span>'+badge(lx('Vorgemerkt'),'sky')+'<b>'+q+'</b></span><span>'+badge(lx('Zusätzlich'),'purple')+'<b>'+extra+'</b></span></div>'+
 '<div class="line supply-bottom">'+(r.incomplete?tag((lx('Bedarf offen ·')+' ')+r.incomplete,'warn'):risks?tag(lx('Plätze prüfen'),'warn'):'<small>'+fmt(r.config.reserve,2)+(' '+lx('% Puffer')+'</small>'))+
 btn('supplyOrders',lx('Drucke wählen'),'chevron-right','link icon-r small')+'</div></section>'
}
function shoppingCard(r){
 const n=r.shopping.length,show=r.shopping.slice(0,5)
 const info=n?'<div class="supply-chips row gap6">'+show.map(g=>chip(g.color)).join('')+(n>5?'<small>+'+(n-5)+'</small>':'')+'</div>':''
 const description=n?mass(r.missing)+(' '+lx('bis zum Zielbestand')):r.incomplete?lx('Für bekannte Mengen ist genug Material erfasst.'):lx('Der geplante Bedarf ist gedeckt.')
 return '<section class="page-card supply-card">'+heading(lx('Nachkauf'),'shopping-cart','supplyShopping',lx('Einkaufsliste ansehen'))+
 '<div class="row gap12 supply-value"><strong class="'+(n?'warn':'accent')+'">'+packs(r.packs)+'</strong>'+(n?'<small>'+budget(r.cost,r.unpriced,n)+'</small>':'')+'</div>'+
 '<div class="supply-facts"><p>'+h(description)+'</p>'+info+'</div>'+
 '<div class="line supply-bottom"><small>'+(n?quantity(n,lx('Variante'),lx('Varianten')):lx('Keine Fehlmenge'))+'</small>'+btn('supplyShopping',lx('Einkaufsliste'),'chevron-right','link small icon-r')+'</div></section>'
}
export function dashboard(r,st){
 const types=[...new Set(r.groups.map(g=>g.type))].sort()
 if(!types.includes(st.type))st.type=''
 return '<div class="supply-dashboard">'+usageCard(r,st.metric)+demandCard(r)+shoppingCard(r)+'</div>'+
 (r.incomplete?'<button type="button" class="supply-alert"'+act('supplyOrders')+'>'+ic('triangle-alert',16)+'<span class="grow">'+
  h(orders(r.incomplete)+(r.incomplete===1?' ist':' sind')+(' '+lx('nur teilweise oder gar nicht zugeordnet.'))+(r.unknown?(' '+lx('Offen ·')+' ')+weight(r.unknown):''))+('</span>'+lx('Prüfen'))+ic('chevron-right',15)+'</button>':'')+
 ('<div class="line supply-toolbar"><div class="row gap12"><h2>'+lx('Materialbedarf')+'</h2>')+
 ('<select data-f="supplyHorizon" aria-label="'+lx('Planungszeitraum')+'">')+horizons.map(n=>opt(n,n+(' '+lx('Tage bis')+' ')+shortDate(new Date(r.today).setDate(new Date(r.today).getDate()+n-1)),r.config.horizon)).join('')+'</select></div>'+
 '<div class="row"><label class="search">'+ic('search',16)+('<input type="search" data-f="supplyQuery" placeholder="'+lx('Material, Farbe …')+'" aria-label="'+lx('Materialbedarf durchsuchen')+'" value="')+h(st.query)+'"></label>'+
 ('<select data-f="supplyType" aria-label="'+lx('Materialtyp')+'">')+opt('',lx('Alle Materialien'),st.type)+types.map(t=>opt(t,t,st.type)).join('')+'</select>'+
 ('<select data-f="supplyFilter" aria-label="'+lx('Bedarf filtern')+'">')+[['all',lx('Alle Varianten')],['missing',lx('Nachkauf')],['review',lx('Plätze prüfen')],['goal',lx('Mit Ziel')],['jobs',lx('Mit Auftrag')]].map(([k,label])=>opt(k,label,st.filter)).join('')+'</select></div></div>'+
 ('<div id="supply-grid"></div><div class="supply-caption line"><small>'+lx('Materialtyp, Farbwert und Durchmesser müssen übereinstimmen.')+'</small>')+btn('supplyHelp',lx('So rechnet der Plan'),'circle-help','ghost small')+'</div>'
}
function status(g,r){
 if(g.missing)return tag(weight(g.missing)+' fehlen','warn')+('<small>'+lx('Bestellen bis')+' ')+fromToday(g.orderBy,r).toLowerCase()+'</small>'
 if(g.unplaced)return tag(lx('Platz prüfen'),'warn')+'<small>'+weight(g.unplaced)+' offen</small>'
 if(g.swaps)return tag(lx('Rollenwechsel'),'warn')
 if(g.review)return tag(lx('Zuordnung prüfen'),'warn')
 if(g.held>0)return tag(lx('Im Einsatz'))
 return g.lines.length||g.goal||g.demand>0?tag(lx('Gedeckt'),'good'):tag(lx('Kein Bedarf'))
}
function forecast(g){
 const ratio=Math.max(0,Math.min(100,100*g.forecast/Math.max(1,g.balance)))
 return '<span class="supply-result '+(g.missing?'attention':'')+'"><b>'+weight(g.forecast)+'</b>'+
  '<span class="meter"><i style="width:'+ratio+'%"></i></span></span>'
}
export function groupRows(r,st){
 const q=st.query.toLowerCase().trim().split(/\s+/)
 const all=r.groups.filter(g=>{
  if(st.type&&g.type!==st.type)return false
  if(st.filter==='missing'&&!g.missing||st.filter==='review'&&!g.review||st.filter==='goal'&&!g.goal||st.filter==='jobs'&&!g.lines.length)return false
  const source=[g.type,g.color,g.goal?.note,...g.rolls.flatMap(s=>[s.name,s.location,s.lot,s.code,s.brand])].join(' ').toLowerCase()
  return q.every(x=>source.includes(x))
 })
 if(!all.length){
  const first=!r.groups.length
  return '<div class="page-card">'+(first?empty('spool',lx('Der erste Materialplan'),lx('Erfasse Spulen oder wähle einen berechneten Druck. Du kannst auch einen Zielbestand für eine Farbe anlegen.'),btn('supplyOrders',lx('Drucke wählen'),'layers')+btn('supplyGoal',lx('Ziel hinzufügen'),'plus','primary')):
   empty('search-x',lx('Keine passenden Varianten'),lx('Die Filter beziehen sich nur auf diese Tabelle.'),btn('supplyClear',lx('Filter zurücksetzen'),'rotate-ccw')))+'</div>'
 }
 const head=('<div class="supply-columns supply-table-head"><span>'+lx('Material und Farbe')+'</span><span>'+lx('Bestand')+'</span><span data-tip="'+lx('Restbedarf der gewählten Drucke inklusive Puffer')+'">'+lx('Druckbedarf')+'</span><span data-tip="'+lx('Rest nach Aufträgen und gegebenenfalls höherem Verbrauch aus der Historie')+'">'+lx('Prognose')+'</span><span>'+lx('Zielbestand')+'</span><span>'+lx('Empfehlung')+'</span><span></span></div>')
 return '<div class="page-card supply-table">'+head+all.slice(0,st.limit).map(g=>{
  const count=new Set(g.lines.map(l=>l.order.key)).size
  return '<div class="supply-columns supply-row">'+
   '<button type="button" class="supply-name"'+act('supplyDetail',g.key)+'>'+typeLabel(g)+'</button>'+
   '<span><b>'+weight(g.balance)+'</b><small>'+packs(g.rolls.length)+'</small></span>'+
   '<span><b>'+(g.required?weight(g.required):'–')+'</b><small>'+(count?orders(count):'')+'</small></span>'+
   '<button type="button"'+act('supplyDetail',g.key,lx('Prognose und Spulen ansehen'))+'>'+forecast(g)+'</button>'+
   '<button type="button" class="target-link"'+act('supplyGoal',g.key,lx('Zielbestand bearbeiten'))+'>'+(g.goal?weight(g.minimum):lx('Ziel'))+ic(g.goal?'pencil':'plus',14)+'</button>'+
   '<span>'+status(g,r)+'</span>'+ib('supplyDetail','chevron-right',lx('Materialdetails'),g.key,'tiny')+'</div>'
 }).join('')+(all.length>st.limit?'<div class="row-center mt mb">'+btn('supplyMore',(lx('Mehr Varianten ·')+' ')+(all.length-st.limit)+' weitere','chevron-down','small')+'</div>':'')+'</div>'
}
export function projection(g,r){
 const max=Math.max(1,g.balance,g.minimum),min=Math.min(g.forecast,0)
 const y=n=>12+(max-n)/(max-min)*87
 const pos=(n,d=0)=>n.toFixed(d)
 const rows=[{at:r.now,balance:g.balance},...g.days]
 const points=rows.map((d,i)=>[pos(700*i/(rows.length-1),2),pos(y(d.balance),2)])
 const line=points.map(p=>p.join(',')).join(' ')
 const warn=g.missing>0?'var(--warm)':'var(--accent)'
 return ('<div class="supply-chart"><div class="line"><b>'+lx('Erwarteter Bestand')+'</b><span class="supply-legend">')+
  (g.minimum?badge((lx('Ziel')+' ')+weight(g.minimum),'purple'):'')+'</span></div>'+
 '<svg viewBox="0 0 700 110" preserveAspectRatio="none" role="img" aria-label="'+h((lx('Von')+' ')+weight(g.balance)+' auf '+weight(g.forecast))+'">'+
 '<line x2="700" y1="'+y(0)+'" y2="'+y(0)+'" stroke="var(--stroke)"/>'+
 '<polygon points="0,110 '+line+' 700,110" fill="'+warn+'" opacity=".08"/>'+
 (g.minimum?'<line x2="700" y1="'+y(g.minimum)+'" y2="'+y(g.minimum)+'" stroke="var(--purple)" stroke-dasharray="5 6" stroke-width="1.5"/>':'')+
 '<polyline points="'+line+'" stroke="'+warn+'" stroke-width="2.5" stroke-linejoin="round" fill="none"/>'+
 rows.map((d,i)=>'<rect x="'+(points[i][0]-350/(rows.length-1))+'" width="'+700/(rows.length-1)+'" y="0" height="110" fill="transparent" data-tip="'+h((i?date(d.at):lx('Jetzt'))+' · '+weight(d.balance))+'"/>').join('')+'</svg>'+
 ('<div class="line"><small>'+lx('Jetzt ·')+' ')+weight(g.balance)+'</small>'+(g.cross?('<small class="warn">'+lx('Unter Ziel ab')+' ')+fromToday(g.cross,r).toLowerCase()+'</small>':'')+
 '<small>'+shortDate(r.end-1)+' · '+weight(g.forecast)+'</small></div></div>'
}
export function usageText(hist){
 return (hist.estimated?(lx('Davon')+' ')+weight(hist.estimated)+(' '+lx('aus geschätzten Druckbuchungen.')+' '):'')+
 (hist.legacy?weight(hist.legacy)+(' '+lx('aus älteren Buchungen ohne gespeicherte Materialdaten zählen nur zur Gesamtsumme.')+' '):'')+
 (hist.repriced?(lx('Für')+' ')+weight(hist.repriced)+(' '+lx('ohne gespeicherten Preis gilt der aktuelle Spulenpreis.')+' '):'')+
 (hist.unpriced?(lx('Für')+' ')+weight(hist.unpriced)+(' '+lx('fehlen Preisangaben. Diese Mengen sind in den Kosten nicht enthalten.')):'')
}
function piece(p,r,apply){
 const s=p.spool
 const info=[s.location,s.code,s.lot?(lx('Charge')+' ')+s.lot:''].filter(Boolean).join(' · ')
 return '<div class="supply-piece row">'+ic('corner-down-right',15)+chip(s.color,'','tiny')+'<div class="grow supply-label"><b class="clip">'+h(s.name)+'</b>'+
  (info?'<small class="clip">'+h(info)+'</small>':'')+'</div><div class="supply-label align-right"><b>'+weight(p.grams)+('</b><small data-tip="'+lx('Rest nach allen hier ausgewählten Drucken')+'">')+weight(p.left)+' frei</small></div>'+
  (apply?ib('supplyApply','box',lx('Auf der aktuellen Platte verwenden'),JSON.stringify([s.id,r.slot])):ib('spoolDetail','arrow-up-right',lx('Spule ansehen'),s.id,'tiny'))+'</div>'
}
export function allocation(r,{group=false,apply=false}={}){
 const label=group?r.order.name:r.material||r.type||lx('Material offen')
 const amount=r.required??r.left,planned=r.required!=null
 const info=[(lx('Platz')+' ')+(r.slot||'–'),r.type,r.diameter?fmt(r.diameter,3)+' mm':'',r.booked?weight(r.booked)+' gebucht':''].filter(Boolean).join(' · ')
 let warnings=[]
 if(planned&&r.conflict)warnings.push(lx('Belegung prüfen'))
 if(r.alternative&&r.pieces?.length)warnings.push(lx('Andere Spule vorgeschlagen'))
 if(r.densityChanged)warnings.push(lx('Dichte der Spule berücksichtigt'))
 if(r.swap)warnings.push(lx('Rollenwechsel nötig'))
 if(r.gap)warnings.push(weight(r.gap)+(' '+lx('ohne passende Spule')))
 if(!r.key)warnings.push(lx('Zuordnung offen'))
 return '<div class="supply-slot"><div class="row">'+(r.key?chip(r.color,r.slot||''):'<span class="badge">'+ic('circle-help',15)+'</span>')+
 '<div class="supply-label grow"><b class="clip" data-tip="'+h(label)+'">'+h(label)+'</b><small class="clip">'+h(info)+'</small></div><b>'+(r.grams?weight(amount):'–')+'</b></div>'+
 (r.pieces||[]).map(p=>piece(p,r,apply&&r.pieces.length===1&&!r.gap)).join('')+
 (warnings.length?'<p class="warn small mt6">'+h(warnings.join(' · '))+'</p>':'')+'</div>'
}
export function orderInfo(j,report,apply=false){
 if(!j)return empty('layers',lx('Noch keine Drucke'),lx('Slicen und Vormerken legt neue Aufträge für die Planung bereit.'))
 const total=j.lines.reduce((a,r)=>a+(r.required??r.left),0)
 const subtitle=[j.printer||sourceName[j.source],j.planned?date(j.planned,true):'',j.seconds?time(j.seconds):''].filter(Boolean).join(' · ')
 return '<div class="supply-job-head"><h3>'+h(j.name)+'</h3><p class="mt6">'+h(subtitle)+'</p>'+
 '<div class="line mt"><small>'+(j.selected?(lx('Bedarf mit')+' ')+fmt(report.config.reserve,2)+(' '+lx('% Puffer')):lx('Außerhalb der Auswahl'))+'</small><b>'+(total?weight(total):'–')+'</b></div></div>'+
 (j.duplicate?hint(lx('Ein weiterer Eintrag hat dieselben Druckwerte. Nur für eine zusätzliche Kopie auswählen.'),'copy','warn'):'')+
 (j.warnings.length?hint(j.warnings.join(' '),'triangle-alert','warn'):'')+
 j.lines.map(r=>allocation(r,{apply})).join('')
}
