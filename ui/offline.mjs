import {localRelay} from './relay-session.mjs'
import {S,api,h,$,$$,btn,field,modal,confirmFoot,ask,hint,call,emit,on,use,toast,saveSoon,err,clamp,date} from './base.mjs'
import {normalize} from '../core/ledger.mjs'
import {interval} from '../core/stats.mjs'
import {addOfflineCopies,offlineReceipt,unresolvedCopies,copyForJob,offlineProofData,recordProof,
 ignoreCopy,setCopyNote,linkOfflineJob,unlinkOfflineJob} from '../core/offline-records.mjs'
import {offlineReport,filterOffline,offlineCSV} from '../core/offline-report.mjs'
import {toolbar,emptyBook,listing,details,detailsFoot} from './offline-view.mjs'
import {printForm,stockForm} from './offline-form.mjs'

const dialogs=new WeakMap()
const state=b=>dialogs.get(b?.closest('dialog'))
const initial=()=>({query:'',filter:'',format:'',days:0})
const pageSize=10
const unavailable=()=>Error('Der lokale Datenstand hat sich geändert. Offline-Aufträge erneut öffnen.')
function verify(st){
 if(!st?.d?.open||S.inventory!==st.inv)throw unavailable()
 return st.inv
}
const receipt=st=>offlineReceipt(verify(st),st.id)
const changed=result=>{
 if(result?.entries.length)emit('stock',{...result,offline:true})
 if(result?.job&&S.view==='history')call('history')
 else emit('historyChange',result?.job)
 if(S.view==='devices'&&S.currentDevice?.type==='storage')call('refreshDevice')
}

// Persist immediately. Once a booking has been posted, retry only the save,
// never the transaction. Rolling back a live inventory could hide other jobs.
const pending=new WeakSet()
async function persist(inv){
 if(S.inventory!==inv)throw unavailable()
 try{
  await saveSoon(true)
  pending.delete(inv)
 }catch(e){pending.add(inv);throw e}
}
function saveWarning(inv){
 if(!pending.has(inv))return ''
 return '<div class="of-unsaved">'+hint('Noch nicht dauerhaft gespeichert. Die Änderung ist im geöffneten Programm vorhanden. Bitte nicht erneut eintragen.','triangle-alert','warn')+
  btn('ofRetry','Speichern wiederholen','save','small')+'</div>'
}
export async function recordOffline(records){
 const inv=normalize(S.inventory)
 const result=addOfflineCopies(inv,records.map(({file,p})=>({file,p,relay:localRelay(p)})))
 if(result.ids.length){
  await persist(inv)
  changed()
 }
 if(result.skipped)toast(result.skipped+' Kopierbeleg(e) mit unvollständigen Angaben wurden übersprungen.','warn')
 return result
}
export const offlineCount=()=>Array.isArray(S.inventory?.jobs)?unresolvedCopies(S.inventory):0
export const offlineForJob=id=>Array.isArray(S.inventory?.jobs)?copyForJob(S.inventory,id):null

function filtered(s){
 const [from,to]=interval(+s.filters.days)
 return filterOffline(s.data.items,{...s.filters,from,to})
}
function drawList(s,full=false){
 if(!s.d.open||S.inventory!==s.inv)return
 const body=$('.dialog-body',s.d)
 const media=!!(S.preview||S.previews.get(S.plate?.id))?.token&&!S.preview?.external
 const scroll=body.scrollTop
 if(full){
  s.data=offlineReport(s.inv)
  const warn=s.data.unreadable?hint('Ein Teil der lokalen Belege ist beschädigt oder nicht eindeutig und wurde ausgeblendet. Sicherung prüfen.','triangle-alert','warn'):''
  body.innerHTML=saveWarning(s.inv)+warn+(s.data.items.length?toolbar(s.filters)+'<div class="of-listing"></div>':emptyBook(media))
 }
 const items=filtered(s)
 const target=$('.of-listing',s.d)
 if(target){
  s.page=clamp(s.page,0,Math.max(0,Math.ceil(items.length/pageSize)-1))
  target.innerHTML=listing(items,s.page,pageSize)
 }
 const csv=$('[data-a=ofCSV]',s.d)
 if(csv)csv.disabled=!items.length
 body.scrollTop=full?scroll:0
}
function showList(inv){
 const d=modal({title:'Offline-Aufträge',subtitle:'Geprüfte Kopien und die zugehörigen Drucke',icon:'usb',width:990,cls:'of-dialog of-list',
  body:'',foot:btn('ofCSV','Auswahl als CSV','download','small','','Ohne Dateinamen, Prüfsummen, Gerätenamen und Notizen')+
   '<span class="grow"></span>'+btn('dismiss','Schließen')})
 const s={inv,d,filters:initial(),page:0}
 dialogs.set(d,s)
 drawList(s,true)
}
function drawDetail(s,scroll=true){
 if(!s.d.open||S.inventory!==s.inv)return
 const data=offlineReport(s.inv),item=data.items.find(x=>x.r.id===s.id)
 if(!item){s.d.close();return}
 const body=$('.dialog-body',s.d),pos=body.scrollTop
 body.innerHTML=saveWarning(s.inv)+details(s.inv,item,data.index)
 $('.dialog-foot',s.d).innerHTML=detailsFoot(item,!s.parent)
 if(scroll)body.scrollTop=pos
 else body.scrollTop=0
}
function showDetail(inv,id,parent=null){
 const r=offlineReceipt(inv,id)
 const d=modal({title:'Kopierbeleg',subtitle:[r.printer||r.profile,'Platte '+r.index,r.format==='packet'?'Druckpaket':'G-Code'].filter(Boolean).join(' · '),
  icon:'receipt-text',width:862,cls:'of-dialog of-detail',body:'',foot:' ',
  onClose:()=>{if(parent)drawList(parent,true)}})
 const s={inv,id,d,parent}
 dialogs.set(d,s)
 drawDetail(s)
}
function unsaved(d){
 return $$('input[name],textarea[name],select[name]',d).some(el=>{
  if(el.type==='checkbox'||el.type==='radio')return el.checked!==el.defaultChecked
  if(el.tagName==='SELECT')return el.selectedIndex!==Math.max(0,Array.from(el.options).findIndex(o=>o.defaultSelected))
  return el.value!==el.defaultValue
 })
}
function offline(id='',b){
 const inv=normalize(S.inventory)
 if(id&&typeof id==='string'){
  const source=b?.closest?.('dialog'),existing=$$('dialog.of-detail[open]').find(d=>dialogs.get(d)?.id===id)
  offlineReceipt(inv,id)
  if(source&&$('[data-journal-job]',source)){
   if(unsaved(source))return toast('Änderungen am Druck vor dem Wechsel zum Beleg speichern oder verwerfen.','info')
   source.close()
   if(existing)return drawDetail(dialogs.get(existing))
  }
  if(existing)return toast('Dieser Kopierbeleg ist bereits geöffnet.','info')
  showDetail(inv,id)
 }else showList(inv)
}
function refresh(s){
 if(s.id)drawDetail(s)
 else drawList(s,true)
}
async function complete(s,label,result=null){
 refresh(s)
 if(s.parent)drawList(s.parent,true)
 if(result&&s.d.open)$('.of-prints',s.d)?.scrollIntoView({block:'nearest'})
 try{
  await persist(s.inv)
  if(label)toast(label)
 }catch(e){
  toast('Änderung noch nicht gespeichert. Bitte den Speichervorgang wiederholen. '+err(e),'error')
 }
 changed(result)
 if(pending.has(s.inv)||$('.of-unsaved',s.d))refresh(s)
}
function query(value,b){
 const s=state(b)
 verify(s)
 s.filters.query=value;s.page=0
 drawList(s)
}
function filter(value,b){
 const s=state(b)
 verify(s)
 if(!['days','filter','format'].includes(b.name))return
 s.filters[b.name]=value;s.page=0
 drawList(s)
}
async function exportSelection(v,b){
 const s=state(b)
 verify(s)
 s.data=offlineReport(s.inv)
 const rows=filtered(s)
 if(!rows.length)throw Error('Keine Belege in der Auswahl.')
 if(await api.saveFile({name:'Offline-Aufträge',format:'csv',data:offlineCSV(rows)}))toast('Auswertung gespeichert.')
}
async function proof(v,b){
 const s=state(b),original=receipt(s)
 const fields=offlineProofData(original)
 const equal=await call('offlineProof',fields)
 if(equal==null)return
 if(original!==receipt(s)||JSON.stringify(offlineProofData(original))!==JSON.stringify(fields))throw unavailable()
 recordProof(original,equal)
 await complete(s,equal?'Die gewählte Datei stimmt mit dem Kopierbeleg überein.':'')
 if(!equal)toast('Die gewählte Datei weicht vom Beleg ab. Dateiauswahl prüfen.','warn')
}
function note(v,b){
 const s=state(b),original=receipt(s)
 modal({title:'Notiz zur Kopie',subtitle:original.filename,icon:'pencil',width:530,cls:'of-dialog',
  body:field('Lokal gespeichert','<textarea name="note" autofocus maxlength="1200" rows="5">'+h(original.note)+'</textarea>',
   'Diese Notiz bleibt beim Beleg und wird beim CSV-Export ausgelassen.'),
  foot:confirmFoot('Speichern'),submit:async f=>{
   if(original!==receipt(s))throw unavailable()
   setCopyNote(original,f.get('note'))
   await complete(s,'Notiz gespeichert.')
  }})
}
async function link(id,b){
 const s=state(b),r=receipt(s),j=s.inv.jobs.find(j=>j.id===id)
 if(!j)return
 const signature=JSON.stringify([j.file,j.profile,j.start,j.state,j.device])
 const yes=await ask('Bestehenden Druck verknüpfen?',r.filename+' · '+date(j.start,true)+' · '+(j.deviceName||'Drucker unbekannt')+
  '. Verknüpfe nur denselben Druck. Es wird kein zusätzlicher Auftrag erzeugt und kein Filament gebucht.','Verknüpfen')
 if(!yes)return
 if(!s.inv.jobs.includes(j)||signature!==JSON.stringify([j.file,j.profile,j.start,j.state,j.device]))throw unavailable()
 linkOfflineJob(verify(s),s.id,id)
 await complete(s,'Druck verknüpft. Der Bestand bleibt unverändert.')
}
async function unlink(id,b){
 const s=state(b)
 if(!await ask('Verknüpfung aufheben?','Der Auftrag bleibt mit seinen Buchungen im Verlauf. Nur der Bezug zur Kopie wird entfernt.','Aufheben'))return
 unlinkOfflineJob(verify(s),s.id,id)
 await complete(s,'Verknüpfung aufgehoben.')
}
function showJob(id,b){
 const s=state(b)
 verify(s)
 if(!s.inv.jobs.some(j=>j.id===id))throw Error('Der Auftrag ist nicht mehr verfügbar.')
 const existing=$$('dialog[open] [data-journal-job]').find(node=>node.dataset.journalJob===id)
 if(existing){s.d.close();if(s.parent?.d.open)s.parent.d.close();return}
 call('jobDetail',id)
 // History can replace the detail with a spool or allocation dialog. Wait
 // for the last one to close before displaying the updated ledger.
 function after(){
  if(!s.d.open)return
  const opened=$$('dialog[open]').at(-1)
  if(opened&&opened!==s.d)opened.addEventListener('close',after,{once:true})
  else drawDetail(s)
 }
 after()
}
function enter(id,b){
 const s=state(b)
 const done=result=>complete(s,result.entries.length?'Druck und Verbrauch gespeichert.':'Druck gespeichert. Der Bestand bleibt unverändert.',result)
 if(id)return stockForm(verify(s),s.id,{job:id},done)
 printForm(verify(s),s.id,done)
}
export function registerOffline(){
 use({offline,recordOffline,ofCSV:exportSelection,ofProof:proof,ofNote:note,ofPrint:enter,ofComplete:enter,ofJob:showJob,ofLink:link,ofUnlink:unlink,
  ofRetry:(v,b)=>{const s=state(b);verify(s);return complete(s,'Änderungen gespeichert.')},
  ofAll:(v,b)=>{const s=state(b);verify(s);s.d.close();showList(s.inv)},
  ofDetail:(id,b)=>{const s=state(b);showDetail(verify(s),id,s)},
  ofReset:(v,b)=>{const s=state(b);s.filters=initial();s.page=0;drawList(s,true)},
  ofPage:(v,b)=>{const s=state(b);s.page+=+v;drawList(s)},
  ofIgnore:(v,b)=>{
   const s=state(b),active=!receipt(s).ignoredAt
   ignoreCopy(s.inv,s.id,active)
   return complete(s,active?'Kopie zurückgestellt. Du findest sie unter „Zurückgestellt“.':'Kopie wieder geöffnet.')
  },
  ofMedia:(v,b)=>{const s=state(b);s.d.close();return call('printMedia')}
 },{ofFilter:filter},{ofQuery:query})
 on('backup-restored',()=>{for(const d of $$('dialog.of-dialog[open]'))d.close()})
}
