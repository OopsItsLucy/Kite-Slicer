import {S,h,ic,act,btn,hint,use,modal,$,call,clamp,api,toast,err,clone} from './base.mjs'
import {plateSetup,copyPlateSupply} from './document.mjs'
import {bed,newPlate,copyModels,select,edit,checkPlate} from './document.mjs'
import {displayPrinter} from './sidebar.mjs'
import {navigate} from './shell.mjs'
import {MAX_PLATES} from '../core/plate-exchange.mjs'
import {journalRows} from '../core/journal.mjs'
import {receiptLookup} from '../core/print-records.mjs'
import {diagnosisCases,diagnosisRoutes,diagnosisChoice,diagnosisMatches,hasDiagnosis} from '../core/diagnosis-cases.mjs'
import {diagnosisPlan,diagnosisProject} from '../core/diagnosis-plan.mjs'
import {compareDiagnosis} from '../core/diagnosis-compare.mjs'
import {diagnosisCSV} from '../core/diagnosis-report.mjs'
import {diagnosisArt} from './diagnosis-art.mjs'
import {jobView,evidence,proposal,parameterName,settingLabel,colorEvidence} from './diagnosis-evidence.mjs'
import {inspectDiagnosis,candidateProcess} from './diagnosis-study.mjs'
import {resultsBody,resultsFoot,diagnosisLayer} from './diagnosis-results.mjs'

const dialogs=new WeakMap()
const dialog=b=>b?.closest?.('dialog.dx')
const state=b=>dialogs.get(dialog(b))
const latest=()=>S.preview?.external?S.preview:S.preview?.plate===S.plate?.id?S.preview:S.previews.get(S.plate?.id)
const tools=()=>S.preview?.external?S.preview.tools:S.tools
const initialSlot=()=>{
 const slot=clamp(S.slot||1,1,tools().length)
 const used=(latest()?.stats.used||[]).filter(i=>tools()[i])
 return used.length&&!used.includes(slot-1)?used[0]+1:slot
}
function current(st){
 if(st.serial!==S.serial||st.plate!==S.plate||st.external!==(S.preview?.external?S.preview:null))
  throw Error('Das Projekt wurde gewechselt oder geändert. Druckhilfe erneut öffnen.')
 const cached=latest()
 if(st.external)return {external:true,tools:st.external.tools,slot:st.slot,name:st.external.name,cached}
 const printer=S.profiles.machines?.find(t=>t.id===S.setup.preset)?.name||displayPrinter().replaceAll('_',' ')
 return {...diagnosisProject({meta:S.meta,setup:plateSetup(),printer,slot:st.slot,spools:S.inventory.spools,
  area:bed(),plate:S.plate}),cached,example:S.showcase}
}
function picker(st){
 const suggested=diagnosisMatches(st.record?.review?.issue)
 return '<div class="dx-grid">'+Object.entries(diagnosisCases).map(([id,c])=>
  '<button class="dx-card" type="button"'+act('dxKind',id)+'><span class="dx-art">'+diagnosisArt(id)+'</span>'+
  '<span class="dx-stack">'+(suggested.includes(id)?'<small>Im Drucktagebuch</small>':'')+'<b>'+h(c.title)+'</b><span>'+h(c.detail)+'</span></span></button>').join('')+'</div>'
}
function overview(st,ctx){
 const {kind,key}=st,c=diagnosisCases[kind],answer=diagnosisChoice(kind,key)
 if(answer)return '<div class="dx-question dx-picked"><div class="dx-art">'+diagnosisArt(kind)+'</div><div class="dx-stack grow"><small>'+h(c.title)+'</small><b>'+h(answer[1])+'</b></div>'+
  btn('dxKind','Ändern','','small ghost',kind)+'</div>'+evidence(ctx,st,S.profiles.materialLab)
 return '<div class="dx-question"><div class="dx-art">'+diagnosisArt(kind)+'</div><div class="grow"><small>'+h(c.title)+'</small><h3>'+h(c.question)+'</h3>'+
  '<p>Wähle die Beobachtung, die am besten passt.</p></div></div><div class="dx-answers">'+c.choices.map(([value,title,detail])=>
  '<button type="button"'+act('dxAnswer',value)+'><span class="dx-stack grow"><b>'+h(title)+'</b><span>'+h(detail)+'</span></span>'+ic('chevron-right')+'</button>').join('')+'</div>'
}
function show(st){
 const d=st.dialog,ctx=current(st)
 const main=$('.dialog-body',d),more=$('.dialog-foot',d)
 main.innerHTML=jobView(st,ctx)+(st.kind?overview(st,ctx):picker(st))
 more.innerHTML=(st.kind?btn('dxKind','Alle Fehlerbilder','arrow-left','ghost'):'')+'<span class="grow"></span>'+
  (st.key?btn('dxRead','Bahnen prüfen','scan-line','','','Die Ausgangslage auf der aktuellen Platte auswerten'):'')+btn('dismiss','Schließen')
 main.scrollTop=0
}
function diagnosis(value='',b){
 const jobId=typeof value==='string'&&value.startsWith('job@')?value.slice(4):null
 const record=jobId==null?null:journalRows(S.inventory,S.devices).find(r=>r.id===jobId)
 if(jobId!=null&&!record)throw Error('Dieser Druck ist nicht mehr im Verlauf.')
 const receipt=record?receiptLookup(S.inventory)(record.job):null
 const owner=jobId!=null?b?.closest?.('dialog'):null
 const st={record,receipt,owner,kind:hasDiagnosis(value)?value:'',key:'',slot:initialSlot(),values:{axis:'X'},
  serial:S.serial,plate:S.plate,external:S.preview?.external?S.preview:null}
 const d=modal({title:'Druckhilfe',subtitle:'Vom sichtbaren Fehler zum passenden Vergleich',icon:'scan-search',width:955,cls:'dx',foot:' '})
 st.dialog=d;dialogs.set(d,st)
 try{show(st)}catch(e){d.close();throw e}
}
function choose(kind,b){
 const s=state(b)
 s.kind=hasDiagnosis(kind)?kind:''
 s.key='';s.values={axis:'X'}
 show(s)
}
function answer(key,b){
 const s=state(b)
 if(!diagnosisChoice(s.kind,key))return
 s.key=key
 show(s)
}
function update(value,b){
 const s=state(b)
 if(!s||!['x','y','target','axis','level'].includes(b.name))return
 // A text field emits another change event on blur. Keep the existing button
 // under the pointer when the input event already validated the same value.
 if(s.values[b.name]===value)return
 s.values[b.name]=value
 $('.dx-live',s.dialog).innerHTML=proposal(current(s),s)
}
function leave(st){
 if(st.details?.open)st.details.close()
 if(st.dialog.open)st.dialog.close()
 if(st.owner?.open)st.owner.close()
}
function route(op,id,b){
 const st=state(b)
 if(!st?.key||st.external)return
 current(st)
 if(S.working)throw Error('Vor dem Wechsel die laufende Berechnung abschließen.')
 const action=diagnosisRoutes[st.key]
 if(!action)return
 const destination=op==='trial'&&id===action[2]?'trialForSlot':op==='lab'&&['flow','bridge','purge'].includes(id)?'labForSlot':
  op==='overhang'&&st.kind==='overhang'?'studyOverhang':op==='past'?'labRecord':''
 if(destination){
  leave(st)
  if(destination==='studyOverhang')return call(destination)
  if(destination==='labRecord')return call(destination,id)
  return call(destination,id,st.slot)
 }
}

async function inspect(compare,b){
 const st=state(b),ctx=current(st)
 if(!st?.key||S.working||st.details?.open)return
 let result
 try{result=await inspectDiagnosis(ctx,st,compare)}catch(e){
  if(!/(?:Abgebrochen|Cancelled)$/i.test(err(e)))modal({title:'Prüfung nicht abgeschlossen',icon:'triangle-alert',
   body:hint(err(e),'triangle-alert','warn')+'<p class="copy mt">Es wurde keine Platte hinzugefügt. Das Projekt bleibt erhalten.</p>',foot:btn('dismiss','Zurück')})
  return
 }
 if(!st.dialog.open)return
 current(st)
 const n=result.proof?.spot||result.before.spot||1
 const d=modal({title:compare?'Schichtvergleich':'Bahnen prüfen',icon:'scan-search',
  subtitle:diagnosisCases[st.kind].title+' · '+result.source.type,width:875,cls:'dx dx-result',
  body:resultsBody(ctx,result,n),foot:resultsFoot(result),onClose:()=>{st.details=null;st.result=null}})
 st.result=result;st.details=d;st.layer=n
 dialogs.set(d,st)
}
function move(st,n){
 if(!st?.result)return
 st.layer=clamp(Math.round(Number(n)||1),1,st.result.before.layers)
 diagnosisLayer(st.details,st.result,st.layer)
}
function direction(value,b){
 const st=state(b)
 if(!st?.result||st.external||st.key!=='tint'||S.working)return
 current(st)
 const change=st.result.before.changes?.find(e=>e.from+'@'+e.to===value)
 if(change?.target==null)return
 leave(st)
 return call('labForSlot','purge',change.from,change.to)
}
async function jump(v,b){
 const st=state(b)
 if(!st?.result)return
 current(st)
 if(S.working)throw Error('Vor dem Wechsel die laufende Berechnung abschließen.')
 const index=st.layer-1
 const expected=st.result.before.series[index]
 leave(st)
 if(S.view!=='preview')await call('preview')
 if(S.view!=='preview'||!S.preview?.layers[index]||Math.abs(S.preview.layers[index].z-expected.z)>.001)
  throw Error('Die Schicht ist in der aktuellen Vorschau nicht mehr vorhanden.')
 call('stopPreview')
 call('seekLayer',index)
}
async function copy(v,b){
 const st=state(b),result=st?.result
 if(!result?.proof?.proven||!result.plan||st.external)return
 if(S.working)throw Error('Vor dem Wechsel die laufende Berechnung abschließen.')
 const ctx=current(st)
 const p=diagnosisPlan(ctx,st.kind,st.key,st.values)
 if(JSON.stringify(p)!==JSON.stringify(result.plan)||!compareDiagnosis(p,result.before,result.after).proven)
  throw Error('Die Einstellung hat sich geändert. Vergleich erneut berechnen.')
 if(S.plates.length>=MAX_PLATES)throw Error('Höchstens '+MAX_PLATES+' Platten pro Projekt.')
 const source=S.plate
 const name=parameterName(p)+' · '+settingLabel(p,'after')
 const dest=newPlate((source.name.slice(0,55)+' · '+name).slice(0,100))
 copyPlateSupply(dest,source)
 dest.processProfile=candidateProcess(source,p)
 dest.events=clone(source.events)
 dest.tower=clone(source.tower)
 dest.note=source.note
 dest.models=copyModels(source.models,true)
 const block=checkPlate(dest).find(x=>x.level==='block')
 if(block)throw Error(block.text)
 leave(st)
 await navigate('prepare')
 current(st)
 edit('Druckhilfe · '+name,()=>{
  S.plates.push(dest);S.current=S.plates.length-1
  S.tool='select';S.showcase=false;S.analysis=false
  select([],false)
 },'plates')
 S.renderer.view('focus')
 toast('Vergleichsplatte angelegt. Die ursprüngliche Platte bleibt erhalten.')
}
async function save(v,b){
 const result=state(b)?.result
 if(result&&await api.saveFile({name:'Druckhilfe – '+diagnosisCases[result.input.kind].title,format:'csv',data:diagnosisCSV(result)}))
  toast('Bahnauswertung gespeichert.')
}
export function registerDiagnosis(){
 use({diagnosis,dxKind:choose,dxAnswer:answer,dxRead:(v,b)=>inspect(false,b),dxCompare:(v,b)=>inspect(true,b),
  dxTrial:(v,b)=>route('trial',v,b),dxLab:(v,b)=>route('lab',v,b),dxOverhang:(v,b)=>route('overhang',v,b),dxPast:(v,b)=>route('past',v,b),
  dxCopy:copy,dxJump:jump,dxCSV:save,dxStep:(v,b)=>move(state(b),state(b).layer+ +v),dxSpot:(v,b)=>move(state(b),state(b).result.proof.spot),
  dxDirection:direction,dxFirst:(v,b)=>{
   const st=state(b)
   move(st,v)
   $('.dx-series',st.details)?.scrollIntoView({block:'nearest'})
  },dxPage:(v,b)=>{
   const st=state(b)
   $('.dx-directions',st.details).innerHTML=colorEvidence(current(st),st.result,+v)
  }
 },{
  dxSlot:(value,b)=>{
   const s=state(b)
   if(!s||!tools()[+value-1])return
   s.slot=+value;s.values={axis:'X'}
   show(s)
  },dxLayerNumber:(v,b)=>move(state(b),v),dxDim:update
 },{dxDim:update,dxLayer:(v,b)=>move(state(b),v)})
}
