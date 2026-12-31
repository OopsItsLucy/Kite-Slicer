import {S,api,$,$$,uid,h,ic,ib,btn,act,opt,field,hint,tag,numberInput,toggle,modal,confirmFoot,submitBtn,ask,clone,clamp,fmt,grams,time,money,chip,readable,shortMat,shortProcess,run,use,emit,on,call,toast,saveSoon,color,err} from './base.mjs'
import {bed,job,process,activeProcess,copyProcess,newPlate,copyModels,select,edit,checkPlate,hasTower,shownSlots} from './document.mjs'
import {working,task,progress} from './tasks.mjs'
import {navigate} from './shell.mjs'
import {wallStrategy,lineWidth} from '../core/overhang.mjs'
import {csv} from '../core/table.mjs'

const modes=[
 ['current','Aktuell','layers','Das bestehende Profil mit allen Objektwerten.'],
 ['free','Freie Konturen','triangle-right','Ohne automatische Stützen. Langsamere Überhanglinien und zusätzliche Konturen, soweit das Profil sie unterstützt.'],
 ['adapt','Lokale Schichthöhe','chart-spline','Reduziert die Höhe nur im Bereich auskragender Schrägen. Richtet die Schichten auf der Platte gemeinsam aus.'],
 ['light','Mit Baumstützen','git-fork','Automatische Stützen vom Druckbett aus für Neigungen unter 45° zur Horizontalen.'],
 ['change','Form anpassen','triangle-alert','Erlaubt der Berechnung die Druckkontur zu verändern. Für maßkritische Teile ungeeignet.']
]
function label(mode){return modes.find(t=>t[0]===mode)?.[1]}
function adaptationProblem(){
 if(hasTower())return 'Ein aktiver Spülturm erfordert aufeinander abgestimmte Schichten. Bitte für diese Variante zuerst auf eine Farbe beschränken.'
 if(S.models.some(m=>m.printable&&m.ranges.some(x=>x.settings?.layer_height)))return 'Feste Höhenbereiche zuerst entfernen.'
 if(S.models.some(m=>m.printable&&m.locked))return 'Zum Ändern der Schichthöhen zuerst Modelle entsperren.'
 if(S.meta.minLayer>=S.meta.maxLayer)return 'Profil mit fester Schichthöhe.'
 if(+process().layer_height<=S.meta.minLayer+.001)return 'Das Profil nutzt bereits die kleinste Schichthöhe.'
 if(S.models.filter(m=>m.printable).length>350)return 'Mehr als 350 Einzelteile. Zuerst eine kleine Auswahl auf eine eigene Platte verschieben.'
 return ''
}
async function runStudy(keys,overlap,maxSpan){
 const data=job(),q=process()
 const e=S.meta,opts={
  low:e.minLayer,max:e.maxLayer,normal:clamp(parseFloat(q.layer_height)||e.nozzle*.5,e.minLayer,e.maxLayer),
  first:parseFloat(q.initial_layer_print_height)||parseFloat(q.layer_height)||e.nozzle*.5,
  width:lineWidth(q,e.nozzle),overlap
 }
 return working('Druckvarianten vergleichen',async check=>{
  const results=[]
  for(let [i,mode] of keys.entries()){
   check()
   const row={mode,name:label(mode),settings:clone(data.settings),overlap}
   const info=(i+1)+' / '+keys.length+' · '+row.name
   progress(info)
   try{
    if(mode!=='current')Object.assign(row.settings,wallStrategy(e,q,mode,data.tools.length))
    if(mode==='adapt'){
     const problem=adaptationProblem()
     if(problem)throw Error(problem)
     progress(info+' · Neigungen auswerten')
     const r=await task('adaptJob',{models:data.models,opts})
     if(!Object.keys(r.curves).length)throw Error('An den geneigten Außenflächen kann die Schichthöhe nicht weiter verbessert werden. Für waagerechte Unterseiten Brücken oder Stützen prüfen.')
     row.curves=r.curves;row.review=r.reports
     row.min=Math.min(...r.reports.map(x=>x.min))
    }
    const models=row.curves?data.models.map((m,i)=>({...m,heights:row.curves[i]||m.heights})):data.models
    check()
    const result=await api.study({...data,settings:row.settings,models,maxSpan})
    check()
    Object.assign(row,result)
    if(!row.summary.scanned)throw Error('Keine vergleichbaren Wandbahnen ab der zweiten Schicht.')
   }catch(e){check();row.error=err(e)}
   results.push(row)
  }
  return results
 })
}
async function studyOverhang(v,b){
 if(S.working)return
 if(S.preview?.external)throw Error('Ein bearbeitbares Modell öffnen, um Varianten zu berechnen.')
 b?.closest('dialog')?.close()
 const issue=checkPlate().find(t=>t.level==='block')
 if(issue)throw Error(issue.text)
 if(process().spiral_mode==='1')throw Error('Für den Vergleich zuerst den Vasenmodus ausschalten.')
 const problem=adaptationProblem(),curves=S.models.some(m=>m.heights?.length)
 const initial=S.preview?.bearing?.report?.maxSpan||0
 const rows=modes.slice(1).map(([id,title,icon,copy])=>{
  const disabled=id==='adapt'&&problem
  return '<label class="trial-option '+(disabled?'unavailable':'')+'"><input type="checkbox" name="test" value="'+id+'" '+(disabled?'disabled':id==='change'?'':'checked')+'>'+ic(icon,19)+'<div><strong>'+h(title)+'</strong><p>'+h(disabled||copy)+'</p></div></label>'
 }).join('')
 const body='<p class="copy">Vergleiche die tatsächlichen Bahnen der aktuellen Platte. Alle Varianten behalten deine Materialien und Objektwerte. Eine vorhandene Einstellung direkt am Modell kann die Strategie übersteuern.</p>'+
 '<div class="grid2 mt">'+rows+'</div><div class="grid2 mt20">'+field('Zielauflage für lokale Schichten',numberInput('overlap',45,15,75,1,'%','required'),'Anteil der Linienbreite, der auf der vorigen Wand liegen soll.')+field('Eigene Brückengrenze',numberInput('span',initial,0,500,.01,'mm','required'),'0 lässt beidseitig verankerte Brücken ohne Längenlimit.')+'</div>'+
 (curves?'<div class="mt">'+hint('Bei „Lokale Schichthöhe“ werden vorhandene Höhenverläufe in der Ergebnisvariante ersetzt.','info','warn')+'</div>':'')
 modal({title:'Überhänge im Vergleich',subtitle:S.plate.name+' · '+shortProcess(activeProcess().process),icon:'columns-2',body,width:740,
 foot:confirmFoot('Varianten berechnen','layers-3'),submit:async(f,d)=>{
  const choices=f.getAll('test')
  if(!choices.length)throw Error('Mindestens eine Variante wählen.')
  d.close()
  const results=await runStudy(['current',...choices],+f.get('overlap')/100,+f.get('span'))
  review(results,+f.get('span'))
 }})
}
const area=x=>x>=100?fmt(x/100,2)+' cm²':fmt(x,2)+' mm²'
function review(rows,maxSpan){
 const good=rows.filter(x=>!x.error)
 if(!good.length)throw Error(rows.map(r=>r.error).join(' · ').slice(0,400))
 const baseline=good.find(x=>x.mode==='current'),peak=Math.max(1,...good.map(r=>r.summary.area))
 const lines=rows.map(r=>{
  if(r.error)return '<div class="mt">'+hint(r.name+' · '+r.error,'triangle-alert','warn')+'</div>'
  const sr=r.summary
  return '<label class="trial-stats"><span class="row"><input type="radio" name="pick" value="'+r.mode+'" '+(good[0]===r?'checked':'')+'><span><b>'+h(r.name)+'</b><small>'+fmt(r.stats.layerCount,0)+' Schichten'+(r.min?' · ab '+fmt(r.min,3)+' mm':'')+'</small></span></span><span class="trial-area"><b>'+area(sr.area)+'</b><i><em style="width:'+100*sr.area/peak+'%"></em></i></span><span>'+fmt(sr.longestLoose,2)+' mm</span><span>'+fmt(100*sr.contact,1)+' %</span><span>'+time(r.stats.seconds)+'</span><span>'+grams(r.stats.total)+'</span></label>'
 }).join('')
 const body='<div class="trial-stats heading"><span>Variante</span><span>Frei¹</span><span>Strecke²</span><span>Ø Auflage</span><span>Dauer</span><span>Material</span></div>'+lines+
 '<div class="trial-delta mt"></div><p class="copy">¹ Geschätzte freie Wandprojektion aus Lückenlänge und Schichthöhe. '+(maxSpan>0?'Brücken über '+fmt(maxSpan,2)+' mm werden mitgezählt.':'Beidseitig verankerte Brücken sind ausgenommen.')+' ² Längster unklar gestützter Abschnitt einer einzelnen Bahn. Die App bewertet die Geometrie, unabhängig von Kühlung, Tempo und seitlicher Haftung. Auch 0 mm² garantieren keinen fehlerfreien Druck.</p>'+
 '<div class="mt20">'+toggle('copy',true,'Variante auf eine neue Platte kopieren')+'</div>'
 const d=modal({title:'Vergleich der Werkzeugwege',subtitle:S.plate.name+' · '+shortProcess(activeProcess().process),icon:'columns-2',body,width:905,
 foot:'<button type="button" class="btn ghost" data-csv>'+ic('download',16)+'CSV exportieren</button><span class="grow"></span>'+confirmFoot('Vorschau öffnen','layers-3'),
 submit:async(f,d)=>{
  const r=good.find(x=>x.mode===f.get('pick'))
  if(!r)throw Error('Eine vollständige Berechnung auswählen.')
  if(r.mode==='change'&&!await ask('Abweichende Kontur übernehmen?','Das Druckergebnis kann vom Konstruktionsmaß abweichen. Achte auf Bohrungen und Passflächen. Das ursprüngliche Netz bleibt erhalten.','Übernehmen'))return false
  d.close();await navigate('prepare')
  if(r.mode!=='current'){
   edit('Überhangvariante',()=>{
    const source=S.plate
    let dest=source
    if(f.has('copy')){
     dest=newPlate(source.name+' · '+r.name)
     dest.events=clone(source.events);dest.tower=clone(source.tower);dest.note=source.note;dest.calibration=source.calibration
     dest.models=copyModels(source.models,true)
     S.plates.push(dest);S.current=S.plates.length-1
    }
    dest.processProfile={...copyProcess(source),settings:r.settings,intent:'custom',processUid:null}
    for(const [i,m] of dest.models.filter(m=>m.printable).entries())if(r.curves?.[i])m.heights=r.curves[i]
    S.showcase=false;S.tool='select';S.analysis=false;select([],false)
   },'plates')
  }
  await call('preview')
  if(S.view==='preview')await call('analyzeBearing',{maxSpan})
 }})
 function note(){
  const r=good.find(x=>x.mode===$('input[name=pick]:checked',d)?.value)
  if(!r)return
  const copy=$('input[name=copy]',d)
  copy.disabled=r.mode==='current'
  let desc='Die aktuelle Platte bleibt unverändert.'
  if(r!==baseline){
   desc='Maximale Brücke '+fmt(r.summary.longest,2)+' mm · teilweise aufliegend '+area(r.summary.weakArea)+'. '
   if(baseline){
    const t=r.stats.seconds-baseline.stats.seconds,df=r.summary.area-baseline.summary.area
    desc+=(Math.abs(df)<.005?'Gleiche freie Projektion':area(Math.abs(df))+(df>0?' mehr':' weniger')+' freie Projektion')+(Math.abs(t)<1?' bei gleicher Dauer.':' bei '+time(Math.abs(t))+(t>0?' zusätzlicher Druckzeit.':' Zeitersparnis.'))
   }
   if(r.curves)desc+=' Lokaler Zielwert '+fmt(r.overlap*100)+' %.'
   if(r.mode==='change')desc+=' Achtung, die Form kann abweichen.'
   if(r.mode==='light'&&!r.stats.roleLengths?.[10]&&!r.stats.roleLengths?.[11])desc+=' Für diese Variante wurden keine Stützen erzeugt.'
  }
  $('.trial-delta',d).innerHTML=hint(desc,'info',r.mode==='change'?'warn':'')
 }
 d.addEventListener('change',note)
 $('[data-csv]',d).onclick=()=>run('studyCSV',good)
 note()
}
async function studyCSV(rows){
 const data=csv([['Variante','Schichten','Unklare Auflage mm²','Teilweise mm²','Längste freie Strecke mm','Längste Brücke mm','Auflage %','Sekunden','Gramm'],...rows.map(({name,stats,summary:s})=>[name,stats.layerCount,s.area,s.weakArea,s.longestLoose,s.longest,+(100*s.contact).toFixed(2),stats.seconds,stats.total])])
 if(await api.saveFile({name:S.plate.name+'-Varianten',format:'csv',data}))toast('Vergleich gespeichert.')
}
export function registerStudy(){use({studyOverhang,studyCSV})}
