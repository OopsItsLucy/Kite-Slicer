import {S,api,$,$$,h,ic,ib,btn,act,opt,field,hint,tag,numberInput,toggle,modal,confirmFoot,submitBtn,ask,fmt,money,date,chip,empty,call,toast,saveSoon,err,use} from './base.mjs'
import {historyWindows,horizons,stockGoal,supplyPrefs,supplyReport,shoppingCSV,allocationCSV} from '../core/supply.mjs'
import {csv} from '../core/table.mjs'
import {dashboard,groupRows,variantName,spec,typeLabel,allocation,projection,usageBars,usageText,usageCost,orderInfo,sourceName,weight,mass,packs,budget} from './supply-view.mjs'

const defaults=()=>({metric:'grams',type:'',query:'',filter:'all',limit:80,included:new Set(),excluded:new Set()})
let state=defaults(),source,latest,context,liveTimer
const guard=fn=>async(...args)=>{try{return await fn(...args)}catch(e){toast(err(e),'error')}}
const action=(id,label,icon='',cls='')=>'<button type="button" class="btn '+cls+'" data-supply="'+id+'">'+ic(icon,16)+h(label)+'</button>'
const saveCSV=async(name,data)=>{
 if(await api.saveFile({name,format:'csv',data}))toast('CSV gespeichert.')
}
const previewData=()=>S.plates.flatMap(plate=>{
 const p=S.previews.get(plate.id)
 if(!p?.token||p.external)return []
 return [{id:plate.id,when:p.when,profile:p.id,printer:p.profile,name:p.name||plate.name,tools:p.tools,stats:p.stats,process:p.process}]
})
function report(draft=state){
 return supplyReport(S.inventory,{queue:S.queue,previews:previewData(),devices:S.devices,
  reserve:S.config.rates?.reserve,included:draft.included,excluded:draft.excluded})
}
function store(changes){
 const {reserve,...prefs}=supplyPrefs({...S.inventory.supply,...changes})
 S.inventory.supply=prefs
 saveSoon()
 drawSupply()
}
function grid(){
 const el=$('#supply-grid')
 if(el&&latest)el.innerHTML=groupRows(latest,state)
}
export function drawSupply(live=false){
 const root=$('#supply-root')
 if(!root)return
 if(live){
  if(!liveTimer)liveTimer=setTimeout(()=>{liveTimer=null;drawSupply()},850)
  return
 }
 if(source!==S.inventory){
  state=defaults()
  source=S.inventory
 }
 const active=document.activeElement,focused=root.contains(active)&&active?.dataset?.f
 const cursor=focused&&active.type==='search'?[active.selectionStart,active.selectionEnd]:null
 latest=report()
 root.innerHTML=dashboard(latest,state)
 grid()
 if(focused){
  const field=$('[data-f="'+focused+'"]',root)
  field?.focus({preventScroll:true})
  if(cursor)field?.setSelectionRange(...cursor)
 }
}

function settings(){
 const c=supplyPrefs(S.inventory.supply,S.config.rates?.reserve)
 const linked=c.buffer===null
 const body='<div class="grid2">'+
 field('Planungszeitraum','<select name="horizon">'+horizons.map(n=>opt(n,n+' Tage ab heute',c.horizon)).join('')+'</select>')+
 field('Vergleichszeitraum','<select name="history">'+historyWindows.map(n=>opt(n,n+' volle Tage',c.history)).join('')+'</select>')+'</div>'+
 '<div class="column gap16 mt20">'+toggle('undated',c.undated,'Vormerkungen ohne Datum einplanen')+
 toggle('project',c.project,'Bisherigen Verbrauch hochrechnen')+'</div>'+
 '<p class="copy small mt">Ab sieben vollen Tagen mit Buchungen an mindestens zwei Tagen zählt je Farbe der höhere Wert aus Druckplan und Hochrechnung.</p><hr>'+
 '<div class="row gap16"><div class="grow">'+toggle('inheritReserve',linked,'Puffer aus dem Kostenrechner')+
 '<p class="small mt6">Gilt für den Restbedarf der Drucke.</p></div>'+
 field('Druckpuffer',numberInput('buffer',c.reserve,0,100,'any','%','required'))+'</div>'+
 '<div class="mt20">'+hint('Alle Vorschläge sind lokal. Der Plan löst weder Buchungen noch Drucke oder Bestellungen aus.')+'</div>'
 const d=modal({title:'Materialplanung',icon:'sliders-horizontal',width:550,body,foot:confirmFoot('Speichern'),submit:f=>{
  store({horizon:+f.get('horizon'),history:+f.get('history'),undated:f.has('undated'),project:f.has('project'),
   buffer:f.has('inheritReserve')?null:+f.get('buffer')})
 }})
 const inherit=$('[name=inheritReserve]',d),buffer=$('[name=buffer]',d)
 const change=()=>{
  buffer.disabled=inherit.checked
  if(inherit.checked)buffer.value=supplyPrefs({},S.config.rates?.reserve).reserve
 }
 inherit.onchange=change;change()
}
function help(){
 const tips=[
  ['Warum kann die Prognose niedriger sein?','Der Druckbedarf umfasst den offenen Teil laufender Drucke und gewählte Aufträge mit Puffer. Ist der typische Verbrauch im gleichen Zeitraum höher, gilt dieser Wert. Bereits heute gebuchtes Material wird von der Hochrechnung abgezogen.'],
  ['Welche Drucke werden berücksichtigt?','Laufende Drucke brauchen eine passende Übertragung. Nur bereits zugeordnete Messungen mindern ihren Planwert. Vorgemerkte Drucke zählen bis zum letzten Planungstag. Übertragene Vormerkungen zählen nicht erneut. Ungestartete Übertragungen und berechnete Platten kannst du zusätzlich auswählen.'],
  ['Wie werden Spulen verteilt?','Materialtyp, genauer Farbwert und Durchmesser bilden eine Variante. Zuerst werden laufende Drucke und feste Spulenwünsche geprüft. Für die übrigen Plätze sucht der Plan die kleinste ausreichende Spule. Er berücksichtigt die Dichte und darf Restmengen zwischen aufeinanderfolgenden Drucken aufteilen.'],
  ['Was muss ich selbst prüfen?','Gleichzeitige Plätze benötigen getrennte Rollen. Drucke ohne Termin gelten als nacheinander ausführbar. Bei einem Wechsel prüfst du selbst die reale Belegung, Charge und Druckeinstellungen. Die Zuordnung ist ein Vorschlag.'],
  ['Wie entsteht die Einkaufsliste?','Wenn der prognostizierte Rest unter dem gewünschten Zielbestand liegt, wird die Fehlmenge auf ganze Spulen aufgerundet. Ohne eigenes Ziel gelten 0 g. Lieferzeiten sind Kalendertage. Die Warnschwelle einer einzelnen Spule bleibt unabhängig.']
 ]
 modal({title:'So rechnet der Materialplan',icon:'calculator',width:640,
  body:tips.map(([q,a])=>'<section class="supply-explain"><h3>'+q+'</h3><p class="copy mt6">'+a+'</p></section>').join(''),
  foot:btn('dismiss','Fertig','','primary')})
}
function goal(key){
 const r=report(),g=r.groups.find(g=>g.key===key)
 if(key&&!g)throw Error('Diese Variante ist nicht mehr verfügbar.')
 const current=g?.goal
 const types=[...new Set(['PLA','PETG','ASA','TPU',...r.groups.map(g=>g.type),...S.meta.materials.map(m=>m.type)])].filter(Boolean).sort()
 const identity=g?typeLabel(g):
  '<div class="grid3">'+field('Material','<input name="type" list="goal-types" maxlength="32" required value="PLA"><datalist id="goal-types">'+types.map(t=>opt(t,t)).join('')+'</datalist>')+
  field('Farbwert','<div class="row gap6"><input type="color" aria-label="Farbe wählen" value="#69cfa2"><input name="color" value="#69CFA2" maxlength="7" required></div>')+
  field('Durchmesser',numberInput('diameter',1.75,.5,5,'any','mm','required'))+'</div>'
 const body=identity+'<hr><div class="grid2">'+
 field('Zielbestand',numberInput('minimum',g?.minimum||0,0,1e7,'any','g','required autofocus'),'So viel soll nach dem Zeitraum bleiben.')+
 field('Gewicht je neuer Spule',numberInput('pack',g?.pack||1000,1,200000,'any','g','required'),'Netto, ohne Leerspule.')+'</div>'+
 '<div class="grid2 mt">'+field('Preis je kg',numberInput('price',current?.price??'',0,9999,'any','€','placeholder="'+h(g?.price!=null?fmt(g.price,2):'Optional')+'"'),'Leer lassen für den letzten bekannten Preis.')+
 field('Lieferzeit',numberInput('days',current?.days??0,0,365,1,'Tage','required'),'In Kalendertagen.')+'</div>'+
 '<div class="mt">'+field('Artikel oder Notiz','<input name="note" maxlength="160" placeholder="Optional, z. B. Serie oder Artikelnummer" value="'+h(current?.note)+'">')+'</div>'+
 '<div class="mt20" data-example></div>'
 const d=modal({title:g?'Zielbestand bearbeiten':'Zielbestand hinzufügen',width:615,cls:'supply-goal',icon:'target',body,
  foot:(current?action('remove','Ziel entfernen','trash-2','ghost red')+'<span class="grow"></span>':'')+confirmFoot('Speichern'),
  submit:f=>{
   const data=stockGoal({...g,...Object.fromEntries(f)})
   const goals=r.config.goals.filter(x=>x.key!==data.key)
   if(!g&&goals.length<r.config.goals.length)throw Error('Für diese Variante gibt es bereits ein Ziel. Bitte in der Tabelle bearbeiten.')
   store({goals:[...goals,data]})
  }})
 if(current)$('[data-supply=remove]',d).onclick=guard(async()=>{
  if(await ask('Ziel entfernen?','Zielbestand, Lieferzeit und eigene Kaufangaben werden für diese Variante gelöscht. Die Spulen bleiben erhalten.','Entfernen',true)){
   store({goals:r.config.goals.filter(x=>x.key!==key)});d.close()
  }
 })
 const swatch=$('input[type=color]',d),code=$('[name=color]',d)
 d.oninput=e=>{
  if(swatch&&e.target===swatch)code.value=swatch.value.toUpperCase()
  if(code&&e.target===code&&/^#[a-f\d]{6}$/i.test(code.value))swatch.value=code.value
  estimate()
 }
 function estimate(){
  const output=$('[data-example]',d)
  try{
   const data=stockGoal({...g,...Object.fromEntries(new FormData($('form',d)))})
   const group=r.groups.find(g=>g.key===data.key),needed=Math.max(0,data.minimum-(group?.forecast||0))
   const count=Math.ceil(needed/data.pack-1e-12)||0
   output.innerHTML=hint('Prognose · '+weight(group?.forecast||0)+'  ·  '+(count?weight(needed)+' fehlen, Vorschlag '+packs(count):'Ziel gedeckt.'),count?'shopping-cart':'circle-check',count?'':'good')
  }catch(e){output.innerHTML=hint(err(e),'triangle-alert','warn')}
 }
 estimate()
}

function detail(key){
 const reportNow=report(),g=reportNow.groups.find(g=>g.key===key)
 if(!g)throw Error('Diese Variante ist nicht mehr verfügbar.')
 const config=reportNow.config
 const top=[['Bestand',weight(g.balance)],['Druckbedarf',weight(g.required)],['Zusatzbedarf',weight(g.extra)],['Zielbestand',weight(g.minimum)]]
 const rollRows=[...g.stock].sort((a,b)=>a.spool.remaining-b.spool.remaining).map(v=>{
  const s=v.spool,meta=[s.brand,s.location,s.code,s.lot?'Charge '+s.lot:''].filter(Boolean).join(' · ')
  return '<div class="supply-roll row">'+chip(s.color)+'<span class="supply-label grow"><b class="clip">'+h(s.name)+'</b><small class="clip">'+h(meta)+'</small></span>'+
   '<span class="supply-label align-right"><b>'+weight(s.remaining)+'</b><small>'+(v.held?'Im Einsatz':weight(v.left)+' frei')+'</small></span>'+
   btn('supplyApply','Verwenden','box','ghost small',JSON.stringify([s.id,0]),'Auf der aktuellen Platte verwenden',v.held||v.left<=0)+ib('spoolDetail','arrow-up-right','Spule ansehen',s.id)+'</div>'
 }).join('')
 const body='<div class="grid4 supply-totals">'+top.map(([label,value])=>'<div><small>'+label+'</small><b>'+value+'</b></div>').join('')+'</div>'+
 projection(g,reportNow)+
 '<p class="copy small mt">In '+config.history+' Tagen wurden '+weight(g.history.grams)+' für '+money(g.history.cost)+' gebucht. '+
 (!config.project?'Die Hochrechnung ist ausgeschaltet.':g.history.rate!==null?'Für die Hochrechnung gelten '+weight(g.history.rate)+' pro Tag.':'Für eine Hochrechnung fehlen noch Vergleichstage.')+'</p>'+
 (g.held?'<div class="mt">'+hint(weight(g.held)+' sind mit einem Druck ohne vollständige Verbrauchsdaten verknüpft. Sie zählen zum Bestand, bleiben bei den Spulenvorschlägen aber gesperrt.','triangle-alert','warn')+'</div>':'')+
 (g.lines.length?'<hr><h3>Geplante Plätze · '+g.lines.length+'</h3><div class="supply-alloc">'+g.lines.map(l=>allocation(l,{group:true})).join('')+'</div>':'')+
 '<hr><div class="line"><h3>Spulen · '+g.rolls.length+'</h3>'+action('add','Spule erfassen','plus','small')+'</div>'+
 (rollRows||'<p class="copy mt">Keine Spule mit diesen Materialdaten erfasst.</p>')+
 '<p class="small copy mt">„Frei“ ist der ungenutzte Rest nach der Verteilung auf die gewählten Drucke. Keine Spule wird dadurch abgebucht.</p>'
 const d=modal({title:variantName(g),subtitle:spec(g),icon:'spool',cls:'supply-detail',width:754,body,
  foot:action('goal','Zielbestand','target','ghost')+'<span class="grow"></span>'+btn('dismiss','Schließen')+
   (g.missing?action('shop','Einkaufsliste','shopping-cart','primary'):action('jobs','Drucke prüfen','layers','primary'))})
 $('[data-supply=goal]',d).onclick=guard(()=>{d.close();goal(key)})
 $('[data-supply=add]',d).onclick=guard(()=>{
  d.close()
  context.add({type:g.type,color:g.color,diameter:g.diameter,name:g.rolls[0]?.name||'',total:g.pack,remaining:g.pack,
   ...(g.price==null?{}:{price:g.price}),...(g.rolls[0]?{density:g.rolls[0].density,brand:g.rolls[0].brand}:{})})
 })
 const next=$('[data-supply=shop],[data-supply=jobs]',d)
 next.onclick=guard(()=>{d.close();if(g.missing)shopping();else chooseOrders()})
}

function history(){
 const r=report(),hist=r.history,c=r.config
 const comparison=hist.prior
 const values=[['Verbrauch',mass(hist.grams)],['Materialkosten',usageCost(hist)],
  ['Verbrauchstage',String(hist.daily.filter(d=>d.grams>0).length)],['Heute separat',weight(hist.today)]]
 const body='<div class="grid4 supply-totals">'+values.map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('')+'</div>'+
 '<div class="line mt20"><h3>Buchungen pro Tag</h3><div class="segment supply-metric">'+['grams','cost'].map(metric=>'<button type="button" data-chart="'+metric+'">'+(metric==='grams'?'Gramm':'Euro')+'</button>').join('')+'</div></div><div class="supply-history-chart"></div>'+
 (comparison?'<p class="small copy">Vorherige '+c.history+' Tage · '+mass(comparison.grams)+' · '+usageCost(comparison)+'</p>':'')+
 '<p class="copy small mt">Es zählen abgeschlossene Kalendertage mit Verbrauchsbuchungen, auch für archivierte Spulen. Stornos, Bestandskorrekturen und Messungen auf der Waage bleiben außen vor. '+h(usageText(hist))+'</p>'+
 '<hr><h3>Aktive Varianten mit Verbrauch</h3><div class="mt">'+
 ([...r.groups].filter(g=>g.history.grams>0).sort((a,b)=>b.history.grams-a.history.grams).map(g=>
  '<div class="supply-history-line">'+typeLabel(g)+'<b>'+weight(g.history.grams)+'</b><span>'+usageCost(g.history)+'</span></div>').join('')||'<p class="copy">Noch keine Buchungen für aktive Varianten.</p>')+'</div>'
 const d=modal({title:'Verbrauch und Kosten',subtitle:date(hist.start)+' bis '+date(hist.end),icon:'chart-column',width:720,body,
  foot:action('daily','Tage als CSV','download','ghost')+'<span class="grow"></span>'+btn('dismiss','Fertig','','primary')})
 function draw(metric){
  $('.supply-history-chart',d).innerHTML=usageBars(hist,metric)
  for(const b of $$('[data-chart]',d))b.classList.toggle('active',b.dataset.chart===metric)
 }
 for(const b of $$('[data-chart]',d))b.onclick=()=>draw(b.dataset.chart)
 draw(state.metric)
 $('[data-supply=daily]',d).onclick=guard(()=>saveCSV('Filamentverbrauch',csv([
  ['Buchungstag','Verbrauch_g','Materialkosten_EUR','Geschätzt_aus_Druckplan_g','Mit_heutigem_Preis_g','Ohne_Materialdaten_g','Ohne_Preis_g'],
  ...hist.daily.map(x=>[date(x.at),+x.grams.toFixed(5),x.unpriced&&x.grams===x.unpriced?null:+x.cost.toFixed(5),+x.estimated.toFixed(5),+x.repriced.toFixed(5),+x.legacy.toFixed(5),+x.unpriced.toFixed(5)])
 ])))
}

function chooseOrders(){
 const draft={included:new Set(state.included),excluded:new Set(state.excluded)}
 let r=report(draft),selected=r.orders.find(j=>j.incomplete)?.key||r.orders[0]?.key||r.jobs[0]?.key
 const body='<div class="line"><small data-order-summary></small>'+action('reset','Standardauswahl','rotate-ccw','ghost small')+'</div>'+
 '<div class="supply-picker"><div class="supply-jobs"></div><div class="supply-order"></div></div>'+
 '<p class="copy small" data-order-note></p>'
 const d=modal({title:'Drucke und Spulen',icon:'layers',subtitle:'Auswahl für diese Sitzung · keine Reservierung oder Abbuchung',cls:'supply-orders',width:960,body,
  foot:action('csv','Packliste als CSV','download','ghost')+'<span class="grow"></span>'+btn('dismiss','Zurück')+submitBtn('Auswahl übernehmen'),
  submit:()=>{Object.assign(state,draft);drawSupply()}})
 const list=$('.supply-jobs',d),info=$('.supply-order',d)
 function draw(){
  r=report(draft)
  const offset=list.scrollTop,position=new Map(r.jobs.map((j,i)=>[j,i]))
  const labels=[['active','Laufende Drucke'],['queue','Vormerkungen'],['preview','Berechnete Platten'],['receipt','Übertragungen ohne Druck']]
  const groups=labels.map(([source,label])=>{
   const jobs=r.jobs.filter(j=>j.source===source)
   if(!jobs.length)return ''
   return '<h4>'+label+'</h4>'+jobs.map(j=>{
    const i=position.get(j)
    const note=j.reason||j.paused&&'Pausiert'||j.active&&'Laufend'||j.planned&&date(j.planned,true)||j.duplicate&&'Mögliche Kopie'||j.printer||sourceName[j.source]
    const warning=j.selected&&(j.incomplete||j.lines.some(l=>l.gap||l.conflict||l.swap))
    return '<div class="supply-job row '+(j.key===selected?'current':'')+'">'+
     '<input type="checkbox" data-order="'+i+'" aria-label="'+h(j.name)+' einplanen"'+(j.selected?' checked':'')+(j.active||!j.enabled?' disabled':'')+'>'+
     '<button type="button" class="row grow" data-see="'+i+'"><span class="supply-label grow"><b class="clip">'+h(j.name)+'</b><small class="clip">'+h(note)+'</small></span>'+
     (warning?ic('triangle-alert',15,'warn'):'')+'<small>'+(j.grams?weight(j.grams):'–')+'</small></button></div>'
   }).join('')
  }).join('')
  list.innerHTML=groups||'<p class="copy">Keine berechneten Platten, Drucke oder Übertragungen gefunden.</p>'
  list.scrollTop=offset
  const j=r.jobs.find(j=>j.key===selected)
  info.innerHTML=orderInfo(j,r,j?.source==='preview'&&j.selected)
  info.scrollTop=0
  $('[data-order-summary]',d).textContent=r.orders.length+' ausgewählt · '+mass(r.required)+' mit Puffer'+(r.incomplete?' · '+r.incomplete+' offen':'')
  $('[data-order-note]',d).textContent=['Laufende Drucke zählen automatisch. Wähle weitere Platten und Übertragungen nur für zusätzliche Drucke aus.',
   r.sent?'Bereits übertragen und ausgeblendet · '+r.sent:'',r.later?'Außerhalb des Zeitraums · '+r.later:''].filter(Boolean).join('  ')
  $('[data-supply=csv]',d).disabled=!r.orders.length
 }
 list.onclick=e=>{
  const button=e.target.closest('[data-see]')
  if(!button)return
  selected=r.jobs[+button.dataset.see]?.key;draw()
  $('[data-see="'+button.dataset.see+'"]',d)?.focus({preventScroll:true})
 }
 list.onchange=e=>{
  const input=e.target.closest('[data-order]')
  if(!input)return
  const item=r.jobs[+input.dataset.order]
  if(!item||item.active||!item.enabled)return
  selected=item.key
  draft.excluded.delete(item.choice);draft.included.delete(item.choice)
  if(input.checked!==item.defaultSelected)(input.checked?draft.included:draft.excluded).add(item.choice)
  draw()
  $('[data-order="'+input.dataset.order+'"]',d)?.focus({preventScroll:true})
 }
 $('[data-supply=reset]',d).onclick=()=>{draft.included.clear();draft.excluded.clear();draw()}
 $('[data-supply=csv]',d).onclick=guard(()=>saveCSV('Filament-Packliste',allocationCSV(report(draft))))
 draw()
}

function shopping(){
 const r=report()
 if(!r.shopping.length){
  const copy=r.incomplete?'Für die zugeordneten Mengen besteht kein Fehlbestand. Prüfe offene Drucke einzeln.':'Für die gewählten Drucke und Ziele ist genügend Material erfasst.'
  const d=modal({title:'Einkaufsliste',icon:'shopping-cart',body:empty('package-check','Kein Nachkauf geplant',copy),
   foot:action('target','Ziel hinzufügen','target','ghost')+'<span class="grow"></span>'+btn('dismiss','Fertig','','primary')})
  $('[data-supply=target]',d).onclick=guard(()=>{d.close();goal()})
  return
 }
 const body='<div class="supply-basket"><div class="basket-line basket-header"><span>Variante</span><span>Fehlmenge</span><span>Je Spule</span><span>Stück</span><span>Kosten</span></div>'+
 r.shopping.map((g,i)=>{
  const deadline=g.orderBy<=r.today?'Heute':date(g.orderBy)
  const pack=g.goal?'Gewicht aus Vorratsziel':g.rolls.length?'Letzte Spulengröße':'Annahme · 1 kg'
  return '<div class="basket-line" data-basket="'+i+'"><div>'+typeLabel(g)+(g.goal?.note?'<small class="clip basket-note">'+h(g.goal.note)+'</small>':'')+'</div>'+
   '<div><b>'+weight(g.missing)+'</b><small>Bis '+deadline.toLowerCase()+'</small></div>'+
   '<div><b data-tip="'+h(pack)+'">'+weight(g.pack)+'</b><small>'+(g.price==null?'Preis offen':money(g.price)+'/kg')+'</small></div>'+
   '<input type="number" step="1" min="0" max="10000000" required aria-label="Anzahl für '+h(variantName(g))+'" value="'+g.packs+'">'+
   '<b class="basket-cost"></b></div>'
 }).join('')+'</div><div class="line supply-sum"><span data-basket-label></span><b data-basket-total></b></div>'+
 '<p class="copy small mt">Mengen gelten für diesen Export. Mit 0 lässt du eine Variante aus. Ohne eigenes Ziel gelten die letzte Spulengröße oder 1 kg als Vorschlag. Fehlende Preise bleiben offen.</p>'+
 (r.incomplete?'<div class="mt">'+hint('Nicht zugeordnete Druckmengen sind in der Liste nicht enthalten.','triangle-alert','warn')+'</div>':'')
 let items=[]
 const d=modal({title:'Einkaufsliste',subtitle:'Plan bis '+date(r.end-1)+' · Einkaufsvorschlag ohne Bestellung',icon:'shopping-cart',cls:'supply-shopping',width:860,body,
  foot:action('reset','Vorschlag zurücksetzen','rotate-ccw','ghost')+'<span class="grow"></span>'+btn('dismiss','Fertig')+submitBtn('Als CSV speichern','download'),
  submit:async()=>{if(items.length)await saveCSV('Filament-Einkaufsliste',shoppingCSV({...r,shopping:items}));return false}})
 function update(){
  items=[]
  for(const row of $$('[data-basket]',d)){
   const g=r.shopping[+row.dataset.basket],input=$('input',row)
   const n=input.validity.valid?+input.value:0
   const cost=g.price!=null?+(n*g.pack*g.price/1000).toFixed(6):null
   $('.basket-cost',row).textContent=!n?'–':cost==null?'Offen':money(cost)
   row.classList.toggle('skipped',!n)
   if(n)items.push({...g,packs:n,cost})
  }
  const count=items.reduce((s,g)=>s+g.packs,0),buy=items.reduce((s,g)=>s+g.packs*g.pack,0)
  const unknown=items.filter(g=>g.price==null).length
  $('[data-basket-label]',d).textContent=packs(count)+' · '+mass(buy)+(unknown?' · '+unknown+' ohne Preis':'')
  $('[data-basket-total]',d).textContent=budget(items.reduce((s,g)=>s+(g.cost||0),0),unknown,items.length)
  $('[type=submit]',d).disabled=!items.length
 }
 d.oninput=update
 $('[data-supply=reset]',d).onclick=()=>{$('form',d).reset();update()}
 update()
}

export function registerSupply(handlers){
 context=handlers
 use({
  supplySettings:settings,supplyOrders:chooseOrders,supplyShopping:shopping,supplyGoal:goal,
  supplyHistory:history,supplyDetail:detail,supplyHelp:help,
  supplyMetric:value=>{state.metric=value;drawSupply()},
  supplyClear:()=>{Object.assign(state,{query:'',type:'',filter:'all',limit:80});drawSupply()},
  supplyMore:()=>{state.limit+=100;grid()},
  supplyApply:v=>{
   const [id,slot]=JSON.parse(v)
   context.apply(id,slot)
  }
 },{
  supplyHorizon:value=>store({horizon:+value}),
  supplyFilter:value=>{state.filter=value;state.limit=80;grid()},
  supplyType:value=>{state.type=value;state.limit=80;grid()}
 },{
  supplyQuery:value=>{state.query=value;state.limit=80;grid()}
 })
}
