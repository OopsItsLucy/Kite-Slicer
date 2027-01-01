import {lx,uiLanguage,numberLocale,isEnglish} from './language.mjs'
import {S,h,ic,chip,field,uid,modal,confirmFoot,hint,date,time,$} from './base.mjs'
import {localStamp,readStamp,stampChoices,offsetLabel,careKinds,dayLabel} from '../core/material-book.mjs'
import {reviewCare,applyCare,reviewCorrection,cancelCare} from '../core/storage-care-actions.mjs'
import {eventSummary,eventNotes,packagingNames} from '../core/storage-care.mjs'
import {plural,stack,identity,rollMark,methodIcon,selectedPlace,units} from './material-book-view.mjs'
import {consent,input,number,inline,select,chooseRows} from './material-book-forms.mjs'

function warningText(row){
 if(!isEnglish())return row.warnings.join(' ')
 const notes=eventNotes(row.event,'en')
 return [...notes,...row.warnings.slice(notes.length).map(s=>s==='Zuordnung prüfen. Für diesen Eintrag gelten keine Sortengrenzen.'?
   'Check the product link. No product limits apply to this entry.':s)].join(' ')
}
const kinds=[['air','Luftmessung'],['check','Sichtprüfung'],['dry','Abgeschlossene Trocknung'],['move','Ortswechsel'],
 ['open','Öffnung'],['seal','Originalverpackung bestätigen']]
const careValues=kind=>{
 if(kind==='air')return inline(number('rh',lx('Relative Luftfeuchte'),null,lx('% rF'),true)+number('ambient',lx('Lufttemperatur'),null,'°C'))+
  ('<small>'+lx('Miss die Luft am Lagerort. Ein Messwert gilt nur für die gewählten Spulen am selben Ort. Der Wassergehalt im Filament bleibt unbekannt.')+'</small>')
 if(kind==='check')return select('outcome',lx('Ergebnis'),[['',lx('Ergebnis wählen')],['ok',lx('Unauffällig')],['attention',lx('Auffällig · erneut prüfen')]],'','required')+
  ('<small>'+lx('Eine unauffällige Sichtprüfung schließt frühere Prüfhinweise zu Trocknungszyklen ab. Ein auffälliger Luftmesswert bleibt bis zur nächsten Messung sichtbar.')+'</small>')
 if(kind==='dry')return inline(number('minutes',lx('Tatsächliche Dauer'),null,'min',true,true)+number('temperature',lx('Erfasste Temperatur'),null,'°C'))+
  '<small data-cycle aria-live="polite"></small>'+inline(number('beforeRH',lx('Luft vor dem Zyklus'),null,lx('% rF'))+number('afterRH',lx('Luft nach dem Zyklus'),null,lx('% rF')))+
  ('<small>'+lx('Nur bereits beendete Vorgänge eintragen. Lass unbekannte Temperaturen frei. Die beiden Luftwerte werden separat vom Lagerort protokolliert. Es wird kein Gerät bedient.')+'</small>')
 if(kind==='move')return input('destination',lx('Neuer Lagerort'),'',90,'required placeholder="Box oder Regal"')+
  ('<small>'+lx('Der aktuelle Ort der gewählten Rollen wird geändert. Frühere Messungen bleiben im Protokoll und gelten nicht für den neuen Ort.')+'</small>')
 if(kind==='open')return hint(lx('Trage den tatsächlichen Zeitpunkt des Öffnens ein. Ein unbekanntes Datum bleibt besser offen. Die Restmenge ändert sich nicht.'))
 return hint(lx('Bestätige nur Rollen, deren Originalverpackung du geprüft hast. Ein volles Nenngewicht allein belegt den Zustand nicht.'))
}
const showDate=(field,v)=>v?(field==='location'?v:dayLabel(v)):'–'
const changeLabel=c=>c?({opened:lx('Geöffnet'),dried:lx('Getrocknet'),location:lx('Ort')}[c.field]+' · '+showDate(c.field,c.before)+' → '+showDate(c.field,c.after)):''
const options=()=>({devices:S.devices})
function roundReview(s,parent,request){
 const v=reviewCare(s.ensure(),request,options()),e=v.rows[0].event
 const list=v.rows.map(row=>{
  const change=changeLabel(row.event.change)
  const detail=[row.code,row.event.location,change].filter(Boolean).join(' · ')
  return '<div class="mb-review-item">'+identity(chip(row.color),row.name,detail)+
   (row.warnings.length?'<small class="mb-flag">'+h(warningText(row))+'</small>':'')+'</div>'
 }).join('')
 let summary=eventSummary(e,uiLanguage())
 if(e.kind==='move')summary=(lx('Neuer Ort ·')+' ')+e.change.after
 let extra=''
 if(e.kind==='dry'){
  extra=stack((lx('Beginn ·')+' ')+date(e.at-60000*e.minutes,true),(lx('Luft vor und nach dem Zyklus ·')+' ')+units(e.beforeRH,lx('% rF'))+' → '+units(e.afterRH,lx('% rF')))
 }
 const body='<div class="line mb-info">'+identity(ic(methodIcon[e.kind],20),summary,date(e.at,true)+' · '+offsetLabel(e.at))+extra+'</div>'+
  (e.note||e.source?stack(e.source||lx('Notiz'),e.note):'')+
  '<div class="mb-scroll mb-review">'+list+'</div>'+
  '<small>'+h(v.changes?plural(v.changes,lx('Spuleneintrag wird'),lx('Spuleneinträge werden'))+(' '+lx('aktualisiert. Der Bestand bleibt unverändert.')):
   lx('Die Mengen, Kosten und Gerätezuordnungen bleiben unverändert.'))+'</small>'+
  (v.alerts?consent('alerts',lx('Ich habe die Hinweise geprüft und möchte die Abweichungen dokumentieren.')):'')+
  consent('actual',lx('Die Angaben treffen auf die angezeigten Rollen zu.'))
 modal({title:lx('Eintrag prüfen'),subtitle:lx(careKinds[e.kind])+' · '+plural(v.rows.length,lx('Spule'),lx('Spulen')),width:735,cls:'mb-dialog',
  icon:'clipboard-check',body,foot:confirmFoot(lx('Protokollieren'),'check'),submit:async(f,d)=>{
   const events=applyCare(s.ensure(),v,{actual:f.has('actual'),alerts:f.has('alerts')},options())
   d.close('ok');parent.close()
   await s.finish(plural(events.length,lx('Eintrag'),lx('Einträge'))+' gespeichert.',null,true)
  }})
}
export function careForm(s,choice='air'){
 const [kind,spool]=String(choice||'air').split('@')
 if(!kinds.some(([k])=>k===kind))throw Error(lx('Art des Eintrags prüfen.'))
 const row=spool?s.index.byId.get(spool):null
 if(spool&&!row?.active)throw Error(lx('Eine aktive Spule mit Restbestand wählen.'))
 const candidates=s.index.rows.filter(v=>v.active)
 if(!candidates.length)throw Error(lx('Zuerst eine Spule im Filamentlager erfassen.'))
 const key=uid()
 const currentPlace=selectedPlace(s.filters.care)
 const places=[['',lx('Alle Lagerorte')],...Array.from(s.index.locations.keys()).sort((a,b)=>a.localeCompare(b,numberLocale())).map(loc=>['at:'+loc,loc||lx('Ohne Lagerort')])]
 const scope=!row&&s.tab==='care'&&currentPlace!=null?'at:'+currentPlace:''
 const single=row?'<div class="line mb-info">'+rollMark(row.s)+stack(row.location||lx('Ohne Lagerort'),lx(packagingNames[row.state]))+'</div>':''
 const picker=row?'':('<section class="mb-section"><h3>'+lx('Betroffene Spulen')+'</h3><div class="mb-picker"></div></section>')
 const now=Math.floor(Date.now()/1000)*1000
 const body=single+inline(select('kind',lx('Eintrag'),kinds.map(([key,title])=>[key,lx(title)]),kind)+field(lx('Zeitpunkt'),'<input type="datetime-local" name="at" step="1" value="'+localStamp(now)+'" required>'))+
  '<div class="mb-timezone" hidden></div>'+
  '<div class="mb-entry-fields"></div>'+picker+inline(input('source',lx('Quelle oder Messgerät'),'',120)+field(lx('Notiz'),'<textarea name="note" rows="2" maxlength="600"></textarea>'))+
  ('<small>'+lx('Der Vergleich verwendet die zum Zeitpunkt des Eintrags hinterlegten Werte der zugeordneten Sorten. Das gilt auch bei Nachträgen.')+'</small>')
 let picked
 const d=modal({title:row?lx('Pflegeeintrag ergänzen'):lx('Gemeinsamer Eintrag'),subtitle:row?row.s.name:lx('Für eine oder mehrere Spulen'),
  icon:methodIcon[kind],width:760,cls:'mb-dialog mb-round',body,foot:confirmFoot(lx('Weiter zur Prüfung'),'arrow-right'),submit:f=>{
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
  timezone.innerHTML=timezone.hidden?'':select('offset',lx('Diese Uhrzeit kommt zweimal vor'),
   [['',lx('Ortszeit wählen')],...choices.map((t,i)=>[t,(i?lx('Spätere Uhrzeit'):lx('Frühere Uhrzeit'))+' · '+offsetLabel(t)])],now,'required')
  if(!timezone.hidden)get('offset').onchange=showDuration
  showDuration()
 }
 function update(){
  const k=get('kind').value
  picked?.refresh()
  area.innerHTML=careValues(k)
  get('at').closest('label').querySelector('span').textContent=k==='dry'?lx('Ende des Zyklus'):lx('Zeitpunkt')
  if(k==='dry'){
   showDuration=()=>{
    const el=$('[data-cycle]',d),m=+get('minutes').value
    try{
     if(!(m>0&&Number.isInteger(m)&&m<=525600))throw Error()
     const start=readStamp(get('at').value,get('offset')?.value)-m*60000
     el.textContent=time(m*60)+(' '+lx('· Beginn')+' ')+date(start,true)+' · '+offsetLabel(start)
    }catch{el.textContent=lx('Gesamtdauer in Minuten eingeben.')}
   }
   get('minutes').oninput=showDuration
  }else showDuration=()=>{}
  if(get('offset'))get('offset').onchange=showDuration
  showDuration()
 }
 if(!row){
  const rows=candidates.map(v=>({s:v.s,group:'at:'+v.location,detail:lx(packagingNames[v.state])}))
  const reason=selection=>get('kind').value==='air'&&selection.length>1&&
   (selection[0].group==='at:'||selection.some(v=>v.group!==selection[0].group))?
   lx('Wähle für eine gemeinsame Luftmessung zuerst einen Lagerort oder markiere einzelne Spulen am selben Ort.'):''
  picked=chooseRows($('.mb-picker',d),{rows,groups:places,current:scope,exclusive:true,reason})
 }
 get('kind').onchange=update
 get('at').oninput=showTime
 showTime()
 update()
}
export function correctionForm(s,id){
 const review=reviewCorrection(s.ensure(),id,options()),e=review.event
 const advice=review.delta?changeLabel(review.delta):lx('Die gespeicherten Spulendaten bleiben unverändert.')
 const body=identity(ic(methodIcon[e.kind],20),eventSummary(e,uiLanguage()),date(e.at,true))+hint(advice,'undo-2')+
  ('<p>'+lx('Der ursprüngliche Eintrag bleibt mit deinem Grund im Protokoll und wird bei der Auswertung übersprungen. Diese Änderung gilt nur für die angezeigte Rolle.')+'</p>')+
  field(lx('Grund der Berichtigung'),'<textarea rows="3" maxlength="240" name="reason" required autofocus></textarea>')+
  consent('actual',lx('Diesen Eintrag bei der Auswertung ausschließen.'))
 modal({title:lx('Eintrag berichtigen'),subtitle:review.name+' · '+lx(careKinds[e.kind]),width:580,cls:'mb-dialog',body,icon:'undo-2',
  foot:confirmFoot(lx('Berichtigung speichern'),'check'),submit:async(f,d)=>{
   if(!f.has('actual'))throw Error(lx('Berichtigung bestätigen.'))
   cancelCare(s.ensure(),review,f.get('reason'),options())
   d.close('ok')
   await s.finish(lx('Berichtigung gespeichert.'),null,true)
  }})
}
