import {S,h,ic,chip,field,uid,modal,confirmFoot,hint,date,time,$} from './base.mjs'
import {localStamp,readStamp,stampChoices,offsetLabel,careKinds,dayLabel} from '../core/material-book.mjs'
import {reviewCare,applyCare,reviewCorrection,cancelCare} from '../core/storage-care-actions.mjs'
import {eventSummary,packagingNames} from '../core/storage-care.mjs'
import {plural,stack,identity,rollMark,methodIcon,selectedPlace,units} from './material-book-view.mjs'
import {consent,input,number,inline,select,chooseRows} from './material-book-forms.mjs'

const kinds=[['air','Luftmessung'],['check','Sichtprüfung'],['dry','Abgeschlossene Trocknung'],['move','Ortswechsel'],
 ['open','Öffnung'],['seal','Originalverpackung bestätigen']]
const careValues=kind=>{
 if(kind==='air')return inline(number('rh','Relative Luftfeuchte',null,'% rF',true)+number('ambient','Lufttemperatur',null,'°C'))+
  '<small>Miss die Luft am Lagerort. Ein Messwert gilt nur für die gewählten Spulen am selben Ort. Der Wassergehalt im Filament bleibt unbekannt.</small>'
 if(kind==='check')return select('outcome','Ergebnis',[['','Ergebnis wählen'],['ok','Unauffällig'],['attention','Auffällig · erneut prüfen']],'','required')+
  '<small>Eine unauffällige Sichtprüfung schließt frühere Prüfhinweise zu Trocknungszyklen ab. Ein auffälliger Luftmesswert bleibt bis zur nächsten Messung sichtbar.</small>'
 if(kind==='dry')return inline(number('minutes','Tatsächliche Dauer',null,'min',true,true)+number('temperature','Erfasste Temperatur',null,'°C'))+
  '<small data-cycle aria-live="polite"></small>'+inline(number('beforeRH','Luft vor dem Zyklus',null,'% rF')+number('afterRH','Luft nach dem Zyklus',null,'% rF'))+
  '<small>Nur bereits beendete Vorgänge eintragen. Lass unbekannte Temperaturen frei. Die beiden Luftwerte werden separat vom Lagerort protokolliert. Es wird kein Gerät bedient.</small>'
 if(kind==='move')return input('destination','Neuer Lagerort','',90,'required placeholder="Box oder Regal"')+
  '<small>Der aktuelle Ort der gewählten Rollen wird geändert. Frühere Messungen bleiben im Protokoll und gelten nicht für den neuen Ort.</small>'
 if(kind==='open')return hint('Trage den tatsächlichen Zeitpunkt des Öffnens ein. Ein unbekanntes Datum bleibt besser offen. Die Restmenge ändert sich nicht.')
 return hint('Bestätige nur Rollen, deren Originalverpackung du geprüft hast. Ein volles Nenngewicht allein belegt den Zustand nicht.')
}
const showDate=(field,v)=>v?(field==='location'?v:dayLabel(v)):'–'
const changeLabel=c=>c?({opened:'Geöffnet',dried:'Getrocknet',location:'Ort'}[c.field]+' · '+showDate(c.field,c.before)+' → '+showDate(c.field,c.after)):''
const options=()=>({devices:S.devices})
function roundReview(s,parent,request){
 const v=reviewCare(s.ensure(),request,options()),e=v.rows[0].event
 const list=v.rows.map(row=>{
  const change=changeLabel(row.event.change)
  const detail=[row.code,row.event.location,change].filter(Boolean).join(' · ')
  return '<div class="mb-review-item">'+identity(chip(row.color),row.name,detail)+
   (row.warnings.length?'<small class="mb-flag">'+h(row.warnings.join(' '))+'</small>':'')+'</div>'
 }).join('')
 let summary=eventSummary(e)
 if(e.kind==='move')summary='Neuer Ort · '+e.change.after
 let extra=''
 if(e.kind==='dry'){
  extra=stack('Beginn · '+date(e.at-60000*e.minutes,true),'Luft vor und nach dem Zyklus · '+units(e.beforeRH,'% rF')+' → '+units(e.afterRH,'% rF'))
 }
 const body='<div class="line mb-info">'+identity(ic(methodIcon[e.kind],20),summary,date(e.at,true)+' · '+offsetLabel(e.at))+extra+'</div>'+
  (e.note||e.source?stack(e.source||'Notiz',e.note):'')+
  '<div class="mb-scroll mb-review">'+list+'</div>'+
  '<small>'+h(v.changes?plural(v.changes,'Spuleneintrag wird','Spuleneinträge werden')+' aktualisiert. Der Bestand bleibt unverändert.':
   'Die Mengen, Kosten und Gerätezuordnungen bleiben unverändert.')+'</small>'+
  (v.alerts?consent('alerts','Ich habe die Hinweise geprüft und möchte die Abweichungen dokumentieren.'):'')+
  consent('actual','Die Angaben treffen auf die angezeigten Rollen zu.')
 modal({title:'Eintrag prüfen',subtitle:careKinds[e.kind]+' · '+plural(v.rows.length,'Spule','Spulen'),width:735,cls:'mb-dialog',
  icon:'clipboard-check',body,foot:confirmFoot('Protokollieren','check'),submit:async(f,d)=>{
   const events=applyCare(s.ensure(),v,{actual:f.has('actual'),alerts:f.has('alerts')},options())
   d.close('ok');parent.close()
   await s.finish(plural(events.length,'Eintrag','Einträge')+' gespeichert.',null,true)
  }})
}
export function careForm(s,choice='air'){
 const [kind,spool]=String(choice||'air').split('@')
 if(!kinds.some(([k])=>k===kind))throw Error('Art des Eintrags prüfen.')
 const row=spool?s.index.byId.get(spool):null
 if(spool&&!row?.active)throw Error('Eine aktive Spule mit Restbestand wählen.')
 const candidates=s.index.rows.filter(v=>v.active)
 if(!candidates.length)throw Error('Zuerst eine Spule im Filamentlager erfassen.')
 const key=uid()
 const currentPlace=selectedPlace(s.filters.care)
 const places=[['','Alle Lagerorte'],...Array.from(s.index.locations.keys()).sort((a,b)=>a.localeCompare(b,'de')).map(loc=>['at:'+loc,loc||'Ohne Lagerort'])]
 const scope=!row&&s.tab==='care'&&currentPlace!=null?'at:'+currentPlace:''
 const single=row?'<div class="line mb-info">'+rollMark(row.s)+stack(row.location||'Ohne Lagerort',packagingNames[row.state])+'</div>':''
 const picker=row?'':'<section class="mb-section"><h3>Betroffene Spulen</h3><div class="mb-picker"></div></section>'
 const now=Math.floor(Date.now()/1000)*1000
 const body=single+inline(select('kind','Eintrag',kinds,kind)+field('Zeitpunkt','<input type="datetime-local" name="at" step="1" value="'+localStamp(now)+'" required>'))+
  '<div class="mb-timezone" hidden></div>'+
  '<div class="mb-entry-fields"></div>'+picker+inline(input('source','Quelle oder Messgerät','',120)+field('Notiz','<textarea name="note" rows="2" maxlength="600"></textarea>'))+
  '<small>Der Vergleich verwendet die zum Zeitpunkt des Eintrags hinterlegten Werte der zugeordneten Sorten. Das gilt auch bei Nachträgen.</small>'
 let picked
 const d=modal({title:row?'Pflegeeintrag ergänzen':'Gemeinsamer Eintrag',subtitle:row?row.s.name:'Für eine oder mehrere Spulen',
  icon:methodIcon[kind],width:760,cls:'mb-dialog mb-round',body,foot:confirmFoot('Weiter zur Prüfung','arrow-right'),submit:f=>{
   const values=Object.fromEntries(f)
   const request={...values,key,kind:values.kind,at:readStamp(values.at,values.offset),spools:row?[row.s.id]:picked()}
   roundReview(s,d,request)
   return false
  }})
 const get=k=>$('[name='+k+']',d),area=$('.mb-entry-fields',d)
 const timezone=$('.mb-timezone',d)
 let showDuration=()=>{}
 function showTime(){
  const choices=stampChoices(get('at').value)
  timezone.hidden=choices.length<2
  timezone.innerHTML=timezone.hidden?'':select('offset','Diese Uhrzeit kommt zweimal vor',
   [['','Ortszeit wählen'],...choices.map((t,i)=>[t,(i?'Spätere Uhrzeit':'Frühere Uhrzeit')+' · '+offsetLabel(t)])],now,'required')
  if(!timezone.hidden)get('offset').onchange=showDuration
  showDuration()
 }
 function update(){
  const k=get('kind').value
  picked?.refresh()
  area.innerHTML=careValues(k)
  get('at').closest('label').querySelector('span').textContent=k==='dry'?'Ende des Zyklus':'Zeitpunkt'
  if(k==='dry'){
   showDuration=()=>{
    const el=$('[data-cycle]',d),m=+get('minutes').value
    try{
     if(!(m>0&&Number.isInteger(m)&&m<=525600))throw Error()
     const start=readStamp(get('at').value,get('offset')?.value)-m*60000
     el.textContent=time(m*60)+' · Beginn '+date(start,true)+' · '+offsetLabel(start)
    }catch{el.textContent='Gesamtdauer in Minuten eingeben.'}
   }
   get('minutes').oninput=showDuration
  }else showDuration=()=>{}
  if(get('offset'))get('offset').onchange=showDuration
  showDuration()
 }
 if(!row){
  const rows=candidates.map(v=>({s:v.s,group:'at:'+v.location,detail:packagingNames[v.state]}))
  const reason=selection=>get('kind').value==='air'&&selection.length>1&&
   (selection[0].group==='at:'||selection.some(v=>v.group!==selection[0].group))?
   'Wähle für eine gemeinsame Luftmessung zuerst einen Lagerort oder markiere einzelne Spulen am selben Ort.':''
  picked=chooseRows($('.mb-picker',d),{rows,groups:places,current:scope,exclusive:true,reason})
 }
 get('kind').onchange=update
 get('at').oninput=showTime
 showTime()
 update()
}
export function correctionForm(s,id){
 const review=reviewCorrection(s.ensure(),id,options()),e=review.event
 const advice=review.delta?changeLabel(review.delta):'Die gespeicherten Spulendaten bleiben unverändert.'
 const body=identity(ic(methodIcon[e.kind],20),eventSummary(e),date(e.at,true))+hint(advice,'undo-2')+
  '<p>Der ursprüngliche Eintrag bleibt mit deinem Grund im Protokoll und wird bei der Auswertung übersprungen. Diese Änderung gilt nur für die angezeigte Rolle.</p>'+
  field('Grund der Berichtigung','<textarea rows="3" maxlength="240" name="reason" required autofocus></textarea>')+
  consent('actual','Diesen Eintrag bei der Auswertung ausschließen.')
 modal({title:'Eintrag berichtigen',subtitle:review.name+' · '+careKinds[e.kind],width:580,cls:'mb-dialog',body,icon:'undo-2',
  foot:confirmFoot('Berichtigung speichern','check'),submit:async(f,d)=>{
   if(!f.has('actual'))throw Error('Berichtigung bestätigen.')
   cancelCare(s.ensure(),review,f.get('reason'),options())
   d.close('ok')
   await s.finish('Berichtigung gespeichert.',null,true)
  }})
}
