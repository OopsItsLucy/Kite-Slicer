// Setup runs at first launch and remains available from Home. No remote
// connection is created until the user saves an individual device.
import { $, $$, S, api, h, ic, fmt, opt, modal, run, call, saveSoon, toast, err } from './base.mjs'
import { lx, isEnglish } from './language.mjs'
import { printerName } from '../core/printer-name.mjs'
import { printerQuery, kobraTwo } from '../core/printer-finder.mjs'
import {acceptsCloud} from '../core/anycubic-cloud.mjs'
import { discovery } from './printer-discovery.mjs'
import { matchingProfiles, existingPrinter, acceptsProfile } from '../core/printer-match.mjs'
import { bed } from './document.mjs'
import { displayPrinter, displayedDevice, welcomeName } from './printer-name.mjs'
import { printerImage } from './printer-picture.mjs'
import { theme, repaint, switchLanguage } from './shell.mjs'

const t=(de,en)=>isEnglish()?en:de
function connectionChoice(action,icon,title,description){
 return '<button class="intro-link" type="button" data-connect="'+action+'"><span>'+ic(icon,22)+'</span><span><b>'+
   h(title)+'</b><small>'+h(description)+'</small></span>'+ic('chevron-right',17)+'</button>'
}
export function introduction(callbacks,pending){
 const {activatePrinter,machineCatalog,themeChoices,modeChoices,machineDesc}=callbacks
 const resume=pending?.draftNames instanceof Map?pending:null
 const first=!S.config.introduced
 const e=bed()
 const data=resume?.data||{id:e.id,preset:S.profiles.machines?.find(x=>x.id===S.setup.preset),theme:S.config.theme,mode:S.mode,autoUpdates:S.config.autoUpdates!==false,step:0}
 const draftNames=resume?.draftNames||new Map()
 const steps=[lx('Drucker'),t('Arbeitsplatz','Workspace'),lx('Verbindung')]
 const footer='<button class="btn ghost" type="submit" id="intro-skip"></button><span class="grow"></span>'+
   '<button type="button" class="btn" id="intro-back">'+ic('chevron-left',16)+lx('Zurück')+'</button>'+
   '<button type="button" class="btn" id="start-lessons">'+ic('compass',16)+lx('Mit Rundgang')+'</button>'+
   '<button type="button" class="btn primary" id="intro-next"></button>'
 const body='<button type="button" class="btn small" id="intro-update-now" hidden></button><ol class="intro-steps">'+steps.map((label,i)=>'<li><span>'+(i+1)+'</span>'+h(label)+'</li>').join('')+'</ol>'+
 '<section class="intro-step" data-step="0"><h3>'+t('Welchen Drucker hast du?','Which printer do you use?')+'</h3>'+
 '<div id="intro-lan"></div>'+
 '<div class="intro-find"><label>'+ic('search',17)+'<input type="search" id="intro-query" autocomplete="off" placeholder="'+lx('Modell oder Hersteller suchen')+'" aria-label="'+lx('Modell oder Hersteller suchen')+'"></label>'+
 '<button type="button" class="btn" id="intro-catalog">'+ic('layout-grid',16)+t('Alle Drucker','All printers')+'</button></div>'+
 '<div id="intro-matches"></div><div id="intro-device"></div><div id="intro-address" hidden></div><div id="intro-no-ip" hidden></div>'+
 '<label class="intro-nickname"><span>'+lx('Anzeigename in Kite')+' <small>'+lx('Optional')+'</small></span><input id="intro-printer-name" autocomplete="off" maxlength="60"></label>'+
 '<p class="intro-explain">'+t('Prüfe auch den Düsendurchmesser. Du kannst später weitere Drucker hinzufügen.','Check your nozzle diameter too. You can add more printers later.')+'</p></section>'+
 '<section class="intro-step" data-step="1" hidden><h3>'+t('Wie möchtest du arbeiten?','How do you like to work?')+'</h3>'+
 '<div class="start-grid"><div><p class="eyebrow">'+t('Bedienung','Controls')+'</p><div id="intro-modes">'+modeChoices(data.mode)+'</div></div>'+
 '<div><p class="eyebrow">'+t('Darstellung','Appearance')+'</p><div id="intro-themes">'+themeChoices(data.theme)+'</div>'+
 '<p class="intro-explain">'+t('Die Startseite, das Design und die Anzahl sichtbarer Einstellungen kannst du jederzeit anpassen.','Change your start view, theme and the number of visible settings at any time.')+'</p></div></div>'+
 '<label class="home-start intro-updates"><input type="checkbox" id="intro-updates"'+(data.autoUpdates?' checked':'')+'>'+t('Beim Start und täglich bei GitHub nach Updates suchen','Check GitHub for updates on launch and daily')+'</label></section>'+
 '<section class="intro-step" data-step="2" hidden><h3>'+t('Möchtest du deinen Drucker verbinden?','Would you like to connect your printer?')+'</h3>'+
 '<div class="intro-current"></div><div id="intro-options"></div>'+
 '<p class="intro-explain">'+t('Zum Slicen brauchst du keine Druckerverbindung. Zugangsdaten bleiben auf diesem Computer.','You can slice without connecting a printer. Credentials stay on this computer.')+'</p></section>'
 let tour=false,prepareNext=false,route='',committed=null,connected=null
 const state=()=>S.boot.catalog.find(x=>x.id===data.id)
 const finish=async()=>{
  await apply()
  Object.assign(S.config,{introduced:true,theme:data.theme,mode:data.mode,autoUpdates:data.autoUpdates})
  S.mode=data.mode;theme();repaint('all')
  await saveSoon(true)
  if(first)requestAnimationFrame(()=>{run('afterWelcome',tour,prepareNext);call('startupUpdates')})
  else if(prepareNext)requestAnimationFrame(()=>run('navigate','prepare'))
  else if(tour)requestAnimationFrame(()=>run('startTour','first',true))
 }
 const d=modal({title:first?lx('Willkommen bei Kite Slicer'):t('Kite Slicer einrichten','Set up Kite Slicer'),
   subtitle:t('Deine Auswahl wird lokal gespeichert.','Your choices are saved on this computer.'),
   width:790,cls:'welcome',body,closable:!first,foot:footer,submit:finish})
 const get=sel=>$(sel,d)
 const nickname=get('#intro-printer-name'),query=get('#intro-query')
 const update=get('#intro-update-now')
 const checkVersion=async()=>{
  if(!first||!data.autoUpdates||!api.updateCheck)return
  const result=await api.updateCheck('startup').catch(()=>null)
  if(!result?.version||!d.open||!data.autoUpdates)return
  update.textContent=t('Update auf ','Update to ')+result.version+t(' verfügbar · Ansehen',' available · View')
  update.hidden=false
 }
 update.onclick=()=>call('updates')
 get('#intro-updates').onchange=e=>{
  data.autoUpdates=e.currentTarget.checked
  if(!data.autoUpdates)update.hidden=true
  else void checkVersion()
 }
 void checkVersion()
 const lang=document.createElement('button')
 lang.id='intro-language';lang.type='button';lang.className='btn small'
 lang.lang=isEnglish()?'de':'en'
 lang.textContent=isEnglish()?'Deutsch':'English'
 lang.setAttribute('aria-label',isEnglish()?'Auf Deutsch umstellen':'Switch to English')
 lang.onclick=()=>{
  if(d.busy)return
  draftNames.set(nickname.dataset.key,nickname.value)
  d.addEventListener('close',()=>{
    switchLanguage(isEnglish()?'de':'en')
    const next=introduction(callbacks,{data,draftNames})
    document.documentElement.dataset.theme=data.theme
    $('#intro-language',next).focus()
  },{once:true})
  d.close('language')
 }
 get('.dialog-head .grow').after(lang)
 const lan=discovery(get('#intro-lan'),{
  initial:data.found,automatic:first&&!resume&&!S.devices.length,preferred:()=>data.id,
  choose:(row,profile)=>setPrinter(profile?.id||data.id,profile?null:data.preset,row.type==='storage'?null:row)
 })
 function setPrinter(key,preset,found){
  data.id=key;data.preset=preset||null
  data.found=found===undefined?(accepts(data.found)?data.found:null):found
  if(!data.found)lan?.stop()
  lan?.select(data.found)
  query.value=''
  connected=committed=null
  printer();search()
 }
 function accepts(row){
  return !row||acceptsProfile(row,state(),data.preset)
 }
 function showMatch(){
  const box=get('#intro-address'),row=data.found
  box.hidden=!row
  if(!row){box.replaceChildren();return}
  const profiles=matchingProfiles(row,S.boot.catalog,data.id)
  box.innerHTML='<div class="row gap12">'+ic('wifi',16)+'<b class="grow">'+h(row.ip)+'</b>'+
   '<button type="button" class="btn small" id="intro-clear">'+t('Auswahl lösen','Clear selection')+'</button></div>'+
   (profiles.length>1?'<label>'+t('Modell und Düse prüfen','Check model and nozzle')+
     '<select id="intro-nozzle">'+profiles.map(p=>opt(p.id,p.model+' · '+fmt(p.nozzle,2)+' mm',data.id)).join('')+'</select></label>':'')+
   (!accepts(row)?'<button type="button" class="btn small" id="intro-pick">'+t('Passendes Profil wählen','Choose a matching profile')+'</button>':
    !profiles.length?'<small>'+t('Nur die Adresse wurde erkannt. Prüfe das Druckerprofil.','Only the address was detected. Check the printer profile.')+'</small>':'')+
   (row.lanNeeded?'<small>'+t('Aktiviere am Drucker den LAN-Modus.','Enable LAN mode on the printer.')+'</small>':'')
  get('#intro-clear').onclick=()=>setPrinter(data.id,data.preset,null)
  const nozzle=get('#intro-nozzle')
  if(nozzle)nozzle.onchange=()=>{setPrinter(nozzle.value,null,row);get('#intro-nozzle')?.focus()}
  if(get('#intro-pick'))get('#intro-pick').onclick=choose
 }
 function printer(){
  showMatch()
  if(nickname.dataset.key)draftNames.set(nickname.dataset.key,nickname.value)
  const e=state(),device=displayedDevice(e,data.preset||null)
  const offline=get('#intro-no-ip')
  offline.hidden=!!device||!kobraTwo(e)
  if(!offline.hidden){
   offline.innerHTML='<span>'+h(t('Ohne IP-Adresse einrichten','Set up without an IP address'))+'</span>'+
    (acceptsCloud(e)&&!data.preset?'<button type="button" class="btn small primary" id="intro-cloud">'+ic('cloud',16)+'Anycubic Cloud</button>':'')+
    '<button type="button" class="btn small" id="intro-usb">'+ic('usb',16)+'USB</button>'
   if(get('#intro-cloud'))get('#intro-cloud').onclick=async()=>{
    await connect('cloud')
    if(connected&&S.devices.some(x=>x.id===connected&&x.cloud==='anycubic'))step(1)
   }
   get('#intro-usb').onclick=async()=>{
    await connect('storage')
    if(connected&&S.devices.some(x=>x.id===connected&&x.type==='storage'))step(1)
   }
  }
  nickname.dataset.key=JSON.stringify([e.id,data.preset?.id,device?.id])
  nickname.dataset.device=device?.id||''
  nickname.placeholder=data.found&&device&&!existingPrinter(data.found,S.devices)?e.model:displayPrinter(e,data.preset||null)
  nickname.value=draftNames.get(nickname.dataset.key)||''
  const dim=data.preset?.setup.machine?.size
  const details=dim?fmt(e.nozzle,2)+' '+lx('mm Düse ·')+' '+['width','depth','height'].map(k=>fmt(dim[k])).join(' × ')+' mm':machineDesc(e)
  const contents=printerImage(e,'',true,device,data.preset?.id)+'<span class="grow"><b class="clip">'+h(nickname.placeholder)+'</b><small>'+h(details)+'</small></span>'
  get('#intro-device').innerHTML='<button type="button" class="printer-select">'+contents+ic('chevrons-up-down',16)+'</button>'
  get('#intro-device button').onclick=choose
  get('.intro-current').innerHTML=contents
 }
 function choose(){
  machineCatalog({active:data.id,variant:data.preset?.id||null,choose:setPrinter})
 }
 function search(){
  const q=query.value.trim(),match=printerQuery(q)
  const holder=get('#intro-matches')
  holder.hidden=!q
  if(!q){holder.replaceChildren();return}
  const entries=S.boot.catalog.filter(x=>!x.block&&match([x.model,x.machine,x.v,x.series],x.system))
   .sort((a,b)=>Number(b.nozzle===.4)-Number(a.nozzle===.4)||a.model.length-b.model.length)
  holder.innerHTML=entries.length?entries.slice(0,40).map(x=>'<button type="button" data-printer="'+h(x.id)+'">'+
   printerImage(x,'small',false)+'<b class="clip">'+h(x.model||x.machine)+'</b><span>'+fmt(x.nozzle,2)+' mm</span>'+
   (x.id===data.id?ic('check',16):ic('plus',16))+'</button>').join(''):
   '<p>'+t('Kein Treffer. Im Katalog findest du auch allgemeine Druckerprofile.','No match. The full catalogue also includes generic profiles.')+'</p>'
 }
 async function apply(){
  const name=nickname.value.trim()?printerName(nickname.value):''
  if(committed===JSON.stringify([data.id,data.preset?.id,name]))return
  if(await activatePrinter(data.id,data.preset,first)===false)throw Error(lx('Abgebrochen'))
  if(name&&name!==nickname.placeholder&&(!data.found||!nickname.dataset.device))await welcomeName(name,nickname.dataset.device)
  committed=JSON.stringify([data.id,data.preset?.id,name])
 }
 function redrawConnection(){
  if(!d.open||data.step!==2)return
  const e=state(),current=connected?S.devices.find(x=>x.id===connected):
   data.found?existingPrinter(data.found,S.devices):displayedDevice(e,data.preset||null)
  const code=[e.id,current?.id,current?.status?.online,current?.enabled,current?.name].join('|')
  if(code===route)return
  route=code
  const profile=nickname.value.trim()||nickname.placeholder
  get('.intro-current b').textContent=profile
  const options=get('#intro-options')
  const usbFirst=kobraTwo(e)&&!data.found
  const usb=!current||current.type!=='storage'?connectionChoice('storage','usb',
    usbFirst?t('Ohne IP einrichten','Set up without an IP'):t('USB oder Speicherkarte einrichten','Set up USB or memory card'),
    usbFirst?t('G-Code auf den USB-Stick speichern und am Drucker starten. Die WLAN-Funktion dieses Modells nutzt die Anycubic-Cloud.','Save G-code to USB and start at the printer. This model uses Anycubic Cloud for Wi-Fi printing.'):
     t('Lege eine Station mit eigenen Filamentplätzen für die manuelle Übertragung an.','Create an offline station with your own filament slots for manual transfers.')):''
  options.innerHTML=(current?connectionChoice('edit',current.cloud==='anycubic'?'cloud':current.type==='storage'?'usb':'printer',current.name,
    (current.cloud==='anycubic'?'Anycubic Cloud':current.type==='storage'?lx('Datenträger'):current.status?.online?lx('Verbunden'):current.enabled===false?lx('Getrennt'):t('Verbindung wird geprüft','Checking connection'))+' · '+lx('Drucker bearbeiten')):'')+
   (acceptsCloud(e)&&!data.preset?connectionChoice('cloud','cloud','Anycubic Cloud',t('Ohne IP anmelden und G-Code übertragen. Druckstart in der Anycubic-App.','Sign in and transfer G-code without an IP. Start in the Anycubic app.')):'')+
   (usbFirst?usb:'')+
   (!current||current.type==='storage'?connectionChoice('network','wifi',usbFirst?t('Separaten Druckserver verbinden','Connect a separate print server'):t('Drucker verbinden','Connect printer'),
     usbFirst?t('Nur für einen bereits eingerichteten, kompatiblen Druckserver.','Only for an existing compatible print server.'):
     data.found?data.found.ip+' · '+t('Verbindung prüfen und bestätigen','Review and confirm connection'):
     t('Für kompatible Geräte im Heimnetz. Adresse und Kamera im nächsten Fenster einrichten.','For compatible printers on your local network. Enter the address and camera settings in the next window.')):'')+
   (usbFirst?'':usb)
  get('#intro-next').innerHTML=(current?lx('Loslegen'):t('Erst mal offline arbeiten','Start offline'))+ic('arrow-right',16)
 }
 async function welcomeCloud(){
  const result=await api.anycubicCloud({profile:data.id,context:'welcome'})
  if(result?.go==='welcome'&&d.open){
   prepareNext=true
   d.busy=false
   submit(false)
   return true
  }
  return false
 }
 async function connect(which){
  if(d.busy)return
  d.busy=true
  try{
   await apply()
   if(which==='cloud'){
    if(displayedDevice(state(),data.preset||null))return await welcomeCloud()
    which='acfiles'
   }
   const dev=displayedDevice(state(),data.preset||null)
   const suggested=which==='network'&&data.found&&accepts(data.found)?{...data.found,nickname:nickname.value.trim()||nickname.placeholder}:null
   const editor=call('setupDevice',which==='edit'?connected||dev?.id:null,which,suggested)
   if(!editor)return
   await new Promise(resolve=>editor.addEventListener('close',resolve,{once:true}))
   if(editor.returnValue==='ok'){
    connected=S.config.device
    const actual=S.devices.find(x=>x.id===connected)
    if(actual?.profile===data.id){data.found=null;lan?.select(null);nickname.value='';printer()}
   }
   if(which==='acfiles'&&editor.returnValue==='ok'&&await welcomeCloud())return
   route='';redrawConnection()
   document.documentElement.dataset.theme=data.theme
  }catch(e){if(err(e)!==lx('Abgebrochen'))toast(err(e),'error')}
  finally{if(!prepareNext)d.busy=false}
 }
 function step(n,focus=true){
  if(d.busy)return
  if(n>0)lan?.stop()
  data.step=n;route=''
  for(const node of $$('.intro-step',d))node.hidden=+node.dataset.step!==n
  $$('.intro-steps li',d).forEach((el,i)=>{
   el.classList.toggle('active',i===n)
   el.classList.toggle('complete',i<n)
   el.setAttribute('aria-current',i===n?'step':'false')
   $('span',el).innerHTML=i<n?ic('check',13):String(i+1)
  })
  get('#intro-back').hidden=n===0
  get('#start-lessons').hidden=n!==2
  get('#intro-skip').hidden=n===2
  get('#intro-skip').textContent=first?t('Direkt loslegen','Start now'):lx('Übernehmen')
  get('#intro-next').innerHTML=lx('Weiter')+ic('arrow-right',16)
  redrawConnection()
  if(n===2)get('#intro-skip').hidden=true
  get('.dialog-body').scrollTop=0
  if(focus){
   const heading=get('.intro-step:not([hidden]) h3')
   heading.tabIndex=-1;heading.focus({preventScroll:true})
  }
 }
 query.oninput=search
 query.addEventListener('keydown',e=>{
  if(e.key==='Enter'||e.key==='ArrowDown'){
   e.preventDefault()
   const first=get('#intro-matches button')
   if(first&&e.key==='Enter')first.click()
   else first?.focus()
  }
  if(e.key==='Escape'&&query.value){e.preventDefault();query.value='';search()}
 })
 get('#intro-catalog').onclick=choose
 get('#intro-back').onclick=()=>step(Math.max(0,data.step-1))
 const submit=lesson=>{tour=lesson;get('form').requestSubmit()}
 get('#intro-next').onclick=()=>{
  if(data.step===0&&!accepts(data.found)){
   get('#intro-pick')?.focus()
   toast(t('Wähle das passende Modell oder löse die Netzwerkauswahl.','Choose the correct printer or clear the network selection.'),'info')
   return
  }
  if(data.step===0&&query.value.trim()){
   const first=get('#intro-matches button')
   if(first){first.focus();toast(t('Wähle zuerst ein Suchergebnis aus.','Choose a search result first.'),'info')}
   else query.focus()
   return
  }
  if(data.step<2)step(data.step+1)
  else submit(false)
 }
 get('#start-lessons').onclick=()=>submit(true)
 get('#intro-skip').onclick=()=>{tour=false}
 nickname.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();get('#intro-next').click()}}
 d.addEventListener('click',e=>{
  const style=e.target.closest('[data-theme-id]'),mode=e.target.closest('[data-mode-id]')
  const profile=e.target.closest('[data-printer]'),link=e.target.closest('[data-connect]')
  if(profile)setPrinter(profile.dataset.printer)
  if(link)connect(link.dataset.connect)
  if(style){data.theme=style.dataset.themeId;get('#intro-themes').innerHTML=themeChoices(data.theme);document.documentElement.dataset.theme=data.theme}
  if(mode){data.mode=mode.dataset.modeId;get('#intro-modes').innerHTML=modeChoices(data.mode)}
 })
 const refresh=setInterval(redrawConnection,1200)
 d.addEventListener('close',()=>{clearInterval(refresh);theme()})
 printer();search();step(data.step,false)
 return d
}
