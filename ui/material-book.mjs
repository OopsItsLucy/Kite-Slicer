import {lx,numberLocale,uiLanguage} from './language.mjs'
import {S,api,$,$$,btn,hint,modal,ask,call,use,on,toast,saveSoon,err} from './base.mjs'
import {normalize} from '../core/ledger.mjs'
import {product,archiveTemplate,templateName} from '../core/material-book.mjs'
import {careIndex} from '../core/storage-care.mjs'
import {gradeCSV,careCSV,careLogCSV} from '../core/material-book-report.mjs'
import {nav,toolbar,selectedRows,listing,refreshLocations} from './material-book-view.mjs'
import {gradeDetail,spoolDetail,eventDetail} from './material-book-detail.mjs'
import {templateEditor,chooseSeed,linkMany,assignOne,removeLink,orderSeries} from './material-book-forms.mjs'
import {careForm,correctionForm} from './storage-care-form.mjs'

const dialogs=new WeakMap(),pending=new WeakSet()
const defaults=()=>({query:'',filter:'',place:'',period:0,template:'',spool:''})
const screens={grade:gradeDetail,spool:spoolDetail,event:eventDetail}
const freshState=()=>Error(lx('Der lokale Bestand hat sich geändert. Materialbuch erneut öffnen.'))
const owner=b=>{
 const s=dialogs.get(b?.closest('dialog'))
 if(!s)throw freshState()
 s.ensure()
 return s
}
export function storageCareCount(){
 if(!S.inventory?.materialBook||!Array.isArray(S.inventory.spools)||!Array.isArray(S.inventory.entries))return 0
 try{return careIndex(S.inventory).totals.due}catch{return 0}
}
function renew(s){
 s.index=careIndex(s.ensure(),Date.now(),uiLanguage())
 refreshLocations(s)
}
function position(s){
 const body=$('.dialog-body',s.d)
 return {view:s.view,id:s.id,tab:s.tab,page:s.page,filters:structuredClone(s.filters),scroll:body.scrollTop}
}
function step(s,to,save=true){
 if(save){
  if(s.stack.length===30)s.stack.shift()
  s.stack.push(position(s))
 }
 Object.assign(s,to)
 render(s,to.scroll||0)
}
function go(s,view,id){
 if(view===s.view&&id===s.id)return render(s)
 step(s,{view,id})
}
function list(s,tab,filter={},remember=true){
 s.ensure()
 const filters=structuredClone(s.filters)
 filters[tab]={...defaults(),...filter}
 step(s,{view:'list',tab,filters,page:0,id:''},remember)
}
function redrawList(s,top=false){
 const pane=$('.mb-results',s.d)
 if(!pane)return
 const {html,disabled}=listing(s)
 pane.innerHTML=html
 $('[data-a=mbCSV]',s.d).disabled=disabled
 if(top)$('.dialog-body',s.d).scrollTop=0
}
function render(s,scroll=0){
 if(!s.d.open||S.inventory!==s.inv)return
 let screen
 if(s.view==='list'){
  const initial=s.tab==='grades'&&!s.index.grades.length
  const subtitle=s.tab==='care'?lx('Fällige Sichtprüfungen, Luftmessungen und Spulenstatus'):
   s.tab==='log'?lx('Eigene Beobachtungen und abgeschlossene Vorgänge'):lx('Sorten und Herstellerangaben für deine Spulen')
  screen={title:lx('Materialbuch'),subtitle,body:nav(s)+(initial?'':toolbar(s))+'<div class="mb-results"></div>',
   foot:btn('mbCSV',lx('Auswahl als CSV'),'download','small','',lx('Ohne Namen, Notizen, Adressen, Artikelnummern und interne Kennungen'))}
 }else screen=screens[s.view](s,s.id)
 const message=pending.has(s.inv)?'<div class="line mb-info">'+hint(lx('Noch nicht gespeichert. Bitte die Änderung nicht erneut eintragen.'),'triangle-alert','warn')+
  btn('mbRetry',lx('Speichern wiederholen'),'save','small')+'</div>':''
 const body=$('.dialog-body',s.d)
 $('.dialog-head h2',s.d).textContent=screen.title
 $('.dialog-head p',s.d).textContent=screen.subtitle
 body.innerHTML=message+screen.body
 const back=s.stack.length?btn('mbBack',lx('Zurück'),'arrow-left','ghost'):s.view!=='list'?btn('mbHome',lx('Übersicht'),'arrow-left','ghost'):btn('dismiss',lx('Schließen'))
 $('.dialog-foot',s.d).innerHTML=back+'<span class="grow"></span>'+screen.foot
 if(s.view==='list')redrawList(s)
 body.scrollTop=scroll
}
async function finish(s,message,to,stock){
 const position=$('.dialog-body',s.d).scrollTop
 const inv=s.ensure()
 try{
  await saveSoon(true)
  pending.delete(inv)
 }catch(e){
  pending.add(inv)
  toast((lx('Änderung im Programm vorhanden. Speichern erneut versuchen.')+' ')+err(e),'error')
 }
 if(S.inventory!==inv)return
 if(S.view==='filaments'){
  const page=$('#page'),scroll=page.scrollTop
  call('filaments');page.scrollTop=scroll
 }else if(stock&&S.view==='devices'&&S.currentDevice?.type==='storage')call('refreshDevice')
 if(s.d.open){
  renew(s)
  if(to&&(to.view!==s.view||to.id!==s.id))step(s,to)
  else render(s,position)
 }
 if(!pending.has(inv)&&message)toast(message)
}

function openBook(tab,spool,b){
 const inv=normalize(S.inventory)
 const index=careIndex(inv,Date.now(),uiLanguage())
 const focus=typeof spool==='string'&&spool?index.byId.get(spool):null
 if(spool&&typeof spool==='string'&&!focus)throw Error(lx('Diese Spule fehlt im Bestand.'))
 const source=b?.closest?.('dialog')
 if(source&&$('.ledger-row',source)&&!$('input[name],textarea[name]',source))source.close()
 const existing=$('dialog.mb-root[open]')
 const grade=tab==='grades'&&focus?.t
 const view=grade?'grade':focus?'spool':'list',id=grade?.id||focus?.s.id||''
 if(existing){
  const s=dialogs.get(existing)
  if(!s||$$('dialog[open]').at(-1)!==existing)throw Error(lx('Schließe zunächst den geöffneten Dialog.'))
  renew(s)
  if(id)go(s,view,id)
  else list(s,tab)
  return s
 }
 const d=modal({title:lx('Materialbuch'),subtitle:lx('Spulen und Lagerorte'),icon:'book-open',width:1060,cls:'mb-dialog mb-root',body:'',foot:' '})
 const s={inv,index,d,view,id,tab,page:0,stack:[],filters:{grades:defaults(),care:defaults(),log:defaults()},
  ensure:()=>{if(!d.open||S.inventory!==inv)throw freshState();return inv},
  finish:(message,to=null,stock=false)=>finish(s,message,to,stock)}
 dialogs.set(d,s)
 refreshLocations(s)
 render(s)
 return s
}
async function archive(s,id){
 const t=product(s.index.book,id)
 const question=t.archived?lx('Sorte wieder aktivieren?'):lx('Sorte archivieren?')
 const info=t.archived?lx('Die Vorlage ist wieder für neue Rollen verfügbar.'):lx('Bestehende Zuordnungen, Lagerregeln und Protokolle bleiben erhalten. Die Vorlage lässt sich später wieder aktivieren.')
 if(!await ask(question,templateName(t)+' · '+info,t.archived?lx('Aktivieren'):lx('Archivieren')))return
 archiveTemplate(s.ensure(),t,!t.archived)
 await s.finish(t.archived?lx('Sorte aktiviert.'):lx('Sorte archiviert.'))
}
async function exportChoice(s){
 renew(s)
 const rows=selectedRows(s)
 if(!rows.length)throw Error(lx('Keine Treffer zum Exportieren.'))
 const [name,fn]={grades:[lx('Sorten'),gradeCSV],care:[lx('Lagerpflege'),careCSV],log:[lx('Pflegeprotokoll'),careLogCSV]}[s.tab]
 const approved=await ask(lx('Gefilterte Auswahl exportieren?'),fmtCount(rows.length)+(' '+lx('Zeilen auf allen Seiten. Namen, Notizen, Chargen und Lagerorte werden ausgelassen. Nummern gelten nur innerhalb dieser Datei. Zeitpunkte und Mengen können Rückschlüsse auf die Nutzung erlauben.')),lx('Als CSV speichern'))
 if(!approved)return
 s.ensure()
 if(await api.saveFile({name:'Kite Slicer – '+name,format:'csv',data:fn(rows)}))toast(lx('CSV gespeichert.'))
}
const fmtCount=n=>n.toLocaleString(numberLocale())
function showStock(s,id){
 call('spoolDetail',id)
 function after(){
  if(!s.d.open||S.inventory!==s.inv)return
  const current=$$('dialog[open]').at(-1)
  if(current&&current!==s.d)current.addEventListener('close',after,{once:true})
  else{renew(s);render(s)}
 }
 after()
}
export function registerMaterialBook(){
 const run=fn=>(id,b)=>fn(owner(b),id)
 const filter=(value,b)=>{
  const s=owner(b),f=s.filters[s.tab]
  if(b.dataset.f==='mbQuery')f.query=value
  else if(['filter','place','period'].includes(b.name))f[b.name]=value
  s.page=0
  redrawList(s)
 }
 use({
  materialBook:(id,b)=>openBook('grades',id,b),
  storageCare:(id,b)=>openBook('care',id,b),
  storageRound:(id,b)=>{
   const s=openBook('care',id,b)
   if(s.index.totals.count)careForm(s,'air'+(id?'@'+id:''))
  },
  mbTab:run((s,tab)=>{renew(s);list(s,tab,{},s.view!=='list')}),
  mbHome:run(s=>list(s,s.tab,{},false)),
  mbBack:run(s=>{renew(s);step(s,s.stack.pop(),false)}),
  mbNext:run((s,n)=>{s.page+=+n;redrawList(s,true)}),
  mbReset:run(s=>list(s,s.tab,{},false)),
  mbUnlinked:run(s=>list(s,'care',{filter:'unlinked'})),
  mbMembers:run((s,id)=>list(s,'care',{template:id})),
  mbRecords:run((s,id)=>list(s,'log',{template:id,filter:'all'})),
  mbSpoolLog:run((s,id)=>list(s,'log',{spool:id,filter:'all'})),
  mbGrade:run((s,id)=>go(s,'grade',id)),
  mbSpool:run((s,id)=>go(s,'spool',id)),
  mbEvent:run((s,id)=>go(s,'event',id)),
  mbNew:run(s=>templateEditor(s)),
  mbFrom:run((s,id)=>id?templateEditor(s,{spool:id}):chooseSeed(s)),
  mbEdit:run((s,id)=>templateEditor(s,{id})),
  mbClone:run((s,id)=>templateEditor(s,{duplicate:id})),
  mbArchive:run(archive),mbExisting:run(linkMany),mbAssign:run(assignOne),mbUnbind:run(removeLink),
  mbCreate:run(orderSeries),mbRound:run(careForm),mbCancel:run(correctionForm),mbCSV:run(exportChoice),
  mbRetry:run(s=>s.finish(lx('Änderungen gespeichert.'))),mbStock:run(showStock),
  mbLab:run((s,id)=>{s.d.close();return call('materialLab',id)})
 },{mbFilter:filter},{mbQuery:filter})
 on('backup-restored',()=>{for(const d of $$('dialog.mb-dialog[open]'))d.close()})
}
