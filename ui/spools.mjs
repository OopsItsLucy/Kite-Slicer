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
const methods={initial:'Erfasst',auto:'Live erfasst',plan:'Geschätzt aus Druckdatei',manual:'Druck zugeordnet',use:'Manueller Verbrauch',weight:'Gewogen',correction:'Bestand korrigiert',reversal:'Storno'}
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
 return {device:d,slot:a,label:a?channelLabel(a):obj.slot?'Platz '+obj.slot:'Direkt',match,active,auto:obj.auto}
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
 const pairs=[['Spulen',String(all.length),'spool','open'],['Restbestand',kg>=1?fmt(kg,2)+' kg':grams(total),'scale','open'],['Materialwert',money(value),'coins','open'],['Knapp oder leer',String(low),'battery-low','low']]
 return '<div class="page-card roll-stats">'+pairs.map(([label,n,icon,mode])=>'<button type="button" class="stock-stat '+(mode==='low'&&low?'low':'')+'"'+act('spoolFilter',mode)+'><span class="icon-tile">'+ic(icon,20)+'</span><span><small>'+label+'</small><b>'+n+'</b></span></button>').join('')+'</div>'
}
function slotStrip(){
 const d=S.currentDevice
 if(!d)return ''
 const slots=realSlots(d),active=d.status?.online
 if(d.type!=='storage'&&(!active||slots.length===1&&slots[0].direct)&&!slots.some(a=>binding(S.inventory,d.id,a.key)))return ''
 return '<div class="slot-strip page-card"><div class="detected-head"><small class="row gap6"><i class="led '+(active?'on':'')+'"></i>'+h(d.type==='storage'?'Datenträger':active?'Verbunden':'Offline')+'</small><b class="clip">'+h(d.status?.canvas?'CANVAS · '+d.name:d.status?.cfs?'CFS · '+(d.status?.model||'Drucker'):d.name)+'</b></div><div class="slot-chips">'+slots.map(x=>{
  const assigned=binding(S.inventory,d.id,x.key)
  const online=d.status?.online
  const live=online&&x.selected&&d.status?.active
  const ok=assigned&&assigned.signature===signature(x)&&x.loaded
  return '<button type="button"'+act('linkSlot',d.id+'|'+x.key)+' class="'+(live?'live':'')+'">'+chip(x.color||assigned?.spool?.color,x.slot||'–')+
   '<span class="grow"><b class="clip">'+h(ok?assigned.spool.name:x.type||channelLabel(x))+'</b><small class="clip">'+h((live?'Aktiv · ':'')+(ok?grams(assigned.spool.remaining):assigned?'Prüfen':x.loaded?'Verknüpfen':'Leer'))+'</small></span>'+ic(ok?'link-2':'plus',15)+'</button>'
 }).join('')+'</div>'+((d.status?.cfs||d.status?.canvas)&&slots.some(x=>x.loaded&&x.type&&x.color&&!binding(S.inventory,d.id,x.key))?btn('registerBox','Erfassen','list-plus','small',d.id):ib('navigate','printer','Drucker öffnen','devices'))+'</div>'
}
function optionBar(){
 const types=[...new Set(S.inventory.spools.map(s=>s.type))].sort()
 if(!types.includes(st.material))st.material=''
 const filters=[['open','Alle'],['linked','Verknüpft'],['partial','Angebrochen'],['low','Knapp'],['archived','Archiv']]
 return '<div class="stock-toolbar"><div class="segment">'+filters.map(([id,l])=>'<button type="button" '+act('spoolFilter',id)+' class="'+(st.show===id?'active':'')+'">'+l+'</button>').join('')+'</div><div class="grow"></div>'+
  '<div class="search-entry">'+ic('search',16)+'<input type="search" placeholder="Spule, Ort, Charge …" aria-label="Spulen durchsuchen" data-f="spoolQuery" value="'+h(st.query)+'"></div>'+
  '<select data-f="spoolType" aria-label="Material">'+opt('','Alle Materialien',st.material)+types.map(t=>opt(t,t,st.material)).join('')+'</select>'+
  '<select data-f="spoolSort" aria-label="Sortierung">'+stockSorts.map(([id,l])=>opt(id,l,st.sort)).join('')+'</select>'+stockViews(stockLayout())+'</div>'
}
function card(s){
 const link=linked(s),low=s.remaining<=s.threshold
 const status=s.archived?tag('Archiviert'):link?.active?tag('Im Einsatz','good'):low?tag(s.remaining>0?'Knapp':'Leer','warn'):link?.device?.status?.online&&!link.match?tag('Prüfen','warn'):''
 const rate=percent(s)
 const text=link?link.label+(link.auto?' · Automatisch':' · Manuell'):s.location||fmt(s.diameter,2)+' mm'
 const label=s.brand?s.brand+' · '+s.type:s.type
 return '<article class="roll-card page-card" data-roll="'+h(s.id)+'"><div class="line"><div class="row gap6">'+chip(s.color,'','tiny')+'<span class="clip stock-name">'+h(label)+'</span>'+status+'</div>'+ib('spoolMenu','ellipsis','Spulenmenü',s.id,'tiny')+'</div>'+
 '<button type="button" class="roll-center"'+act('spoolDetail',s.id)+'>'+swatchIcon(s.color,128,rate)+'<div class="grow"><h3>'+h(s.name)+'</h3><span class="clip">'+h(text)+'</span><div class="sp-price">'+fmt(lengthFromMass(s.remaining,s.diameter,s.density),1)+' m übrig</div></div></button>'+
 '<div class="roll-remaining"><div class="line"><span><strong>'+grams(s.remaining)+'</strong><small> / '+grams(s.total)+'</small></span><b>'+fmt(rate,0)+' %</b></div><div class="meter"><i style="width:'+rate+'%;background:'+color(s.color)+'"></i></div></div>'+
 '<div class="line roll-bottom">'+(s.archived?btn('archiveSpool','Wieder aktivieren','archive-restore','small',s.id):
 btn('useSpool','Verwenden','box','ghost small',s.id))+'<span class="row gap4">'+(!s.archived?ib('spoolLink','link-2','Mit einem Platz verbinden',s.id,'tiny')+ib('weigh','scale','Spule wiegen',s.id,'tiny'):'')+ib('spoolDetail','arrow-up-right','Details',s.id,'tiny')+'</span></div></article>'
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
  board.innerHTML='<div class="empty-roll page-card">'+(first?swatchIcon('#4dddbe',154,82):ic('search-x',37))+'<h2>'+(first?'Was liegt auf deinen Spulen?':'Keine passenden Spulen')+'</h2><p>'+(first?'Gib die Restmenge ein oder wiege die Spule. Verbinde sie anschließend mit dem Drucker für die automatische Verbrauchserfassung.':'Passe deine Suche an oder entferne die aktiven Filter.')+'</p>'+
   '<div class="row">'+(first?btn('spoolImport','CSV einlesen','upload')+btn('addSpool','Erste Spule erfassen','plus','primary'):btn('clearSpoolFilters','Filter zurücksetzen','rotate-ccw'))+'</div></div>'
 }
}
function filaments(){
 if(S.view!=='filaments')return
 normalize(S.inventory)
 const n=S.inventory.spools.filter(s=>linked(s)?.active).length
 const plan=st.tab==='supply'
 const tabs=[['rolls','Bestand','spool'],['supply','Materialplan','chart-no-axes-combined']].map(([key,title,icon])=>
  '<button type="button" class="'+(st.tab===key?'active':'')+'" aria-pressed="'+(st.tab===key)+'"'+act('stockTab',key)+'>'+ic(icon,16)+title+'</button>').join('')
 const due=plan?0:storageCareCount()
 const tools=plan?
  ib('supplyHelp','circle-help','Materialplanung erklärt','','outline')+btn('supplySettings','Planung','sliders-horizontal')+btn('supplyGoal','Ziel hinzufügen','plus','primary'):
  ib('stockMenu','ellipsis','Bestand verwalten','','outline')+btn('materialBook','Materialbuch','book-open')+(due?btn('storageCare',String(due),'droplets','stock-due','','Fällige Lagerprüfungen'):'')+btn('stocktake','Inventur','clipboard-check','','','Sichtbare Spulen wiegen')+btn('readLabel','QR-Code lesen','scan-qr-code')+btn('addSpool','Spule hinzufügen','plus','primary')
 const body=plan?'<div id="supply-root"></div>':
  '<div id="stock-numbers">'+stockSummary()+'</div><div id="linked-strip">'+slotStrip()+'</div><div id="stock-tools">'+optionBar()+'</div><div id="stock-range"></div><div id="roll-grid"></div><div id="stock-footer"></div>'
 $('#page').innerHTML='<div class="page-wrap spool-page"><div class="page-title stock-title"><div class="row stock-headline"><div><h1>Filament</h1>'+
  (n?'<p>'+n+' Spule'+(n===1?'':'n')+' in Gebrauch</p>':'')+'</div><div class="segment stock-tabs">'+tabs+'</div></div><div class="row">'+tools+'</div></div>'+body+'</div>'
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
 menu(b,menuItem('materialBook','Materialbuch','book-open')+menuItem('storageCare','Spulenpflege','warehouse')+menuItem('storageRound','Messrunde','droplets')+'<hr>'+menuItem('spoolImport','CSV importieren','upload')+menuItem('spoolExport','Auswahl als CSV','download','','',!pool().length)+menuItem('spoolLabels','Etiketten für Auswahl','qr-code','','',!pool().length)+menuItem('backup','Sicherung erstellen','archive')+'<hr>'+menuItem('costDialog','Kostenrechner','calculator','manual'))
}
function spoolMenu(id,b){
 const s=by(id)
 menu(b,(!s.archived?menuItem('spoolEdit','Spule bearbeiten','pencil',id)+menuItem('consume','Verbrauch eintragen','minus',id)+menuItem('weigh','Spule wiegen','scale',id)+menuItem('spoolLink','Platz zuordnen','link-2',id)+'<hr>':'')+menuItem('materialBook','Materialbuch','book-open',id)+menuItem('storageCare','Pflegeverlauf','droplets',id)+menuItem('copySpool','Weitere gleiche Spule','copy-plus',id)+menuItem('spoolLabels','Etikett erstellen','qr-code',id)+menuItem('spoolDetail','Buchungen anzeigen','history',id)+'<hr>'+menuItem('archiveSpool',s.archived?'Wieder aktivieren':'Archivieren',s.archived?'archive-restore':'archive',id))
}

function editor(id=null,seed={},slot=null){
 const old=id?by(id):null
 const s=old?clone(old):base(seed)
 const text=(k,max=80,more='')=>'<input type="text" name="'+h(k)+'" maxlength="'+max+'" value="'+h(s[k])+'" '+more+'>'
 const num=(k,min,max,unit)=>numberInput(k,s[k],min,max,'any',unit,'required')
 const matList=[...new Set([...Object.keys(materialDensities),...S.meta.materials.map(m=>m.type)])].filter(Boolean).sort()
 const dateField=(label,k)=>field(label,'<input type="date" name="'+k+'" value="'+h(s[k])+'">')
 const body='<div class="roll-form"><div class="roll-pic" id="roll-pic">'+swatchIcon(s.color,128,percent(s))+'</div><div class="grow">'+
  '<div class="row">'+field('Spulenname',text('name',90,'required autofocus placeholder="z. B. Terrakotta matt"'))+field('Farbe','<input type="color" name="color" value="'+color(s.color)+'">')+'</div>'+paletteHTML('color')+'</div></div>'+
  '<div class="grid2 mt '+(!old&&!slot?'series-grid':'')+'">'+field('Hersteller',text('brand',80,'placeholder="Optional"'))+
   field('Material','<input name="type" list="fil-types" required maxlength="32" value="'+h(s.type)+'"><datalist id="fil-types">'+matList.map(v=>opt(v,v)).join('')+'</datalist>')+
   (!old&&!slot?field('Anzahl',numberInput('copies',1,1,100,1,'','required')):'')+'</div>'+
  (!old&&!slot?'<div class="series-note mt" hidden>'+field('Startnummer',numberInput('first',1,1,999999,1,'','required'))+'<div class="grow"><p class="small" id="series-example"></p>'+toggle('seriesLabels',false,'Etiketten danach öffnen')+'</div></div>':'')+
  '<div class="grid3 mt">'+field('Nenngewicht',num('total',1,200000,'g'))+field('Rest ohne Spule',num('remaining',0,200000,'g'))+field('Leerspule',num('tare',0,30000,'g'))+'</div>'+
  '<div class="grid3 mt">'+field('Durchmesser',num('diameter',.5,5,'mm'))+field('Dichte',num('density',.1,10,'g/cm³'))+field('Preis je kg',num('price',0,9999,'€'))+'</div>'+
  '<div id="roll-est" class="line mt muted small"></div><details class="more-fields mt20" '+(old?'open':'')+'><summary>Aufbewahrung, Warnung und Notizen</summary>'+
  '<div class="grid3 mt">'+field('Lagerort',text('location',90))+field('Warnung bei',num('threshold',0,200000,'g'))+field('Charge',text('lot'))+'</div>'+
  '<div class="grid3 mt">'+dateField('Gekauft','bought')+dateField('Geöffnet','opened')+dateField('Getrocknet','dried')+'</div>'+
  '<div class="grid2 mt">'+field('Eigener Code',text('code',100,'placeholder="Optional, eindeutig"'))+field('Materialprofil','<select name="profile"></select>')+'</div>'+
  '<div class="mt">'+field('Notizen','<textarea rows="2" maxlength="1200" name="notes">'+h(s.notes)+'</textarea>')+'</div></details>'+
  (slot?'<div class="mt20">'+toggle('auto',true,'Mit '+channelLabel(slot.x)+' verknüpfen'+(['creality','moonraker'].includes(slot.d.type)?' und live abbuchen':''))+'<div class="mt">'+hint(!['creality','moonraker'].includes(slot.d.type)?'Den Verbrauch erfasst du selbst nach dem Druck.':'Beim ersten Messen wird ein Startwert gesetzt. Bisheriger Verbrauch wird nicht nachträglich abgezogen.')+'</div></div>':'')
 const d=modal({title:old?'Spule bearbeiten':'Spule erfassen',icon:'spool',width:650,body,foot:confirmFoot('Speichern'),submit:f=>{
  const data=Object.fromEntries(f)
  if(data.code)data.code=data.code.trim()
  if(old&&old.remaining!==s.remaining){
   if(+data.remaining===s.remaining)data.remaining=old.remaining
   else throw Error('Die Restmenge wurde während der Eingabe aktualisiert. Dialog erneut öffnen.')
  }
  if(slot&&f.has('auto')){
   const fresh=realSlots(slot.d).find(t=>t.key===slot.x.key)
   if(!fresh?.loaded||signature(fresh)!==signature(slot.x)||fresh.type&&fresh.type.toUpperCase()!==data.type.toUpperCase())throw Error('Belegung oder Material hat sich geändert. Zuordnung prüfen.')
  }
  let created
  if(!old&&!slot)created=addSpools(S.inventory,spoolSeries(data,data.copies,data.first))
  const saved=created?.[0]||putSpool(S.inventory,data,id)
  if(slot&&f.has('auto'))assign(S.inventory,slot.d.id,slot.x,saved.id,['creality','moonraker'].includes(slot.d.type))
  if(!old)clearFilters()
  commit();toast(old?'Spule aktualisiert.':created?.length>1?created.length+' Spulen erfasst.':'Spule erfasst.')
  if(created?.length>1&&f.has('seriesLabels'))spoolLabels(created)
 }})
 const get=k=>$('[name='+k+']',d)
 function drawProfile(){
  const v=get('type').value.toUpperCase()
  const choices=S.meta.materials.filter(x=>x.type.toUpperCase()===v)
  get('profile').innerHTML=opt('','Beim Verwenden wählen')+choices.map(x=>opt(x.name,shortMat(x.name),s.profile)).join('')+(s.profile&&!choices.some(x=>x.name===s.profile)?opt(s.profile,shortMat(s.profile),s.profile):'')
 }
 let cached
 function update(){
  const weight=+get('remaining').value,frac=weight/(+get('total').value||1)
  const key=get('color').value+'-'+Math.round(frac*100)
  if(cached!==key)$('#roll-pic',d).innerHTML=swatchIcon(get('color').value,128,100*frac)
  cached=key
  const rest=lengthFromMass(weight,+get('diameter').value,+get('density').value)
  $('#roll-est',d).innerHTML='<span>'+fmt(rest,1)+' m verbleibend</span><span>Brutto '+grams(weight+ +get('tare').value)+'</span><span>'+money(weight* +get('price').value/1000)+'</span>'
  if(get('copies')){
   const several=+get('copies').value>1
   $('.series-note',d).hidden=!several
   get('first').disabled=!several
   if(several){
    const example=$('#series-example',d)
    try{
     const set=spoolSeries({name:get('name').value||'Spule',code:get('code').value},get('copies').value,get('first').value)
     example.textContent=set[0].name+' bis '+set.at(-1).name+' · '+(set[0].code?set[0].code+' bis '+set.at(-1).code:'Gewichte gelten je Spule.')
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
 const properties=[['Rest',grams(s.remaining)],['Länge',fmt(lengthFromMass(s.remaining,s.diameter,s.density),1)+' m'],['Materialwert',money(s.remaining*s.price/1000)],['Ø',fmt(s.diameter,2)+' mm'],['Dichte',fmt(s.density,3)+' g/cm³'],['Leerspule',grams(s.tare)]]
 const extras=[s.location,s.lot?'Charge '+s.lot:'',s.bought?'Gekauft '+s.bought:'',s.opened?'Geöffnet '+s.opened:'',s.dried?'Getrocknet '+s.dried:'',s.code].filter(Boolean)
 const body='<div class="row gap20">'+swatchIcon(s.color,155,percent(s))+'<div class="grid3 grow roll-facts">'+properties.map(([k,v])=>'<div><small>'+h(k)+'</small><b>'+h(v)+'</b></div>').join('')+'</div></div>'+
  (link?'<div class="mt">'+hint(link.device.name+' · '+link.label+' · '+(link.auto?'Automatisch erfassen':'Manuell'),'link-2','good')+'</div>':'')+
  (extras.length?'<div class="row wrap gap6 mt">'+extras.map(x=>tag(x)).join('')+'</div>':'')+
  (s.notes?'<p class="copy mt">'+h(s.notes)+'</p>':'')+
  '<div class="row wrap mt20">'+btn('spoolLabels','Etikett','qr-code','small',id)+(!s.archived?btn('consume','Verbrauch','minus','small',id)+btn('weigh','Wiegen','scale','small',id)+btn('spoolEdit','Bearbeiten','pencil','small',id)+btn('spoolLink','Verknüpfen','link-2','small',id)+btn('materialLab','Materiallabor','flask-conical','small',id):'')+btn('materialBook','Materialbuch','book-open','small',id)+btn('storageCare','Pflegeverlauf','droplets','small',id)+'</div><hr><h3>Buchungen</h3>'+
 '<div class="stock-entries">'+entries.slice(0,350).map(v=>{
  const j=v.job&&jobs.get(v.job)
  const measurement=v.method==='weight'&&v.observed!=null?(v.mode==='gross'?'Brutto '+fmt(v.observed,3)+' g − '+fmt(v.tare,3)+' g Tara':'Netto '+fmt(v.observed,3)+' g'):''
  const title=[j?.alias||j?.file||v.note,measurement].filter(Boolean).join(' · ')
  const row=methods[v.method]||v.method
  const detail=j?ib('jobDetail','notebook-pen','Druck und Tagebuch anzeigen',j.id,'tiny'):''
  const undo=!s.archived&&!v.void&&['auto','plan','manual','use','weight','correction'].includes(v.method)&&!isActive(j)&&(v.method!=='weight'||v.delta!==0)
  return '<div class="ledger-row '+(v.void?'void':'')+'"><div class="grow"><b class="clip">'+h(row)+'</b><small class="clip" data-tip="'+h(title)+'">'+date(v.at,true)+(title?' · '+h(title):'')+'</small>'+(v.uncovered>.001?'<small class="warn">Mehrverbrauch · '+grams(v.uncovered)+'</small>':'')+'</div><div class="column">'+(v.delta>0?'+':'')+grams(v.delta)+'<small>'+grams(v.balance)+' übrig</small></div>'+detail+(undo?ib('undoEntry','undo-2','Buchung stornieren',v.id,'tiny'):'<span style="width:24px"></span>')+'</div>'
 }).join('')+'</div>'
 const d=modal({title:s.name,subtitle:[s.type,s.brand,s.color].filter(Boolean).join(' · '),icon:'spool',width:649,body,cls:'spool-view',foot:btn('dismiss','Fertig')+(!s.archived?btn('useSpool','Verwenden','box','primary',s.id):'')})
 d.addEventListener('click',e=>{if(e.target.closest('[data-a]')&&!['dismiss','spoolLabels'].includes(e.target.closest('[data-a]').dataset.a))d.close()})
}
function measureSpool(id,weight=false){
 const s=by(id)
 if(!s||s.archived)throw Error('Spule nicht verfügbar.')
 const initial=s.remaining
 const busy=()=>weight&&lockedSpools(S.inventory,S.devices).has(id)
 if(busy())throw Error('Die Spule gehört zu einem laufenden Druck. Bitte nach dem Druck wiegen.')
 const body=weight?'<div class="grid2">'+field('Auf der Waage',numberInput('gross','',0,300000,'any','g','required autofocus'))+field('Gewicht der leeren Spule',numberInput('tare',s.tare,0,30000,'any','g','required'))+'</div>':'<div class="grid2">'+field('Verbrauch',numberInput('qty','',.001,200000,'any','','required autofocus'))+field('Einheit','<select name="unit">'+opt('g','Gramm')+opt('m','Meter')+'</select>')+'</div>'
 const dialog=modal({title:weight?'Spule wiegen':'Verbrauch eintragen',subtitle:s.name+' · '+grams(s.remaining)+' verfügbar',icon:weight?'scale':'minus',width:462,
 body:body+'<div class="mt">'+field('Notiz','<input name="note" maxlength="140" placeholder="Optional">')+'</div><div id="net-weight" class="mt20"></div>',foot:confirmFoot('Buchen'),submit:f=>{
  const delta=calc(f)
  if(busy()||s.remaining!==initial)throw Error('Der Bestand hat sich geändert. Bitte erneut prüfen.')
  if(!Number.isFinite(delta)||s.remaining+delta<0||s.remaining+delta>200000)throw Error('Menge und Leergewicht prüfen.')
  if(Math.abs(delta)<.00001&&!weight)throw Error('Menge eingeben.')
  const details=weight?{observed:+f.get('gross'),mode:'gross',tare:+f.get('tare')}:
   {grams:-delta,price:s.price,cost:-delta*s.price/1000}
  const record=adjust(S.inventory,id,delta,weight?'weight':'use',{note:f.get('note'),...details})
  if(weight)s.tare=+f.get('tare')
  commit();toast('Neuer Bestand · '+grams(record.balance))
 }})
 function calc(f){
  return weight?+f.get('gross')- +f.get('tare')-s.remaining:f.get('unit')==='m'?-massFromLength(1000* +f.get('qty'),s.diameter,s.density):-f.get('qty')
 }
 dialog.oninput=()=>{
  const next=s.remaining+calc(new FormData($('form',dialog)))
  $('#net-weight',dialog).innerHTML=hint(next>=0?'Neuer Bestand · '+grams(next):'Zu wenig Material oder Leerspule zu schwer.',next>=0?'circle-check':'triangle-alert',next>=0?'good':'warn')
 }
}
import {growChannels} from './channels.mjs'
function useSpool(id,{planned=false,slot:preferred=0}={}){
 const s=by(id)
 if(!s||s.archived)throw Error('Spule nicht verfügbar.')
 const target=assignedTo(S.inventory,s.id)
 const choices=S.meta.materials.filter(p=>p.type.toUpperCase()===s.type.toUpperCase()&&Math.abs((S.setup.machine?.feed||p.diameter)-s.diameter)<.05)
 if(!choices.length)throw Error('Für '+s.type+' mit '+fmt(s.diameter,2)+' mm gibt es im aktiven Druckerprofil kein passendes Materialprofil.')
 const n=preferred&&S.tools[preferred-1]?preferred:target?.slot&&S.tools[target.slot-1]?target.slot:S.slot
 const body='<div class="row gap16">'+swatchIcon(s.color,105,percent(s))+'<div class="grow"><h3>'+h(s.name)+'</h3><p>'+h(s.type)+' · '+grams(s.remaining)+' verfügbar</p></div></div>'+
 field('Filamentplatz','<select name="slot">'+S.tools.map((t,i)=>opt(i+1,(i+1)+' · '+shortMat(t.material),n)).join('')+(S.tools.length<S.meta.cap?opt(S.tools.length+1,'Neuen Platz hinzufügen'):'')+'</select>')+
 '<div class="mt">'+field('Druckprofil','<select name="material">'+choices.map(t=>opt(t.name,shortMat(t.name),s.profile||S.tools[n-1]?.material)).join('')+'</select>')+'</div>'+
 '<div class="mt20">'+hint(planned?'Der Filamentplatz im aktuellen Projekt wird geändert. Bitte danach neu slicen. Vormerkungen, Objektzuordnungen und der Drucker bleiben unverändert.':'Farbe, Dichte und Preis gelten für die Planung. Die physische Zuordnung am Drucker bleibt unverändert.')+'</div>'
 modal({title:'Auf Druckplatte verwenden',icon:'box',width:480,body,foot:confirmFoot('Verwenden'),submit:async f=>{
  const slot=+f.get('slot')
   for(const dialog of $$('dialog.supply-detail[open],dialog.supply-orders[open]'))dialog.close()
  await call('navigate','prepare')
  edit('Spule übernehmen',()=>{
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
 if(!x)throw Error('Platz wird nicht gemeldet.')
 const before=binding(S.inventory,dev,k)
 const rows=S.inventory.spools.filter(s=>!s.archived&&(!x.type||x.type.toUpperCase()===s.type.toUpperCase()))
 const cmp=s=>+(s.color.toUpperCase()===x.color?.toUpperCase())
 rows.sort((a,b)=>cmp(b)-cmp(a))
 const match=typeof initial==='string'?initial:before?.spool?.id
 const single=x.direct
 const body='<div class="row gap12">'+chip(x.color,x.slot||'–','big')+'<div class="grow"><b>'+h(x.name||x.type||channelLabel(x))+'</b><p>'+h(x.direct?'Manuelle Zuordnung':x.loaded?(x.vendor||'Material')+' · '+(x.color||''):'Kein Material gemeldet')+'</p></div>'+(x.selected&&d.status?.active?tag('Aktiv','good'):'')+'</div><div class="mt20">'+field('Spule','<select name="spool">'+opt('','Keine Zuordnung')+rows.map(s=>opt(s.id,s.name+' · '+s.type+' · '+grams(s.remaining),match)).join('')+'</select>')+'</div>'+
 '<div class="row mt">'+toggle('auto',before?.auto!==false&&['creality','moonraker'].includes(d.type),'Automatisch abbuchen')+'</div><div id="slot-message" class="mt"></div><div class="mt">'+hint(!['creality','moonraker'].includes(d.type)?'Ohne Längenmessung erfolgt die Buchung von Hand.':single?'Nur für eine einzelne Zuführung aktivieren. Bei Spulenwechsel die Zuordnung anpassen.':'Die App schätzt den Verbrauch zwischen aufeinanderfolgenden Meldungen desselben Platzes. Lücken, Wechsel und früherer Verbrauch bleiben im Verlauf zur Prüfung offen.')+'</div>'
 const el=modal({title:channelLabel(x)+' verknüpfen',subtitle:d.name,icon:'link-2',width:500,body,foot:btn('newFromSlot','Neue Spule','plus','ghost',value,'',!x.loaded)+'<span class="grow"></span>'+confirmFoot(),submit:async f=>{
  const selected=f.get('spool')
  const newSlot=realSlots(d).find(s=>s.key===x.key)
  if(selected&&(!newSlot?.loaded||signature(newSlot)!==signature(x)))throw Error('Platzbelegung hat sich geändert. Erneut prüfen.')
  if(selected){
   const prev=assignedTo(S.inventory,selected)
   if(prev&&(prev.device!==dev||prev.key!==k)&&!await ask('Bestehende Zuordnung lösen?','Die Spule wird mit diesem Platz verknüpft und vom bisherigen Platz getrennt.','Neu verknüpfen'))return false
  }
  assign(S.inventory,dev,x,selected,['creality','moonraker'].includes(d.type)&&f.has('auto'))
  commit();toast(selected?'Zuordnung gespeichert.':'Zuordnung gelöst.')
 }})
 const pick=$('[name=spool]',el)
 function paint(){
  const s=by(pick.value)
  const mismatch=s&&x.color&&s.color.toUpperCase()!==x.color.toUpperCase()
  const msg=s?'<span class="row">'+chip(s.color)+'<span>'+h(s.name)+' · '+grams(s.remaining)+'</span></span>'+(mismatch?'<div class="mt">'+hint('Gerät und Spule haben unterschiedliche Farbwerte. Vor dem Verknüpfen prüfen.','triangle-alert','warn')+'</div>':''):rows.length?'':hint('Noch keine passende Spule vorhanden. Lege eine neue Spule an.','spool')
  $('#slot-message',el).innerHTML=msg
  $('[name=auto]',el).disabled=!s||!['creality','moonraker'].includes(d.type)
 }
 pick.onchange=paint;paint()
}
function spoolLink(id){
 const s=by(id),current=assignedTo(S.inventory,id)
 const rows=S.devices.flatMap(d=>realSlots(d).map(x=>({d,x}))).filter(({x})=>x.loaded)
 if(!rows.length&&!current)return modal({title:'Drucker verbinden',icon:'wifi',body:'<p class="copy">Verbinde zuerst einen Drucker oder warte, bis er seine Spulen gemeldet hat.</p>',foot:btn('dismiss','Fertig','','primary')})
 const buttons=rows.map(({d,x})=>{
  const v=binding(S.inventory,d.id,x.key),off=x.type&&x.type.toUpperCase()!==s.type.toUpperCase()
  return '<button type="button" class="device-card '+(v?.spool?.id===id?'current':'')+'" data-to="'+h(d.id+'|'+x.key)+'" '+(off?' disabled':'')+'>'+chip(x.color,x.slot||'–')+'<span class="grow"><b>'+h(d.name)+' · '+h(channelLabel(x))+'</b><small>'+h([x.type||'Direkt',v?.spool?.name||'Frei'].join(' · '))+'</small></span>'+ic('chevron-right',15)+'</button>'
 }).join('')
 const d=modal({title:'Platz zuordnen',subtitle:s.name+' · '+s.type,icon:'link-2',width:498,body:'<div class="column">'+buttons+'</div>',foot:(current?'<button type="button" id="unlink-spool" class="btn red">Zuordnung lösen</button>':'')+'<span class="grow"></span>'+btn('dismiss','Fertig')})
 for(let b of $$('[data-to]',d))b.onclick=()=>{d.close();linkSlot(b.dataset.to,id)}
 if(current)$('#unlink-spool',d).onclick=()=>{unbind(S.inventory,id);d.close();commit()}
}
function registerBox(id){
 const d=live(id)
 const slots=realSlots(d).filter(x=>x.loaded&&x.type&&x.color&&!binding(S.inventory,id,x.key)&&!x.direct)
 if(!slots.length)throw Error('Alle gemeldeten Plätze sind bereits zugeordnet.')
 const body=hint('Gib pro Platz die tatsächliche Restmenge ohne Leerspule ein. Eine leere Eingabe überspringt den Platz. Geräteprozente werden nicht als Gewicht verwendet.')+
  '<div class="register-set">'+slots.map((x,i)=>'<div class="row">'+chip(x.color,x.slot||'–','big')+'<div class="grow">'+field('Name · '+x.type,'<input maxlength="90" name="name'+i+'" value="'+h((x.type||'Filament')+' · '+channelLabel(x))+'">')+'</div>'+field('Nenngewicht',numberInput('total'+i,1000,1,200000,'any','g'))+field('Restmenge',numberInput('qty'+i,'',0,200000,'any','g','placeholder="g"'))+'</div>').join('')+'</div>'+
  '<div class="grid3 mt20">'+field('Durchmesser',numberInput('diameter',1.75,.5,5,.01,'mm','required'))+field('Preis je kg',numberInput('price',S.config.rates?.price??22,0,9999,'any','€','required'))+field('Warnung bei',numberInput('threshold',100,0,2e5,'any','g','required'))+'</div>'+
  '<div class="mt20">'+(d.type==='creality'?toggle('auto',true,'Bei eindeutigen Live-Meldungen automatisch abbuchen'):hint('Verbrauch für diese Plätze von Hand buchen.'))+'</div><p class="copy mt small">Dichten sind Vorschläge nach Materialart. Du kannst sie zusammen mit Preis und Leerspule einzeln bearbeiten.</p>'
 modal({title:'Spulen aus dem Drucker erfassen',subtitle:d.name,icon:'spool',width:680,body,foot:confirmFoot('Erfassen und verknüpfen'),submit:f=>{
  const pending=[]
  for(let [i,x] of slots.entries()){
   if(f.get('qty'+i)==='')continue
   const fresh=realSlots(d).find(t=>t.key===x.key)
   if(!fresh?.loaded||signature(fresh)!==signature(x))throw Error('Der Drucker hat eine neue Belegung gemeldet.')
   let data=base({name:f.get('name'+i),brand:x.vendor||'',type:x.type||'PLA',color:color(x.color),remaining:+f.get('qty'+i),total:+f.get('total'+i),diameter:+f.get('diameter'),price:+f.get('price'),threshold:+f.get('threshold')})
   pending.push({s:normalizeSpool(data),x})
  }
  if(!pending.length)throw Error('Bitte eine Restmenge eintragen.')
  for(let {s,x} of pending){
   const added=putSpool(S.inventory,s)
   assign(S.inventory,d.id,x,added.id,d.type==='creality'&&f.has('auto'))
  }
  clearFilters();commit();toast(pending.length+' Spulen erfasst und verknüpft.')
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
 return '<svg xmlns="http://www.w3.org/2000/svg" width="72mm" height="32mm" viewBox="0 0 720 320" role="img" aria-label="Etikett"><rect width="720" height="320" rx="14" fill="#ffffff"/><g transform="translate(40 40) scale('+(240/n)+')"><path d="'+dots.join('')+'" fill="#000"/></g><g font-family="Inter, Arial, sans-serif" fill="#15222a"><rect x="323" y="46" width="54" height="19" rx="6" fill="'+color(s.color)+'" stroke="#828996" stroke-width="1"/><text x="390" y="64" font-size="24">'+h(s.color)+'</text><text x="321" y="119" font-size="34" font-weight="700">'+h(short(s.name,17))+'</text><text x="321" y="158" font-size="24">'+h(short(data,24))+'</text><text x="321" y="197" font-size="24">'+h(grams(s.total))+' · Tara '+h(grams(s.tare))+'</text><text x="321" y="236" font-size="22">'+h(short(s.brand||s.location||'Filament',24))+'</text><text x="321" y="276" font-size="21" font-family="monospace">'+h(short(s.code||s.id.slice(0,8).toUpperCase(),25))+'</text></g></svg>'
}
function spoolLabels(id){
 const set=Array.isArray(id)?id:id?[by(id)]:pool()
 if(!set.length)return
 if(set.length>300)throw Error('Höchstens 300 Etiketten gleichzeitig. Auswahl über die Suche eingrenzen.')
 const tags=set.map(labelSVG)
 const body='<div class="spool-labels">'+tags.join('')+'</div><div class="mt">'+hint('Etikettengröße 72 × 32 mm. Der QR-Code enthält nur die lokale Spulen-ID. Mit „QR-Code lesen“ kannst du ein Foto des Etiketts öffnen.')+'</div>'
 const d=modal({title:'Spulenetiketten',icon:'qr-code',width:740,body,foot:btn('dismiss','Schließen')+(set.length<=48?'<button class="btn" type="button" id="label-solid">'+ic('box',16)+'3D-Anhänger</button>':'')+(set.length===1?'<button class="btn" type="button" id="label-svg">SVG speichern</button>':'')+confirmFoot('Druckbogen speichern','download'),submit:async()=>{
  const html='<!doctype html><html lang="de"><meta charset="utf-8"><title>Spulenetiketten</title><style>@page{size:A4;margin:12mm}body{display:flex;flex-wrap:wrap;gap:4mm;align-items:flex-start}svg{width:72mm;height:32mm;break-inside:avoid;outline:1px dashed #bbb}</style>'+tags.join('')+'</html>'
  const r=await api.saveFile({name:'Spulenetiketten',format:'html',data:html})
  if(r)toast('Druckbogen gespeichert.')
  return !!r
 }})
 if(set.length<=48)$('#label-solid',d).onclick=()=>{
  d.close()
  for(const item of $$('dialog.spool-view[open]'))item.close()
  run('makeSpoolPlaques',set)
 }
 if(set.length===1)$('#label-svg',d).onclick=async()=>{if(await api.saveFile({name:'Etikett – '+set[0].name,format:'svg',data:tags[0]}))toast('Etikett gespeichert.')}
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
 if(!res?.decoded)throw Error('Kein QR-Code erkannt.')
 const text=res.decoded.trim(),id=text.replace(/^slicer-spool:/,'')
 const sp=by(id)||S.inventory.spools.find(s=>s.code&&s.code===text)
 if(!sp)throw Error('Zu diesem Code gibt es keine Spule im lokalen Bestand.')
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
   if(!item.type||item.remaining==null)throw Error('Material und Restmenge erforderlich.')
   const s=normalizeSpool(base(item))
   if(s.code&&seen.has(s.code))throw Error('Code „'+s.code+'“ ist schon vergeben.')
   if(s.code)seen.add(s.code)
   list.push(s)
  }catch(e){throw Error('Zeile '+(i+2)+' · '+err(e))}
 }
 if(!list.length)throw Error('Keine gültigen Spulen.')
 const info=list.slice(0,30).map(s=>'<div class="row">'+chip(s.color)+'<b class="grow clip">'+h(s.name)+'</b><span>'+h(s.type)+'</span><span>'+grams(s.remaining)+'</span></div>').join('')
 modal({title:'Bestand ergänzen',subtitle:file.name+' · '+list.length+' Spulen',icon:'upload',width:550,body:'<div class="column">'+info+'</div><div class="mt">'+hint('Jede Zeile wird als neue Spule hinzugefügt. Fehlende Angaben wie Dichte und Durchmesser werden vorbelegt. Prüfe sie nach dem Import.')+'</div>',foot:confirmFoot('Importieren'),submit:()=>{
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
   if(!x)throw Error('Platz prüfen.')
   b.closest('dialog')?.close()
   editor(null,{type:x.type||'PLA',brand:x.vendor||'',color:x.color||'#68bea2',name:(x.type||'Filament')+' · '+channelLabel(x),remaining:''},{d,x})
  },
  archiveSpool:async id=>{
   const s=by(id)
   if(!s.archived&&!await ask('Spule archivieren?','Die Zuordnung am Gerät wird gelöst. Bisherige Buchungen bleiben im Archiv verfügbar.','Archivieren'))return
   if(!s.archived){unbind(S.inventory,id);for(let t of S.tools)if(t.spool===id)t.spool=null}
   s.archived=!s.archived
   st.show=s.archived?'open':'archived'
   commit()
  },
  consume:id=>measureSpool(id),weigh:id=>measureSpool(id,true),
  undoEntry:async id=>{
   const e=S.inventory.entries.find(x=>x.id===id)
   if(!e||!await ask('Buchung stornieren?','Der Bestand wird um '+grams(-e.delta)+' korrigiert. Das Storno bleibt im Verlauf sichtbar.','Stornieren'))return
   const s=by(e.spool)
   if(!s||s.remaining-e.delta<-.000001||s.remaining-e.delta>200000.000001)throw Error('Das Storno überschreitet den verfügbaren Bestand. Bitte die Spule neu wiegen.')
   if(e.job&&isActive(S.inventory.jobs.find(j=>j.id===e.job)))throw Error('Erst nach Druckende stornieren.')
   reverse(S.inventory,e);commit();toast('Buchung storniert.')
  },
  spoolExport:async()=>{if(await api.saveFile({name:'Spulenbestand',format:'csv',data:spoolCSV(pool())}))toast('CSV gespeichert.')},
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
