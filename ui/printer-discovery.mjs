import { $, S, api, ic, h } from './base.mjs'
import { isEnglish } from './language.mjs'
import { matchingProfiles, existingPrinter } from '../core/printer-match.mjs'

const t=(de,en)=>isEnglish()?en:de
const kinds={storage:'USB',creality:'Creality',bambu:'Bambu Lab',anycubic:'Anycubic',elegoo:'Elegoo',
 moonraker:'Klipper · Moonraker',octoprint:'OctoPrint',prusalink:'PrusaLink'}
const identity=(a,b)=>a&&b&&a.type===b.type&&a.ip===b.ip&&a.port===b.port
export function discovery(root,{choose,initial,automatic,preferred}){
 if(!root||!api.findPrinters)return
 const dialog=root.closest('dialog')
 let selected=initial||null,timer=null,run=0,state='idle',rows=[],running=false
 root.classList.add('lan-find')
 root.innerHTML='<div class="lan-head">'+ic('wifi',17)+'<span role="status" aria-live="polite"></span>'+
  '<button class="btn small" type="button" data-lan-action></button></div><div class="lan-results"></div>'
 const action=$('[data-lan-action]',root),status=$('[role=status]',root),list=$('.lan-results',root)
 function render(){
  const busy=state==='searching'
  root.classList.toggle('lan-searching',busy)
  action.textContent=busy?t('Stoppen','Stop'):state==='idle'?t('Suchen','Search'):t('Erneut suchen','Search again')
  status.textContent=busy?t('Suche über WLAN oder Netzwerkkabel …','Looking for printers over Wi-Fi or Ethernet…'):
   state==='blocked'?t('Kein Netzwerkzugriff. Prüfe die Freigabe oder gib die IP selbst ein.','No network access. Check permissions or enter the IP manually.'):
   state==='offline'?t('Kein Heimnetz gefunden. Du kannst offline fortfahren.','No local network. You can continue offline.'):
   state==='ok'&&!rows.length?t('Kein Treffer im Heimnetz. Wähle dein Modell unten auch ohne IP.','No printers found. Choose your model below, even without an IP.'):
   rows.length?t('Im Heimnetz gefunden (WLAN oder Netzwerkkabel)','Found on your network (Wi-Fi or Ethernet)')+' · '+rows.length:
   t('Drucker über WLAN oder Netzwerkkabel finden','Find printers over Wi-Fi or Ethernet')
  list.hidden=!rows.length
  list.innerHTML=rows.map((entry,i)=>{
   const {row,profile}=entry,known=existingPrinter(row,S.devices)
   const name=profile?.model||row.model||row.name||kinds[row.type]
   const detail=row.type==='storage'?row.ip+' · '+t('Nur USB-Profil','USB profile only'):[kinds[row.type],row.ip+(row.port!==80&&row.port!==8883&&row.port!==18910?':'+row.port:''),
    row.lanNeeded?t('LAN-Modus einschalten','Enable LAN mode'):profile?'':t('Profil prüfen','Check profile')].filter(Boolean).join(' · ')
   const active=!!identity(row,selected)
   return '<button type="button" data-found="'+i+'"'+(known?' disabled':'')+' aria-pressed="'+active+'">'+
    ic(active?'circle-check':'printer',18)+'<span><b class="clip">'+h(name)+'</b><small>'+h(detail)+'</small></span><strong>'+
    (known?t('Eingerichtet','Added'):active?t('Ausgewählt','Selected'):t('Übernehmen','Select'))+'</strong></button>'
  }).join('')
 }
 function stop(){
  clearTimeout(timer)
  ++run
  if(running)void api.cancelPrinterSearch().catch(()=>{})
  running=false
  if(state==='searching'){state='idle';render()}
 }
 function search(wait=0){
  stop()
  const key=run
  state='searching'
  rows=[]
  render()
  timer=setTimeout(async()=>{
   if(!dialog.open||run!==key)return
   running=true
   let result
   try{result=await api.findPrinters()}catch{}
   if(run!==key||!dialog.open)return
   running=false
   state=result?.state||'blocked'
   rows=(result?.printers||[]).filter(row=>Object.hasOwn(kinds,row.type)).map(row=>({
    row,profile:matchingProfiles(row,S.boot.catalog,preferred?.())[0]
   }))
   render()
  },wait)
 }
 list.onclick=e=>{
  const button=e.target.closest('button[data-found]')
  if(dialog.busy||!button||button.disabled)return
  const entry=rows[Number(button.dataset.found)]
  if(!entry||existingPrinter(entry.row,S.devices))return
  selected=entry.row
  choose(entry.row,entry.profile)
  render()
  const next=$('[aria-pressed=true]',list)
  next?.focus({preventScroll:true})
 }
 action.onclick=()=>state==='searching'?stop():search()
 dialog.addEventListener('close',stop,{once:true})
 if(automatic&&!selected&&S.config.discoverPrinters!==false)search(700)
 else render()
 return {stop,select(row){selected=row;render()}}
}
