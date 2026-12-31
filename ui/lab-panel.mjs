import {h,ic,ib,btn,act,opt,hint,tag,fmt,chip,shortMat,shortProcess,date} from './base.mjs'
import {plateLabel} from './sidebar.mjs'
import {miniature} from './miniature.mjs'
import {labKinds} from '../core/lab-plan.mjs'
import {labGeometry} from '../core/lab-geometry.mjs'
import {labStatus,matchesLabSpool,matchesLabMaterial} from '../core/lab-log.mjs'

export const labIcons={flow:'layers',bridge:'bridge',purge:'droplets'}
export const labNumber=(v,unit='',digits=3)=>v!==''&&v!=null&&Number.isFinite(+v)?fmt(+v,digits)+(unit?' '+unit:''):'–'
export const labValue=(p,v)=>labNumber(v,labKinds[p.kind].unit,p.kind==='purge'?2:5)
export const labPlace=card=>chip(card.color,card.slot)+'<b class="clip">'+h(shortMat(card.material))+'</b>'
export const labPair=p=>'<span class="ml-pair">'+labPlace(p.from)+(p.to?ic('arrow-right',16)+labPlace(p.to):'')+'</span>'
export const labDevice=d=>d.printer+' · '+labNumber(d.nozzle,'mm',2)+' Düse · '+shortProcess(d.process)
export const labFact=(title,value)=>'<div class="ml-fact"><small>'+h(title)+'</small><b>'+h(value)+'</b></div>'
export const labFacts=rows=>'<div class="ml-facts">'+rows.map(([k,v])=>labFact(k,v)).join('')+'</div>'
export const labSelect=(k,rows,value,more='')=>'<select name="'+h(k)+'" '+more+'>'+rows.map(([id,text])=>opt(id,text,value)).join('')+'</select>'
const specs={
 flow:['Flache Plättchen vergleichen und den Materialfluss am Filamentplatz anpassen.','Pro Plättchen ein eigener Faktor'],
 bridge:['Freie Bahnen ohne Stützen prüfen und den Durchhang in Millimetern erfassen.','12 bis 36 mm freie Strecke'],
 purge:['Den Wechsel von einer Farbe zur nächsten mit eigenen Mengen prüfen.','Ein Wechsel pro Testplatte']
}
const images=new Map()

// The three overview illustrations use the actual solids in fixed accent colours.
// An individual plan renders its own dimensions, number of stages and filament.
function illustration(kind){
 if(!images.has(kind)){
  const rows=[1,2,3].map(n=>({n,value:1,setting:1}))
  const p={kind,slot:1,target:2,span:18,rows,count:3,settings:{},device:{printer:'',nozzle:.4},
   conditions:{initial_layer_print_height:.2,layer_height:.2}}
  const g=labGeometry(p,{W:130,D:130})
  const palette=kind==='purge'?['#6389e8','#efbb65']:kind==='flow'?['#4fc3ae','#66d5bb','#89eac9']:['#689adb','#8bb7ec','#abcef8']
  try{
   const url=miniature(g.parts.map((a,i)=>({points:a.points,color:palette[i]})),{width:544,height:172,
    direction:kind==='purge'?[.68,-1,.86]:kind==='bridge'?[.32,-1,.57]:[.38,-1,1.05],margin:1.26,edge:true})
   images.set(kind,'<img alt="" src="'+url+'">')
  }catch{return ic(labIcons[kind],42)}
 }
 return images.get(kind)
}

function labCards(ctx){
 return '<div class="ml-cards">'+Object.entries(labKinds).map(([kind,cfg])=>{
  const noPair=kind==='purge'&&(ctx.materials.length<2||ctx.meta.nozzles.length!==1)
  const [detail,meta]=specs[kind]
  const bottom=noPair?ctx.meta.cap<2||ctx.meta.nozzles.length!==1?'Gemeinsame Düse erforderlich':'Zweite Farbe einrichten':meta
  return '<button type="button" class="page-card ml-test ml-'+kind+'"'+act('labPlan',kind)+'><span class="ml-art">'+illustration(kind)+'</span>'+
   '<span class="ml-card-text"><span class="line"><strong>'+h(cfg.title)+'</strong>'+ic('arrow-up-right',17)+'</span>'+
   '<span>'+h(detail)+'</span><small>'+ic(labIcons[kind],15)+h(bottom)+'</small></span></button>'
 }).join('')+'</div>'
}

function activeStrip(ctx,slot){
 const {card:t,issue,spoolIssue}=ctx.materials[slot-1]
 const options=ctx.materials.map(({card:c})=>[c.slot,'Platz '+c.slot+' · '+shortMat(c.material)])
 const problem=ctx.blocked||issue||spoolIssue
 return '<div class="page-card ml-strip"><div class="ml-choose">'+chip(t.color,slot)+
 '<div>'+labSelect('labPlace',options,slot,'data-f="materialLabSlot" aria-label="Filamentplatz im Materiallabor"')+
 '<small class="clip">'+h(t.spoolName?[t.spoolName,t.lot?'Charge '+t.lot:''].filter(Boolean).join(' · '):'Ohne verknüpfte Spule')+'</small></div></div>'+
 labFact('Flussfaktor',labNumber(t.flow,'×',5))+labFact('Düse',labNumber(t.temp,'°C'))+
 labFact('Druckbett',labNumber(t.plate,'°C'))+labFact('Schicht',labNumber(ctx.current.layer_height,'mm'))+
 btn('labSheet','Datenblatt','file-text')+'</div>'+
 (problem?hint('Platz '+slot+' · '+problem,'triangle-alert','warn'):'')
}

export function filterLab(ctx,slot,selection,all){
 const t=ctx.materials[slot-1].card
 return all.filter(({plan:p,review})=>{
  if(selection.focus&&!matchesLabSpool(p,selection.focus))return false
  if(selection.kind&&p.kind!==selection.kind)return false
  if(selection.filter==='spool')return !!matchesLabSpool(p,t.spool)
  if(selection.filter==='setup')return p.device.id===ctx.device.id&&p.device.hardware===ctx.device.hardware&&
   matchesLabMaterial(p,t)
  if(selection.filter==='todo')return !review?.selected
  return true
 })
}
const swatches=p=>chip(p.from.color,p.from.slot)+(p.to?ic('arrow-right',14)+chip(p.to.color,p.to.slot):'')
const stack=(a,b)=>'<span class="ml-stack"><b class="clip">'+h(a)+'</b><small class="clip">'+h(b)+'</small></span>'

function list(records,offset){
 return '<div class="ml-list">'+records.slice(offset,offset+12).map(r=>{
  const p=r.plan,chosen=p.rows.find(x=>x.n===r.review?.selected)
  const detail=chosen?labValue(p,p.base)+' → '+labValue(p,chosen.value):p.count+' Stufen'
  const material=[p.from.spoolName||shortMat(p.from.material),p.to&&(p.to.spoolName||shortMat(p.to.material))].filter(Boolean).join(' → ')
  return '<button type="button" class="ml-item"'+act('labRecord',r.uid)+'><span class="row gap6">'+swatches(p)+'</span>'+
   stack(labKinds[p.kind].title,detail)+stack(material,p.device.printer+' · '+labNumber(p.device.nozzle,'mm'))+
   '<span class="ml-stage">'+tag(labStatus(r),r.review?.selected?'good':'')+'<small>'+date(r.time,true)+'</small></span>'+ic('chevron-right',17)+'</button>'
 }).join('')+'</div>'
}
export function labPanel(ctx,slot,selection,all,focusSpool){
 const t=ctx.materials[slot-1].card
 const bound=!selection.focus||t.spool===selection.focus
 const records=filterLab(ctx,slot,selection,all)
 const offset=Math.min(Math.max(0,selection.offset),Math.max(0,Math.floor((records.length-1)/12)*12))
 const scope=[['','Alle Versuche'],['setup','Drucker & Filament'],...(t.spool?[['spool','Aktuelle Spule']]:[]),['todo','Ohne Auswahl']]
 const filter=selection.focus?'':labSelect('scope',scope,selection.filter,'data-f="labFilterBy" aria-label="Versuche filtern"')
 const groups=[['','Alle Reihen'],...Object.entries(labKinds).map(([id,c])=>[id,c.title])]
 const paging=records.length>12?'<div class="row row-end mt">'+ib('labOffset','chevron-left','Vorherige Versuche',offset-12,'tiny',offset===0)+
  '<small>'+(offset+1)+'–'+Math.min(records.length,offset+12)+' von '+records.length+'</small>'+ib('labOffset','chevron-right','Weitere Versuche',offset+12,'tiny',offset+12>=records.length)+'</div>':''
 const context=selection.focus?'<div class="ml-scope">'+chip(focusSpool?.color||t.color)+
  '<span class="grow">'+h(focusSpool?.name||'Spule')+' · '+h(bound?'Versuche mit dieser Spule':'Diese Spule ist keinem Platz im Projekt zugeordnet.')+'</span>'+
  btn('materialLab','Alle Versuche','x','small')+'</div>':''
 const blank=all.length?'Keine Versuchsreihen für diese Auswahl.':bound?'Hier erscheinen deine lokal geprüften Reihen. Nach dem Druck kannst du jede Probe bewerten.':'Für diese Spule ist noch keine Reihe gespeichert.'
 return '<div class="ml-home">'+context+(bound?activeStrip(ctx,slot)+labCards(ctx):
  '<div class="page-card ml-orphan">'+hint('Für eine neue Reihe zuerst im Projekt einen Filamentplatz und das passende Profil für diese Spule wählen.','spool')+
  (focusSpool&&!focusSpool.archived?btn('supplyApply','Platz wählen','link-2','',JSON.stringify([focusSpool.id,slot])):'')+'</div>')+
  '<section class="page-card ml-archive"><div class="line"><h2>Versuche · '+records.length+'</h2><div class="row">'+filter+
  labSelect('kind',groups,selection.kind,'data-f="labFilterKind" aria-label="Reihe filtern"')+
  btn('labCSV','CSV','download','small','','Gefilterte Versuche exportieren',!records.length)+'</div></div>'+
  (records.length?list(records,offset)+paging:'<div class="ml-empty">'+ic('notebook-pen',21)+'<span>'+h(blank)+'</span></div>')+'</section></div>'
}

export function labDossier(d,c,t){
 const pair=(a,b,unit)=>labNumber(a)+' / '+labNumber(b,unit)
 return '<div class="ml-dossier"><div class="ml-name">'+labPlace(t)+'<span>'+h(t.color)+'</span></div>'+
  labFacts([['Materialtyp',t.type||'–'],['Vorlagenanbieter',t.vendor||'–'],['Filamentplatz','Platz '+t.slot+(t.variant?' · eigene Variante':'')],['Pressure Advance',t.pressure==null?'Keine eigene Vorgabe':labNumber(t.pressure,'',5)],
   ['Spule',t.spoolName||'Nicht verknüpft'],['Marke',t.brand||'–'],['Spulencode',t.code||'–'],['Charge',t.lot||'–'],
   ['Durchmesser',labNumber(t.diameter,'mm')],['Dichte',labNumber(t.density,'g/cm³')],['Materialfluss',labNumber(t.flow,'×',5)],['Max. Volumenstrom',labNumber(t.volumetric,'mm³/s')]])+
  '<h3>Profil und Druckbedingungen</h3>'+labFacts([['Drucker',d.printer],['Düse',labNumber(d.nozzle,'mm')],['Druckplatte',plateLabel[d.bed]||d.bed],['Prozess',shortProcess(d.process)],
   ['Düse · Start / Druck',pair(t.firstTemp,t.temp,'°C')],['Bett · Start / Druck',pair(t.firstPlate,t.plate,'°C')],
   ['Lüfter · min. / max.',pair(t.fanMin,t.fanMax,'%')],['Temperaturbereich',pair(t.low,t.high,'°C')],
   ['Schicht · Start / Druck',pair(c.initial_layer_print_height,c.layer_height,'mm')],['Prozessfluss',labNumber(c.print_flow_ratio,'×',5)],
   ['Deckflächenfluss',labNumber(c.top_solid_infill_flow_ratio,'×',5)],['Brückenfluss',labNumber(c.bridge_flow,'×',5)]])+'</div>'
}
export function labSheetBody(ctx,slot,records,logs){
 const {card:t,issue,spoolIssue}=ctx.materials[slot-1]
 const recent=records.slice(0,5).map(r=>'<button type="button"'+act('labRecord',r.uid)+'>'+
  stack(labKinds[r.plan.kind].title+' · '+date(r.time),labStatus(r))+ic('chevron-right',16)+'</button>').join('')
 const older=logs.slice(0,5).map(l=>'<button type="button"'+act('viewTrial',l.uid)+'>'+
  stack(l.result||'Messung',date(l.time)+' · '+shortProcess(l.process))+ic('chevron-right',16)+'</button>').join('')
 return labDossier(ctx.device,ctx.current,t)+
  (issue||spoolIssue?hint(issue||spoolIssue,'triangle-alert','warn'):'')+
  '<h3>Letzte Versuche mit diesem Drucker und Filament</h3>'+
  (recent?'<div class="ml-related">'+recent+'</div>':'<p class="muted">Noch kein passender Versuch gespeichert.</p>')+
  (older?'<h3>Passende Messbucheinträge</h3><div class="ml-related">'+older+'</div><small>Aus dem Messbuch nach Vorlage, Düse und Filament zugeordnet. Hardwareänderungen sind dort nicht vollständig erfasst.</small>':'')
}
