import {lx,labels,isEnglish} from './language.mjs'
import {S,api,$,$$,uid,h,ic,ib,btn,act,opt,field,hint,tag,numberInput,toggle,modal,confirmFoot,menu,menuItem,textPrompt,ask,clone,clamp,fmt,grams,time,money,date,chip,readable,shortMat,run,use,emit,on,call,toast,saveSoon,color,err,empty} from './base.mjs'
import {bed,edit,select} from './document.mjs'
import {storageCareCount} from './material-book.mjs'
import {paletteHTML} from './profiles.mjs'
import {realSlots,channelLabel} from './devices.mjs'
import {fileOf} from './io.mjs'
import {massFromLength,lengthFromMass} from '../core/cost.mjs'
import {spoolTable,spoolCSV} from '../core/table.mjs'
import {addSpools,spoolSeries,lockedSpools} from '../core/stocktake.mjs'
import {stocktake} from './stocktake.mjs'
import {drawSupply,registerSupply} from './supply.mjs'
import {stockSelection,stockPage,stockSorts,pageSize} from '../core/stock-index.mjs'
import {stockViews,stockRange,stockHeading,stockRow} from './stock-list.mjs'
import {materialDensities,normalize,putSpool,binding,channel,signature,assign,assignedTo,unbind,spoolBy,adjust,reverse,usageFor,isActive,normalizeSpool} from '../core/ledger.mjs'
import qrcode from '../lib/qrcode.mjs'

const by=id=>spoolBy(S.inventory,id)
const live=id=>S.devices.find(x=>x.id===id)
const st={query:'',material:'',show:'open',sort:'new',tab:'rolls',page:0}
const stockLayout=()=>S.config.stockView==='list'?'list':'cards'
const clearFilters=()=>Object.assign(st,{query:'',material:'',show:'open',page:0})
const methods=labels({initial:'Erfasst',auto:'Live erfasst',plan:'Geschätzt aus Druckdatei',manual:'Druck zugeordnet',use:'Manueller Verbrauch',weight:'Gewogen',correction:'Bestand korrigiert',reversal:'Storno'})
const base=(extra={})=>({name:'',brand:'',type:'PLA',color:'#69CFA2',total:1000,remaining:1000,tare:0,threshold:100,price:S.config.rates?.price??22,diameter:1.75,density:materialDensities[extra.type]||1.24,...extra})
const focusMore=()=>{call('materialsSection');call('refreshDevice');if(S.view==='filaments')filaments();if(S.view==='history')call('history')}
function commit(){saveSoon();focusMore()}
function linked(s){
 const obj=assignedTo(S.inventory,s.id)
 if(!obj)return null
 const d=live(obj.device)
 if(!d)return null
 const a=realSlots(d).find(t=>t.key===obj.key)
 const match=!!(a&&signature(a)===obj.signature&&a.loaded)
 const active=!!(match&&a.selected&&d.status?.active&&d.status?.online)
 return {device:d,slot:a,label:a?channelLabel(a):obj.slot?(lx('Platz')+' ')+obj.slot:lx('Direkt'),match,active,auto:obj.auto}
}
const percent=s=>clamp(s.remaining/Math.max(1,s.total)*100,0,100)
function swatchIcon(hex,w=129,ratio=100){
 const col=color(hex),u='sp'+uid().slice(0,8),depth=25+Math.sqrt(clamp(ratio,0,100)/100)*20
 const body=(top,bottom)=>'M44 '+top+'l56 -5q24 2 24 '+depth+'t-24 '+depth+'l-56 5Z'
 const dark='<linearGradient id="'+u+'b" x1="0" x2="0.7" y1="0" y2="1"><stop stop-color="#909ba7"/><stop offset=".18" stop-color="#48525e"/><stop offset=".62" stop-color="#333a45"/><stop offset="1" stop-color="#111720"/></linearGradient>'
 const gloss='<linearGradient id="'+u+'g" x1="0" x2=".12" y1="0" y2="1"><stop stop-color="#000" stop-opacity=".29"/><stop offset=".2" stop-color="#fff" stop-opacity=".23"/><stop offset=".36" stop-color="#fff" stop-opacity=".07"/><stop offset=".66" stop-color="#000" stop-opacity=".13"/><stop offset="1" stop-color="#000" stop-opacity=".63"/></linearGradient>'
 const winding=Array.from({length:28},(_,i)=>'<path d="M'+(44+2*i)+' '+(63-depth-.17857*i)+'c27 2 31 '+(depth*2-2)+' 0 '+(depth*2)+'" fill="none" stroke="'+(i%2===0?'#000':'#fff')+'" stroke-opacity=".14" stroke-width=".92"/>').join('')
 const spokes=Array.from({length:7},(_,i)=>'<path d="M-5 -23L-10 -38Q0 -41 10 -38L5 -23Q0 -25 -5 -23Z" fill="'+col+'" fill-opacity=".72" stroke="#131923" stroke-width="2.4" stroke-linejoin="round" transform="rotate('+(i*360/7)+')"/>').join('')
 return '<svg class="roll-svg" viewBox="0 0 157 133" width="'+w+'" role="img" aria-label="Spule '+col+'"><defs>'+dark+gloss+'</defs>'+
 '<ellipse cx="76" cy="118" rx="60" ry="7" fill="#05090e" opacity=".22"/><g transform="rotate(12 75 68)">'+
 '<ellipse cx="104" cy="58" rx="34" ry="52" fill="#171c24" stroke="#454e59" stroke-width="3"/><ellipse cx="101" cy="58" rx="34" ry="51" fill="url(#'+u+'b)"/>'+
 '<path d="'+body(63-depth)+'" fill="'+col+'"/>'+winding+'<path d="'+body(63-depth)+'" fill="url(#'+u+'g)"/>'+
 '<ellipse cx="47" cy="63" rx="35" ry="52" fill="#101620" stroke="#414c56" stroke-width="3.6"/>'+
 '<g transform="translate(43,63) scale(.67,1)"><circle r="52" fill="url(#'+u+'b)" stroke="#6b7480" stroke-width="1.5"/><circle r="44" stroke="#232a35" stroke-width="3" fill="#222934"/>'+spokes+
 '<circle r="21" fill="url(#'+u+'b)"/><circle r="13" fill="#090d13" stroke="#596776" stroke-width="2"/><path d="M-7 -9Q8 0 -7 9Q-14 3 -7 -9" fill="#303744"/></g></g></svg>'
}
function stockSummary(){
 const all=S.inventory.spools.filter(x=>!x.archived)
 const total=all.reduce((a,s)=>a+s.remaining,0)
 const kg=total/1000
 const value=all.reduce((a,s)=>a+s.price*s.remaining/1000,0)
 const low=all.filter(x=>x.remaining<=x.threshold).length
 const pairs=[[lx('Spulen'),String(all.length),'spool','open'],[lx('Restbestand'),kg>=1?fmt(kg,2)+' kg':grams(total),'scale','open'],[lx('Materialwert'),money(value),'coins','open'],[lx('Knapp oder leer'),String(low),'battery-low','low']]
 return '<div class="page-card roll-stats">'+pairs.map(([label,n,icon,mode])=>'<button type="button" class="stock-stat '+(mode==='low'&&low?'low':'')+'"'+act('spoolFilter',mode)+'><span class="icon-tile">'+ic(icon,20)+'</span><span><small>'+label+'</small><b>'+n+'</b></span></button>').join('')+'</div>'
}
function slotStrip(){
 const d=S.currentDevice
 if(!d)return ''
 const slots=realSlots(d),active=d.status?.online
 if(d.type!=='storage'&&(!active||slots.length===1&&slots[0].direct)&&!slots.some(a=>binding(S.inventory,d.id,a.key)))return ''
 return '<div class="slot-strip page-card"><div class="detected-head"><small class="row gap6"><i class="led '+(active?'on':'')+'"></i>'+h(d.type==='storage'?lx('Datenträger'):active?lx('Verbunden'):lx('Offline'))+'</small><b class="clip">'+h(d.status?.canvas?'CANVAS · '+d.name:d.status?.cfs?'CFS · '+(d.status?.model||lx('Drucker')):d.name)+'</b></div><div class="slot-chips">'+slots.map(x=>{
  const assigned=binding(S.inventory,d.id,x.key)
  const online=d.status?.online
  const live=online&&x.selected&&d.status?.active
  const ok=assigned&&assigned.signature===signature(x)&&x.loaded
  return '<button type="button"'+act('linkSlot',d.id+'|'+x.key)+' class="'+(live?'live':'')+'">'+chip(x.color||assigned?.spool?.color,x.slot||'–')+
   '<span class="grow"><b class="clip">'+h(ok?assigned.spool.name:x.type||channelLabel(x))+'</b><small class="clip">'+h((live?(lx('Aktiv ·')+' '):'')+(ok?grams(assigned.spool.remaining):assigned?lx('Prüfen'):x.loaded?lx('Verknüpfen'):lx('Leer')))+'</small></span>'+ic(ok?'link-2':'plus',15)+'</button>'
 }).join('')+'</div>'+((d.status?.cfs||d.status?.canvas)&&slots.some(x=>x.loaded&&x.type&&x.color&&!binding(S.inventory,d.id,x.key))?btn('registerBox',lx('Erfassen'),'list-plus','small',d.id):ib('navigate','printer',lx('Drucker öffnen'),'devices'))+'</div>'
}
function optionBar(){
 const types=[...new Set(S.inventory.spools.map(s=>s.type))].sort()
 if(!types.includes(st.material))st.material=''
 const filters=[['open',lx('Alle')],['linked',lx('Verknüpft')],['partial',lx('Angebrochen')],['low',lx('Knapp')],['archived',lx('Archiv')]]
 return '<div class="stock-toolbar"><div class="segment">'+filters.map(([id,l])=>'<button type="button" '+act('spoolFilter',id)+' class="'+(st.show===id?'active':'')+'">'+l+'</button>').join('')+'</div><div class="grow"></div>'+
  '<div class="search-entry">'+ic('search',16)+('<input type="search" placeholder="'+lx('Spule, Ort, Charge …')+'" aria-label="'+lx('Spulen durchsuchen')+'" data-f="spoolQuery" value="')+h(st.query)+'"></div>'+
  '<select data-f="spoolType" aria-label="Material">'+opt('',lx('Alle Materialien'),st.material)+types.map(t=>opt(t,t,st.material)).join('')+'</select>'+
  ('<select data-f="spoolSort" aria-label="'+lx('Sortierung')+'">')+stockSorts.map(([id,l])=>opt(id,lx(l),st.sort)).join('')+'</select>'+stockViews(stockLayout())+'</div>'
}
function card(s){
 const link=linked(s),low=s.remaining<=s.threshold
 const status=s.archived?tag(lx('Archiviert')):link?.active?tag(lx('Im Einsatz'),'good'):low?tag(s.remaining>0?lx('Knapp'):lx('Leer'),'warn'):link?.device?.status?.online&&!link.match?tag(lx('Prüfen'),'warn'):''
 const rate=percent(s)
 const text=link?link.label+(link.auto?(' '+lx('· Automatisch')):(' '+lx('· Manuell'))):s.location||fmt(s.diameter,2)+' mm'
 const label=s.brand?s.brand+' · '+s.type:s.type
 return '<article class="roll-card page-card" data-roll="'+h(s.id)+'"><div class="line"><div class="row gap6">'+chip(s.color,'','tiny')+'<span class="clip stock-name">'+h(label)+'</span>'+status+'</div>'+ib('spoolMenu','ellipsis',lx('Spulenmenü'),s.id,'tiny')+'</div>'+
 '<button type="button" class="roll-center"'+act('spoolDetail',s.id)+'>'+swatchIcon(s.color,128,rate)+'<div class="grow"><h3>'+h(s.name)+'</h3><span class="clip">'+h(text)+'</span><div class="sp-price">'+fmt(lengthFromMass(s.remaining,s.diameter,s.density),1)+(' '+lx('m übrig')+'</div></div></button>')+
 '<div class="roll-remaining"><div class="line"><span><strong>'+grams(s.remaining)+'</strong><small> / '+grams(s.total)+'</small></span><b>'+fmt(rate,0)+' %</b></div><div class="meter"><i style="width:'+rate+'%;background:'+color(s.color)+'"></i></div></div>'+
 '<div class="line roll-bottom">'+(s.archived?btn('archiveSpool',lx('Wieder aktivieren'),'archive-restore','small',s.id):
 btn('useSpool',lx('Verwenden'),'box','ghost small',s.id))+'<span class="row gap4">'+(!s.archived?ib('spoolLink','link-2',lx('Mit einem Platz verbinden'),s.id,'tiny')+ib('weigh','scale',lx('Spule wiegen'),s.id,'tiny'):'')+ib('spoolDetail','arrow-up-right',lx('Details'),s.id,'tiny')+'</span></div></article>'
}
function pool(){
 return stockSelection(S.inventory.spools,st,linked)
}
function grid(changed=''){
 const board=$('#roll-grid')
 if(!board)return
 const items=pool()
 const layout=stockLayout(),list=layout==='list'&&!!items.length
 const page=stockPage(items,layout,st.page),filtered=!!(st.query||st.material||st.show!=='open')
 st.page=page.index
 const take=$('.stock-title [data-a=stocktake]')
 if(take)take.disabled=!items.length||st.show==='archived'
 $('#stock-range').innerHTML=stockRange(page,filtered)
 $('#stock-footer').innerHTML=stockRange(page,filtered,true)
 const draw=s=>list?stockRow(s,linked(s)):card(s)
 if(changed&&items.length&&board.classList.contains('stock-table')===list){
  const rows=$$('[data-roll]',board)
  if(rows.length===page.items.length&&rows.every((el,i)=>page.items[i].id===el.dataset.roll)){
   const i=page.items.findIndex(s=>s.id===changed)
   if(i>=0)rows[i].outerHTML=draw(page.items[i])
   return
  }
 }
 board.classList.toggle('stock-table',list)
 board.innerHTML=(list?stockHeading(st.sort):'')+page.items.map(draw).join('')
 if(!items.length){
  const first=!S.inventory.spools.length
  board.innerHTML='<div class="empty-roll page-card">'+(first?swatchIcon('#4dddbe',154,82):ic('search-x',37))+'<h2>'+(first?lx('Was liegt auf deinen Spulen?'):lx('Keine passenden Spulen'))+'</h2><p>'+(first?lx('Gib die Restmenge ein oder wiege die Spule. Verbinde sie anschließend mit dem Drucker für die automatische Verbrauchserfassung.'):lx('Passe deine Suche an oder entferne die aktiven Filter.'))+'</p>'+
   '<div class="row">'+(first?btn('spoolImport',lx('CSV einlesen'),'upload')+btn('addSpool',lx('Erste Spule erfassen'),'plus','primary'):btn('clearSpoolFilters',lx('Filter zurücksetzen'),'rotate-ccw'))+'</div></div>'
 }
}
function filaments(){
 if(S.view!=='filaments')return
 normalize(S.inventory)
 const n=S.inventory.spools.filter(s=>linked(s)?.active).length
 const plan=st.tab==='supply'
 const tabs=[['rolls',lx('Bestand'),'spool'],['supply',lx('Materialplan'),'chart-no-axes-combined']].map(([key,title,icon])=>
  '<button type="button" class="'+(st.tab===key?'active':'')+'" aria-pressed="'+(st.tab===key)+'"'+act('stockTab',key)+'>'+ic(icon,16)+title+'</button>').join('')
 const due=plan?0:storageCareCount()
 const tools=plan?
  ib('supplyHelp','circle-help',lx('Materialplanung erklärt'),'','outline')+btn('supplySettings',lx('Planung'),'sliders-horizontal')+btn('supplyGoal',lx('Ziel hinzufügen'),'plus','primary'):
  ib('stockMenu','ellipsis',lx('Bestand verwalten'),'','outline')+btn('materialBook',lx('Materialbuch'),'book-open')+(due?btn('storageCare',String(due),'droplets','stock-due','',lx('Fällige Lagerprüfungen')):'')+btn('stocktake',lx('Inventur'),'clipboard-check','','',lx('Sichtbare Spulen wiegen'))+btn('readLabel',lx('QR-Code lesen'),'scan-qr-code')+btn('addSpool',lx('Spule hinzufügen'),'plus','primary')
 const body=plan?'<div id="supply-root"></div>':
  '<div id="stock-numbers">'+stockSummary()+'</div><div id="linked-strip">'+slotStrip()+'</div><div id="stock-tools">'+optionBar()+'</div><div id="stock-range"></div><div id="roll-grid"></div><div id="stock-footer"></div>'
 $('#page').innerHTML=('<div class="page-wrap spool-page"><div class="page-title stock-title"><div class="row stock-headline"><div><h1>'+lx('Filament')+'</h1>')+
  (n?'<p>'+n+(' '+lx('Spule'))+(n===1?'':'n')+(' '+lx('in Gebrauch')+'</p>'):'')+'</div><div class="segment stock-tabs">'+tabs+'</div></div><div class="row">'+tools+'</div></div>'+body+'</div>'
 if(plan)drawSupply();else grid()
}
function spoolFilter(v){
 st.show=v;st.page=0
 if(S.view!=='filaments')return
 if(st.tab!=='rolls'){st.tab='rolls';filaments();return}
 $('#stock-tools').innerHTML=optionBar()
 grid()
}
function changePage(value){
 st.page=+value
 grid()
 $('#stock-tools')?.scrollIntoView({block:'start'})
}
function changeView(value){
 const first=st.page*pageSize(stockLayout())
 S.config.stockView=value==='list'?'list':'cards'
 st.page=Math.floor(first/pageSize(stockLayout()))
 saveSoon()
 if($('#stock-tools')){
  $('#stock-tools').innerHTML=optionBar()
  grid()
  $('.stock-views [aria-pressed=true]')?.focus({preventScroll:true})
 }
}
function changeSort(value){
 st.sort=value;st.page=0
 const select=$('[data-f=spoolSort]')
 if(select)select.value=value
 grid()
}
function menuStock(v,b){
 menu(b,menuItem('materialBook',lx('Materialbuch'),'book-open')+menuItem('storageCare',lx('Spulenpflege'),'warehouse')+menuItem('storageRound',lx('Messrunde'),'droplets')+'<hr>'+menuItem('spoolImport',lx('CSV importieren'),'upload')+menuItem('spoolExport',lx('Auswahl als CSV'),'download','','',!pool().length)+menuItem('spoolLabels',lx('Etiketten für Auswahl'),'qr-code','','',!pool().length)+menuItem('backup',lx('Sicherung erstellen'),'archive')+'<hr>'+menuItem('costDialog',lx('Kostenrechner'),'calculator','manual'))
}
function spoolMenu(id,b){
 const s=by(id)
 menu(b,(!s.archived?menuItem('spoolEdit',lx('Spule bearbeiten'),'pencil',id)+menuItem('consume',lx('Verbrauch eintragen'),'minus',id)+menuItem('weigh',lx('Spule wiegen'),'scale',id)+menuItem('spoolLink',lx('Platz zuordnen'),'link-2',id)+'<hr>':'')+menuItem('materialBook',lx('Materialbuch'),'book-open',id)+menuItem('storageCare',lx('Pflegeverlauf'),'droplets',id)+menuItem('copySpool',lx('Weitere gleiche Spule'),'copy-plus',id)+menuItem('spoolLabels',lx('Etikett erstellen'),'qr-code',id)+menuItem('spoolDetail',lx('Buchungen anzeigen'),'history',id)+'<hr>'+menuItem('archiveSpool',s.archived?lx('Wieder aktivieren'):lx('Archivieren'),s.archived?'archive-restore':'archive',id))
}

function editor(id=null,seed={},slot=null){
 const old=id?by(id):null
 const s=old?clone(old):base(seed)
 const text=(k,max=80,more='')=>'<input type="text" name="'+h(k)+'" maxlength="'+max+'" value="'+h(s[k])+'" '+more+'>'
 const num=(k,min,max,unit)=>numberInput(k,s[k],min,max,'any',unit,'required')
 const matList=[...new Set([...Object.keys(materialDensities),...S.meta.materials.map(m=>m.type)])].filter(Boolean).sort()
 const dateField=(label,k)=>field(label,'<input type="date" name="'+k+'" value="'+h(s[k])+'">')
 const body='<div class="roll-form"><div class="roll-pic" id="roll-pic">'+swatchIcon(s.color,128,percent(s))+'</div><div class="grow">'+
  '<div class="row">'+field(lx('Spulenname'),text('name',90,'required autofocus placeholder="z. B. Terrakotta matt"'))+field(lx('Farbe'),'<input type="color" name="color" value="'+color(s.color)+'">')+'</div>'+paletteHTML('color')+'</div></div>'+
  '<div class="grid2 mt '+(!old&&!slot?'series-grid':'')+'">'+field(lx('Hersteller'),text('brand',80,'placeholder="Optional"'))+
   field('Material','<input name="type" list="fil-types" required maxlength="32" value="'+h(s.type)+'"><datalist id="fil-types">'+matList.map(v=>opt(v,v)).join('')+'</datalist>')+
   (!old&&!slot?field(lx('Anzahl'),numberInput('copies',1,1,100,1,'','required')):'')+'</div>'+
  (!old&&!slot?'<div class="series-note mt" hidden>'+field(lx('Startnummer'),numberInput('first',1,1,999999,1,'','required'))+'<div class="grow"><p class="small" id="series-example"></p>'+toggle('seriesLabels',false,lx('Etiketten danach öffnen'))+'</div></div>':'')+
  '<div class="grid3 mt">'+field(lx('Nenngewicht'),num('total',1,200000,'g'))+field(lx('Rest ohne Spule'),num('remaining',0,200000,'g'))+field(lx('Leerspule'),num('tare',0,30000,'g'))+'</div>'+
  '<div class="grid3 mt">'+field(lx('Durchmesser'),num('diameter',.5,5,'mm'))+field(lx('Dichte'),num('density',.1,10,'g/cm³'))+field(lx('Preis je kg'),num('price',0,9999,'€'))+'</div>'+
  '<div id="roll-est" class="line mt muted small"></div><details class="more-fields mt20" '+(old?'open':'')+('><summary>'+lx('Aufbewahrung, Warnung und Notizen')+'</summary>')+
  '<div class="grid3 mt">'+field(lx('Lagerort'),text('location',90))+field(lx('Warnung bei'),num('threshold',0,200000,'g'))+field(lx('Charge'),text('lot'))+'</div>'+
  '<div class="grid3 mt">'+dateField(lx('Gekauft'),'bought')+dateField(lx('Geöffnet'),'opened')+dateField(lx('Getrocknet'),'dried')+'</div>'+
  '<div class="grid2 mt">'+field(lx('Eigener Code'),text('code',100,'placeholder="Optional, eindeutig"'))+field(lx('Materialprofil'),'<select name="profile"></select>')+'</div>'+
  '<div class="mt">'+field(lx('Notizen'),'<textarea rows="2" maxlength="1200" name="notes">'+h(s.notes)+'</textarea>')+'</div></details>'+
  (slot?'<div class="mt20">'+toggle('auto',true,(isEnglish()?'Link to '+channelLabel(slot.x):'Mit '+channelLabel(slot.x)+' verknüpfen')+(['creality','moonraker'].includes(slot.d.type)?(' '+lx('und live abbuchen')):''))+'<div class="mt">'+hint(!['creality','moonraker'].includes(slot.d.type)?lx('Den Verbrauch erfasst du selbst nach dem Druck.'):lx('Beim ersten Messen wird ein Startwert gesetzt. Bisheriger Verbrauch wird nicht nachträglich abgezogen.'))+'</div></div>':'')
 const d=modal({title:old?lx('Spule bearbeiten'):lx('Spule erfassen'),icon:'spool',width:650,body,foot:confirmFoot(lx('Speichern')),submit:f=>{
  const data=Object.fromEntries(f)
  if(data.code)data.code=data.code.trim()
  if(old&&old.remaining!==s.remaining){
   if(+data.remaining===s.remaining)data.remaining=old.remaining
   else throw Error(lx('Die Restmenge wurde während der Eingabe aktualisiert. Dialog erneut öffnen.'))
  }
  if(slot&&f.has('auto')){
   const fresh=realSlots(slot.d).find(t=>t.key===slot.x.key)
   if(!fresh?.loaded||signature(fresh)!==signature(slot.x)||fresh.type&&fresh.type.toUpperCase()!==data.type.toUpperCase())throw Error(lx('Belegung oder Material hat sich geändert. Zuordnung prüfen.'))
  }
  let created
  if(!old&&!slot)created=addSpools(S.inventory,spoolSeries(data,data.copies,data.first))
  const saved=created?.[0]||putSpool(S.inventory,data,id)
  if(slot&&f.has('auto'))assign(S.inventory,slot.d.id,slot.x,saved.id,['creality','moonraker'].includes(slot.d.type))
  if(!old)clearFilters()
  commit();toast(old?lx('Spule aktualisiert.'):created?.length>1?created.length+(' '+lx('Spulen erfasst.')):lx('Spule erfasst.'))
  if(created?.length>1&&f.has('seriesLabels'))spoolLabels(created)
 }})
 const get=k=>$('[name='+k+']',d)
 function drawProfile(){
  const v=get('type').value.toUpperCase()
  const choices=S.meta.materials.filter(x=>x.type.toUpperCase()===v)
  get('profile').innerHTML=opt('',lx('Beim Verwenden wählen'))+choices.map(x=>opt(x.name,shortMat(x.name),s.profile)).join('')+(s.profile&&!choices.some(x=>x.name===s.profile)?opt(s.profile,shortMat(s.profile),s.profile):'')
 }
 let cached
 function update(){
  const weight=+get('remaining').value,frac=weight/(+get('total').value||1)
  const key=get('color').value+'-'+Math.round(frac*100)
  if(cached!==key)$('#roll-pic',d).innerHTML=swatchIcon(get('color').value,128,100*frac)
  cached=key
  const rest=lengthFromMass(weight,+get('diameter').value,+get('density').value)
  $('#roll-est',d).innerHTML='<span>'+fmt(rest,1)+(' '+lx('m verbleibend')+'</span><span>'+lx('Brutto')+' ')+grams(weight+ +get('tare').value)+'</span><span>'+money(weight* +get('price').value/1000)+'</span>'
  if(get('copies')){
   const several=+get('copies').value>1
   $('.series-note',d).hidden=!several
   get('first').disabled=!several
   if(several){
    const example=$('#series-example',d)
    try{
     const set=spoolSeries({name:get('name').value||lx('Spule'),code:get('code').value},get('copies').value,get('first').value)
     example.textContent=set[0].name+' bis '+set.at(-1).name+' · '+(set[0].code?set[0].code+' bis '+set.at(-1).code:lx('Gewichte gelten je Spule.'))
    }catch(e){example.textContent=err(e)}
   }
  }
 }
 let auto=!old
 get('density').oninput=()=>auto=false
 get('type').oninput=()=>{
  const v=get('type').value.toUpperCase()
  if(auto&&materialDensities[v])get('density').value=materialDensities[v]
  drawProfile();update()
 }
 get('total').onchange=()=>{if(!old&&get('remaining').value===String(s.remaining)){get('remaining').value=get('total').value;update()}}
 d.addEventListener('input',update);drawProfile();update()
}
function spoolDetail(id){
 const s=by(id)
 if(!s)return
 const link=linked(s),entries=S.inventory.entries.filter(x=>x.spool===id).sort((a,b)=>b.at-a.at)
 const jobs=new Map(S.inventory.jobs.filter(j=>j?.id).map(j=>[j.id,j]))
 const properties=[[lx('Rest'),grams(s.remaining)],[lx('Länge'),fmt(lengthFromMass(s.remaining,s.diameter,s.density),1)+' m'],[lx('Materialwert'),money(s.remaining*s.price/1000)],['Ø',fmt(s.diameter,2)+' mm'],[lx('Dichte'),fmt(s.density,3)+' g/cm³'],[lx('Leerspule'),grams(s.tare)]]
 const extras=[s.location,s.lot?(lx('Charge')+' ')+s.lot:'',s.bought?(lx('Gekauft')+' ')+s.bought:'',s.opened?(lx('Geöffnet')+' ')+s.opened:'',s.dried?(lx('Getrocknet')+' ')+s.dried:'',s.code].filter(Boolean)
 const body='<div class="row gap20">'+swatchIcon(s.color,155,percent(s))+'<div class="grid3 grow roll-facts">'+properties.map(([k,v])=>'<div><small>'+h(k)+'</small><b>'+h(v)+'</b></div>').join('')+'</div></div>'+
  (link?'<div class="mt">'+hint(link.device.name+' · '+link.label+' · '+(link.auto?lx('Automatisch erfassen'):lx('Manuell')),'link-2','good')+'</div>':'')+
  (extras.length?'<div class="row wrap gap6 mt">'+extras.map(x=>tag(x)).join('')+'</div>':'')+
  (s.notes?'<p class="copy mt">'+h(s.notes)+'</p>':'')+
  '<div class="row wrap mt20">'+btn('spoolLabels',lx('Etikett'),'qr-code','small',id)+(!s.archived?btn('consume',lx('Verbrauch'),'minus','small',id)+btn('weigh',lx('Wiegen'),'scale','small',id)+btn('spoolEdit',lx('Bearbeiten'),'pencil','small',id)+btn('spoolLink',lx('Verknüpfen'),'link-2','small',id)+btn('materialLab',lx('Materiallabor'),'flask-conical','small',id):'')+btn('materialBook',lx('Materialbuch'),'book-open','small',id)+btn('storageCare',lx('Pflegeverlauf'),'droplets','small',id)+('</div><hr><h3>'+lx('Buchungen')+'</h3>')+
 '<div class="stock-entries">'+entries.slice(0,350).map(v=>{
  const j=v.job&&jobs.get(v.job)
  const measurement=v.method==='weight'&&v.observed!=null?(v.mode==='gross'?(lx('Brutto')+' ')+fmt(v.observed,3)+' g − '+fmt(v.tare,3)+(' '+lx('g Tara')):(lx('Netto')+' ')+fmt(v.observed,3)+' g'):''
  const title=[j?.alias||j?.file||v.note,measurement].filter(Boolean).join(' · ')
  const row=methods[v.method]||v.method
  const detail=j?ib('jobDetail','notebook-pen',lx('Druck und Tagebuch anzeigen'),j.id,'tiny'):''
  const undo=!s.archived&&!v.void&&['auto','plan','manual','use','weight','correction'].includes(v.method)&&!isActive(j)&&(v.method!=='weight'||v.delta!==0)
  return '<div class="ledger-row '+(v.void?'void':'')+'"><div class="grow"><b class="clip">'+h(row)+'</b><small class="clip" data-tip="'+h(title)+'">'+date(v.at,true)+(title?' · '+h(title):'')+'</small>'+(v.uncovered>.001?('<small class="warn">'+lx('Mehrverbrauch ·')+' ')+grams(v.uncovered)+'</small>':'')+'</div><div class="column">'+(v.delta>0?'+':'')+grams(v.delta)+'<small>'+grams(v.balance)+(' '+lx('übrig')+'</small></div>')+detail+(undo?ib('undoEntry','undo-2',lx('Buchung stornieren'),v.id,'tiny'):'<span style="width:24px"></span>')+'</div>'
 }).join('')+'</div>'
 const d=modal({title:s.name,subtitle:[s.type,s.brand,s.color].filter(Boolean).join(' · '),icon:'spool',width:649,body,cls:'spool-view',foot:btn('dismiss',lx('Fertig'))+(!s.archived?btn('useSpool',lx('Verwenden'),'box','primary',s.id):'')})
 d.addEventListener('click',e=>{if(e.target.closest('[data-a]')&&!['dismiss','spoolLabels'].includes(e.target.closest('[data-a]').dataset.a))d.close()})
}
function measureSpool(id,weight=false){
 const s=by(id)
 if(!s||s.archived)throw Error(lx('Spule nicht verfügbar.'))
 const initial=s.remaining
 const busy=()=>weight&&lockedSpools(S.inventory,S.devices).has(id)
 if(busy())throw Error(lx('Die Spule gehört zu einem laufenden Druck. Bitte nach dem Druck wiegen.'))
 const body=weight?'<div class="grid2">'+field(lx('Auf der Waage'),numberInput('gross','',0,300000,'any','g','required autofocus'))+field(lx('Gewicht der leeren Spule'),numberInput('tare',s.tare,0,30000,'any','g','required'))+'</div>':'<div class="grid2">'+field(lx('Verbrauch'),numberInput('qty','',.001,200000,'any','','required autofocus'))+field(lx('Einheit'),'<select name="unit">'+opt('g',lx('Gramm'))+opt('m',lx('Meter'))+'</select>')+'</div>'
 const dialog=modal({title:weight?lx('Spule wiegen'):lx('Verbrauch eintragen'),subtitle:s.name+' · '+grams(s.remaining)+(' '+lx('verfügbar')),icon:weight?'scale':'minus',width:462,
 body:body+'<div class="mt">'+field(lx('Notiz'),('<input name="note" maxlength="140" placeholder="'+lx('Optional')+'">'))+'</div><div id="net-weight" class="mt20"></div>',foot:confirmFoot(lx('Buchen')),submit:f=>{
  const delta=calc(f)
  if(busy()||s.remaining!==initial)throw Error(lx('Der Bestand hat sich geändert. Bitte erneut prüfen.'))
  if(!Number.isFinite(delta)||s.remaining+delta<0||s.remaining+delta>200000)throw Error(lx('Menge und Leergewicht prüfen.'))
  if(Math.abs(delta)<.00001&&!weight)throw Error(lx('Menge eingeben.'))
  const details=weight?{observed:+f.get('gross'),mode:'gross',tare:+f.get('tare')}:
   {grams:-delta,price:s.price,cost:-delta*s.price/1000}
  const record=adjust(S.inventory,id,delta,weight?'weight':'use',{note:f.get('note'),...details})
  if(weight)s.tare=+f.get('tare')
  commit();toast((lx('Neuer Bestand ·')+' ')+grams(record.balance))
 }})
 function calc(f){
  return weight?+f.get('gross')- +f.get('tare')-s.remaining:f.get('unit')==='m'?-massFromLength(1000* +f.get('qty'),s.diameter,s.density):-f.get('qty')
 }
 dialog.oninput=()=>{
  const next=s.remaining+calc(new FormData($('form',dialog)))
  $('#net-weight',dialog).innerHTML=hint(next>=0?(lx('Neuer Bestand ·')+' ')+grams(next):lx('Zu wenig Material oder Leerspule zu schwer.'),next>=0?'circle-check':'triangle-alert',next>=0?'good':'warn')
 }
}
import {growChannels} from './channels.mjs'
function useSpool(id,{planned=false,slot:preferred=0}={}){
 const s=by(id)
 if(!s||s.archived)throw Error(lx('Spule nicht verfügbar.'))
 const target=assignedTo(S.inventory,s.id)
 const choices=S.meta.materials.filter(p=>p.type.toUpperCase()===s.type.toUpperCase()&&Math.abs((S.setup.machine?.feed||p.diameter)-s.diameter)<.05)
 if(!choices.length)throw Error((lx('Für')+' ')+s.type+' mit '+fmt(s.diameter,2)+(' '+lx('mm gibt es im aktiven Druckerprofil kein passendes Materialprofil.')))
 const n=preferred&&S.tools[preferred-1]?preferred:target?.slot&&S.tools[target.slot-1]?target.slot:S.slot
 const body='<div class="row gap16">'+swatchIcon(s.color,105,percent(s))+'<div class="grow"><h3>'+h(s.name)+'</h3><p>'+h(s.type)+' · '+grams(s.remaining)+(' '+lx('verfügbar')+'</p></div></div>')+
 field(lx('Filamentplatz'),'<select name="slot">'+S.tools.map((t,i)=>opt(i+1,(i+1)+' · '+shortMat(t.material),n)).join('')+(S.tools.length<S.meta.cap?opt(S.tools.length+1,lx('Neuen Platz hinzufügen')):'')+'</select>')+
 '<div class="mt">'+field(lx('Druckprofil'),'<select name="material">'+choices.map(t=>opt(t.name,shortMat(t.name),s.profile||S.tools[n-1]?.material)).join('')+'</select>')+'</div>'+
 '<div class="mt20">'+hint(planned?lx('Der Filamentplatz im aktuellen Projekt wird geändert. Bitte danach neu slicen. Vormerkungen, Objektzuordnungen und der Drucker bleiben unverändert.'):lx('Farbe, Dichte und Preis gelten für die Planung. Die physische Zuordnung am Drucker bleibt unverändert.'))+'</div>'
 modal({title:lx('Auf Druckplatte verwenden'),icon:'box',width:480,body,foot:confirmFoot(lx('Verwenden')),submit:async f=>{
  const slot=+f.get('slot')
   for(const dialog of $$('dialog.supply-detail[open],dialog.supply-orders[open]'))dialog.close()
  await call('navigate','prepare')
  edit(lx('Spule übernehmen'),()=>{
   S.slot=slot
   let prior=S.tools[slot-1],material=f.get('material')
   let adjust=prior?.material===material?prior.overrides:{}
   const tool={material,color:s.color,overrides:{...adjust,price:s.price,density:s.density},spool:s.id}
   if(!prior)growChannels(slot-1,tool);else S.tools[slot-1]=tool
   if(!planned)for(let m of S.chosen)if(m.role==='part')m.slot=slot
  },'settings')
 }})
}

function linkSlot(value,initial){
 const [dev,k]=value.split('|'),d=live(dev)
 if(!d)return
 const x=realSlots(d).find(s=>s.key===k)
 if(!x)throw Error(lx('Platz wird nicht gemeldet.'))
 const before=binding(S.inventory,dev,k)
 const rows=S.inventory.spools.filter(s=>!s.archived&&(!x.type||x.type.toUpperCase()===s.type.toUpperCase()))
 const cmp=s=>+(s.color.toUpperCase()===x.color?.toUpperCase())
 rows.sort((a,b)=>cmp(b)-cmp(a))
 const match=typeof initial==='string'?initial:before?.spool?.id
 const single=x.direct
 const body='<div class="row gap12">'+chip(x.color,x.slot||'–','big')+'<div class="grow"><b>'+h(x.name||x.type||channelLabel(x))+'</b><p>'+h(x.direct?lx('Manuelle Zuordnung'):x.loaded?(x.vendor||'Material')+' · '+(x.color||''):lx('Kein Material gemeldet'))+'</p></div>'+(x.selected&&d.status?.active?tag(lx('Aktiv'),'good'):'')+'</div><div class="mt20">'+field(lx('Spule'),'<select name="spool">'+opt('',lx('Keine Zuordnung'))+rows.map(s=>opt(s.id,s.name+' · '+s.type+' · '+grams(s.remaining),match)).join('')+'</select>')+'</div>'+
 '<div class="row mt">'+toggle('auto',before?.auto!==false&&['creality','moonraker'].includes(d.type),lx('Automatisch abbuchen'))+'</div><div id="slot-message" class="mt"></div><div class="mt">'+hint(!['creality','moonraker'].includes(d.type)?lx('Ohne Längenmessung erfolgt die Buchung von Hand.'):single?lx('Nur für eine einzelne Zuführung aktivieren. Bei Spulenwechsel die Zuordnung anpassen.'):lx('Die App schätzt den Verbrauch zwischen aufeinanderfolgenden Meldungen desselben Platzes. Lücken, Wechsel und früherer Verbrauch bleiben im Verlauf zur Prüfung offen.'))+'</div>'
 const el=modal({title:isEnglish()?'Link '+channelLabel(x):channelLabel(x)+' verknüpfen',subtitle:d.name,icon:'link-2',width:500,body,foot:btn('newFromSlot',lx('Neue Spule'),'plus','ghost',value,'',!x.loaded)+'<span class="grow"></span>'+confirmFoot(),submit:async f=>{
  const selected=f.get('spool')
  const newSlot=realSlots(d).find(s=>s.key===x.key)
  if(selected&&(!newSlot?.loaded||signature(newSlot)!==signature(x)))throw Error(lx('Platzbelegung hat sich geändert. Erneut prüfen.'))
  if(selected){
   const prev=assignedTo(S.inventory,selected)
   if(prev&&(prev.device!==dev||prev.key!==k)&&!await ask(lx('Bestehende Zuordnung lösen?'),lx('Die Spule wird mit diesem Platz verknüpft und vom bisherigen Platz getrennt.'),lx('Neu verknüpfen')))return false
  }
  assign(S.inventory,dev,x,selected,['creality','moonraker'].includes(d.type)&&f.has('auto'))
  commit();toast(selected?lx('Zuordnung gespeichert.'):lx('Zuordnung gelöst.'))
 }})
 const pick=$('[name=spool]',el)
 function paint(){
  const s=by(pick.value)
  const mismatch=s&&x.color&&s.color.toUpperCase()!==x.color.toUpperCase()
  const msg=s?'<span class="row">'+chip(s.color)+'<span>'+h(s.name)+' · '+grams(s.remaining)+'</span></span>'+(mismatch?'<div class="mt">'+hint(lx('Gerät und Spule haben unterschiedliche Farbwerte. Vor dem Verknüpfen prüfen.'),'triangle-alert','warn')+'</div>':''):rows.length?'':hint(lx('Noch keine passende Spule vorhanden. Lege eine neue Spule an.'),'spool')
  $('#slot-message',el).innerHTML=msg
  $('[name=auto]',el).disabled=!s||!['creality','moonraker'].includes(d.type)
 }
 pick.onchange=paint;paint()
}
function spoolLink(id){
 const s=by(id),current=assignedTo(S.inventory,id)
 const rows=S.devices.flatMap(d=>realSlots(d).map(x=>({d,x}))).filter(({x})=>x.loaded)
 if(!rows.length&&!current)return modal({title:lx('Drucker verbinden'),icon:'wifi',body:('<p class="copy">'+lx('Verbinde zuerst einen Drucker oder warte, bis er seine Spulen gemeldet hat.')+'</p>'),foot:btn('dismiss',lx('Fertig'),'','primary')})
 const buttons=rows.map(({d,x})=>{
  const v=binding(S.inventory,d.id,x.key),off=x.type&&x.type.toUpperCase()!==s.type.toUpperCase()
  return '<button type="button" class="device-card '+(v?.spool?.id===id?'current':'')+'" data-to="'+h(d.id+'|'+x.key)+'" '+(off?' disabled':'')+'>'+chip(x.color,x.slot||'–')+'<span class="grow"><b>'+h(d.name)+' · '+h(channelLabel(x))+'</b><small>'+h([x.type||lx('Direkt'),v?.spool?.name||lx('Frei')].join(' · '))+'</small></span>'+ic('chevron-right',15)+'</button>'
 }).join('')
 const d=modal({title:lx('Platz zuordnen'),subtitle:s.name+' · '+s.type,icon:'link-2',width:498,body:'<div class="column">'+buttons+'</div>',foot:(current?('<button type="button" id="unlink-spool" class="btn red">'+lx('Zuordnung lösen')+'</button>'):'')+'<span class="grow"></span>'+btn('dismiss',lx('Fertig'))})
 for(let b of $$('[data-to]',d))b.onclick=()=>{d.close();linkSlot(b.dataset.to,id)}
 if(current)$('#unlink-spool',d).onclick=()=>{unbind(S.inventory,id);d.close();commit()}
}
function registerBox(id){
 const d=live(id)
 const slots=realSlots(d).filter(x=>x.loaded&&x.type&&x.color&&!binding(S.inventory,id,x.key)&&!x.direct)
 if(!slots.length)throw Error(lx('Alle gemeldeten Plätze sind bereits zugeordnet.'))
 const body=hint(lx('Gib pro Platz die tatsächliche Restmenge ohne Leerspule ein. Eine leere Eingabe überspringt den Platz. Geräteprozente werden nicht als Gewicht verwendet.'))+
  '<div class="register-set">'+slots.map((x,i)=>'<div class="row">'+chip(x.color,x.slot||'–','big')+'<div class="grow">'+field((lx('Name ·')+' ')+x.type,'<input maxlength="90" name="name'+i+'" value="'+h((x.type||lx('Filament'))+' · '+channelLabel(x))+'">')+'</div>'+field(lx('Nenngewicht'),numberInput('total'+i,1000,1,200000,'any','g'))+field(lx('Restmenge'),numberInput('qty'+i,'',0,200000,'any','g','placeholder="g"'))+'</div>').join('')+'</div>'+
  '<div class="grid3 mt20">'+field(lx('Durchmesser'),numberInput('diameter',1.75,.5,5,.01,'mm','required'))+field(lx('Preis je kg'),numberInput('price',S.config.rates?.price??22,0,9999,'any','€','required'))+field(lx('Warnung bei'),numberInput('threshold',100,0,2e5,'any','g','required'))+'</div>'+
  '<div class="mt20">'+(d.type==='creality'?toggle('auto',true,lx('Bei eindeutigen Live-Meldungen automatisch abbuchen')):hint(lx('Verbrauch für diese Plätze von Hand buchen.')))+('</div><p class="copy mt small">'+lx('Dichten sind Vorschläge nach Materialart. Du kannst sie zusammen mit Preis und Leerspule einzeln bearbeiten.')+'</p>')
 modal({title:lx('Spulen aus dem Drucker erfassen'),subtitle:d.name,icon:'spool',width:680,body,foot:confirmFoot(lx('Erfassen und verknüpfen')),submit:f=>{
  const pending=[]
  for(let [i,x] of slots.entries()){
   if(f.get('qty'+i)==='')continue
   const fresh=realSlots(d).find(t=>t.key===x.key)
   if(!fresh?.loaded||signature(fresh)!==signature(x))throw Error(lx('Der Drucker hat eine neue Belegung gemeldet.'))
   let data=base({name:f.get('name'+i),brand:x.vendor||'',type:x.type||'PLA',color:color(x.color),remaining:+f.get('qty'+i),total:+f.get('total'+i),diameter:+f.get('diameter'),price:+f.get('price'),threshold:+f.get('threshold')})
   pending.push({s:normalizeSpool(data),x})
  }
  if(!pending.length)throw Error(lx('Bitte eine Restmenge eintragen.'))
  for(let {s,x} of pending){
   const added=putSpool(S.inventory,s)
   assign(S.inventory,d.id,x,added.id,d.type==='creality'&&f.has('auto'))
  }
  clearFilters();commit();toast(pending.length+(' '+lx('Spulen erfasst und verknüpft.')))
 }})
}
function labelSVG(s){
 const qr=qrcode(0,'M')
 qr.addData('slicer-spool:'+s.id);qr.make()
 const n=qr.getModuleCount()
 const dots=[]
 for(let j=0;j<n;j++)for(let i=0;i<n;i++)if(qr.isDark(j,i))dots.push('M'+i+' '+j+'h1v1h-1z')
 const data=[s.type,fmt(s.diameter,2)+' mm'].join(' · ')
 const short=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s
 return ('<svg xmlns="http://www.w3.org/2000/svg" width="72mm" height="32mm" viewBox="0 0 720 320" role="img" aria-label="'+lx('Etikett')+'"><rect width="720" height="320" rx="14" fill="#ffffff"/><g transform="translate(40 40) scale(')+(240/n)+')"><path d="'+dots.join('')+'" fill="#000"/></g><g font-family="Inter, Arial, sans-serif" fill="#15222a"><rect x="323" y="46" width="54" height="19" rx="6" fill="'+color(s.color)+'" stroke="#828996" stroke-width="1"/><text x="390" y="64" font-size="24">'+h(s.color)+'</text><text x="321" y="119" font-size="34" font-weight="700">'+h(short(s.name,17))+'</text><text x="321" y="158" font-size="24">'+h(short(data,24))+'</text><text x="321" y="197" font-size="24">'+h(grams(s.total))+(' '+lx('· Tara')+' ')+h(grams(s.tare))+'</text><text x="321" y="236" font-size="22">'+h(short(s.brand||s.location||lx('Filament'),24))+'</text><text x="321" y="276" font-size="21" font-family="monospace">'+h(short(s.code||s.id.slice(0,8).toUpperCase(),25))+'</text></g></svg>'
}
function spoolLabels(id){
 const set=Array.isArray(id)?id:id?[by(id)]:pool()
 if(!set.length)return
 if(set.length>300)throw Error(lx('Höchstens 300 Etiketten gleichzeitig. Auswahl über die Suche eingrenzen.'))
 const tags=set.map(labelSVG)
 const body='<div class="spool-labels">'+tags.join('')+'</div><div class="mt">'+hint(lx('Etikettengröße 72 × 32 mm. Der QR-Code enthält nur die lokale Spulen-ID. Mit „QR-Code lesen“ kannst du ein Foto des Etiketts öffnen.'))+'</div>'
 const d=modal({title:lx('Spulenetiketten'),icon:'qr-code',width:740,body,foot:btn('dismiss',lx('Schließen'))+(set.length<=48?'<button class="btn" type="button" id="label-solid">'+ic('box',16)+(lx('3D-Anhänger')+'</button>'):'')+(set.length===1?('<button class="btn" type="button" id="label-svg">'+lx('SVG speichern')+'</button>'):'')+confirmFoot(lx('Druckbogen speichern'),'download'),submit:async()=>{
  const html=('<!doctype html><html lang="de"><meta charset="utf-8"><title>'+lx('Spulenetiketten')+'</title><style>@page{size:A4;margin:12mm}body{display:flex;flex-wrap:wrap;gap:4mm;align-items:flex-start}svg{width:72mm;height:32mm;break-inside:avoid;outline:1px dashed #bbb}</style>')+tags.join('')+'</html>'
  const r=await api.saveFile({name:lx('Spulenetiketten'),format:'html',data:html})
  if(r)toast(lx('Druckbogen gespeichert.'))
  return !!r
 }})
 if(set.length<=48)$('#label-solid',d).onclick=()=>{
  d.close()
  for(const item of $$('dialog.spool-view[open]'))item.close()
  run('makeSpoolPlaques',set)
 }
 if(set.length===1)$('#label-svg',d).onclick=async()=>{if(await api.saveFile({name:(lx('Etikett –')+' ')+set[0].name,format:'svg',data:tags[0]}))toast(lx('Etikett gespeichert.'))}
}
async function decodeLabel(){
 const result=await api.chooseFiles('image')
 if(!result?.files?.length)return
 const bmp=await createImageBitmap(new Blob([result.files[0].data]))
 const c=document.createElement('canvas'),s=Math.min(1,2200/Math.max(bmp.width,bmp.height))
 c.width=Math.floor(bmp.width*s);c.height=Math.floor(bmp.height*s)
 const ctx=c.getContext('2d')
 ctx.drawImage(bmp,0,0,c.width,c.height);bmp.close()
 const {readQR}=await import('./qr-read.mjs')
 const res=readQR(c,{capture:true})
 if(!res?.decoded)throw Error(lx('Kein QR-Code erkannt.'))
 const text=res.decoded.trim(),id=text.replace(/^slicer-spool:/,'')
 const sp=by(id)||S.inventory.spools.find(s=>s.code&&s.code===text)
 if(!sp)throw Error(lx('Zu diesem Code gibt es keine Spule im lokalen Bestand.'))
 return sp
}
async function scanLabel(){
 const sp=await decodeLabel()
 if(sp)spoolDetail(sp.id)
}

async function spoolImport(){
 const file=await fileOf()
 if(!file)return
 const values=spoolTable(file.text),list=[],seen=new Set(S.inventory.spools.filter(x=>x.code).map(x=>x.code))
 for(let i=0;i<values.length;i++){
  const item=values[i]
  try{
   if(!item.type||item.remaining==null)throw Error(lx('Material und Restmenge erforderlich.'))
   const s=normalizeSpool(base(item))
   if(s.code&&seen.has(s.code))throw Error(lx('Code „')+s.code+lx('“ ist schon vergeben.'))
   if(s.code)seen.add(s.code)
   list.push(s)
  }catch(e){throw Error((lx('Zeile')+' ')+(i+2)+' · '+err(e))}
 }
 if(!list.length)throw Error(lx('Keine gültigen Spulen.'))
 const info=list.slice(0,30).map(s=>'<div class="row">'+chip(s.color)+'<b class="grow clip">'+h(s.name)+'</b><span>'+h(s.type)+'</span><span>'+grams(s.remaining)+'</span></div>').join('')
 modal({title:lx('Bestand ergänzen'),subtitle:file.name+' · '+list.length+(' '+lx('Spulen')),icon:'upload',width:550,body:'<div class="column">'+info+'</div><div class="mt">'+hint(lx('Jede Zeile wird als neue Spule hinzugefügt. Fehlende Angaben wie Dichte und Durchmesser werden vorbelegt. Prüfe sie nach dem Import.'))+'</div>',foot:confirmFoot(lx('Importieren')),submit:()=>{
  addSpools(S.inventory,list)
  clearFilters();commit()
 }})
}
function refreshStock(detail){
 if(S.view!=='filaments')return
 if(st.tab==='supply'){drawSupply(true);return}
 if(!$('#stock-numbers'))return
 $('#stock-numbers').innerHTML=stockSummary()
 $('#linked-strip').innerHTML=slotStrip()
 if(detail?.entry)grid(detail.entry.spool)
}
export function registerSpools(){
 registerSupply({add:seed=>editor(null,seed),apply:(id,slot)=>useSpool(id,{planned:true,slot})})
 use({filaments,spoolMenu,stockMenu:menuStock,spoolFilter,spoolDetail,linkSlot,spoolLink,registerBox,useSpool:id=>useSpool(id),
  stockView:changeView,stockPage:changePage,stockSortBy:changeSort,
  stockTab:async v=>{
   st.tab=v==='supply'?'supply':'rolls'
   if(S.view!=='filaments')await call('navigate','filaments')
   else filaments()
   $('#page').scrollTop=0
  },
  addSpool:()=>editor(),spoolEdit:id=>editor(id),
  stocktake:()=>stocktake(S.view==='filaments'&&st.tab==='rolls'?pool():S.inventory.spools,commit,decodeLabel),
  copySpool:id=>{
   const s=by(id)
   editor(null,{...s,name:s.name+' · 2',remaining:s.total,code:'',opened:'',dried:'',notes:''})
  },
  newFromSlot:(value,b)=>{
   const [id,k]=value.split('|'),d=live(id)
   const x=realSlots(d).find(x=>x.key===k)
   if(!x)throw Error(lx('Platz prüfen.'))
   b.closest('dialog')?.close()
   editor(null,{type:x.type||'PLA',brand:x.vendor||'',color:x.color||'#68bea2',name:(x.type||lx('Filament'))+' · '+channelLabel(x),remaining:''},{d,x})
  },
  archiveSpool:async id=>{
   const s=by(id)
   if(!s.archived&&!await ask(lx('Spule archivieren?'),lx('Die Zuordnung am Gerät wird gelöst. Bisherige Buchungen bleiben im Archiv verfügbar.'),lx('Archivieren')))return
   if(!s.archived){unbind(S.inventory,id);for(let t of S.tools)if(t.spool===id)t.spool=null}
   s.archived=!s.archived
   st.show=s.archived?'open':'archived'
   commit()
  },
  consume:id=>measureSpool(id),weigh:id=>measureSpool(id,true),
  undoEntry:async id=>{
   const e=S.inventory.entries.find(x=>x.id===id)
   if(!e||!await ask(lx('Buchung stornieren?'),(lx('Der Bestand wird um')+' ')+grams(-e.delta)+(' '+lx('korrigiert. Das Storno bleibt im Verlauf sichtbar.')),lx('Stornieren')))return
   const s=by(e.spool)
   if(!s||s.remaining-e.delta<-.000001||s.remaining-e.delta>200000.000001)throw Error(lx('Das Storno überschreitet den verfügbaren Bestand. Bitte die Spule neu wiegen.'))
   if(e.job&&isActive(S.inventory.jobs.find(j=>j.id===e.job)))throw Error(lx('Erst nach Druckende stornieren.'))
   reverse(S.inventory,e);commit();toast(lx('Buchung storniert.'))
  },
  spoolExport:async()=>{if(await api.saveFile({name:lx('Spulenbestand'),format:'csv',data:spoolCSV(pool())}))toast(lx('CSV gespeichert.'))},
  spoolImport,spoolLabels,readLabel:scanLabel,
  clearSpoolFilters:()=>{clearFilters();filaments()}
 },{
  spoolType:v=>{st.material=v;st.page=0;grid()},spoolSort:changeSort,stockPage:changePage
 },{spoolQuery:v=>{st.query=v;st.page=0;grid()}})
 on('stock',refreshStock)
 on('backup-restored',clearFilters)
 on('printer',({status:s,was})=>{
  if(S.view!=='filaments')return
  if(s.online!==was?.online||s.slotKey!==was?.slotKey||s.cfs!==was?.cfs||s.active!==was?.active||s.slots?.length!==was?.slots?.length){
   refreshStock();grid()
  }else if(s.boxSeen!==was?.boxSeen&&$('#linked-strip'))$('#linked-strip').innerHTML=slotStrip()
 })
}
