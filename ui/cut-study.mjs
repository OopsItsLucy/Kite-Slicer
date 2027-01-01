// Compare the active part alone on a clean plate. Incoming geometry,
// supports and settings remain untouched until the user adds a copy.
import {S,api,$,$$,btn,h,ic,tag,field,hint,modal,confirmFoot,clamp,fmt,err,call,clone,toast,time,grams,numberInput,toggle} from './base.mjs'
import {world,edit,newPlate,copyModels,copyProcess,orientBy,arrange,ground,bed,checkPlate,select,job} from './document.mjs'
import {copyPlateSupply} from './document.mjs'
import {working,progress,task} from './tasks.mjs'
import {miniature} from './miniature.mjs'
import {jointColors} from './joint-map.mjs'
const labels=['Bestehende Lage','Am Stück gedreht','Mit Schnitt']
function platesFor(models,idx,unassisted){
 const result=[]
 let items=models
 for(let run=0;run<18;run++){
  const p=newPlate(labels[idx]+(run?' '+(run+1):''))
  copyPlateSupply(p)
  p.processProfile=copyProcess()
  if(unassisted){
   p.processProfile.settings.enable_support='0'
   p.processProfile.settings.make_overhang_printable='0'
  }
  p.models=items
  const rest=arrange(p,{only:items,rotate:S.config.allowTurn!==false,gap:S.config.spacing??6}).flat()
  if(rest.length===items.length)throw Error('Kein Platz auf dem Druckbett.')
  p.models=p.models.filter(m=>!rest.includes(m))
  const bad=checkPlate(p).find(x=>x.level==='block')
  if(bad)throw Error(bad.text)
  result.push(p)
  if(!rest.length)return result
  items=rest
 }
 throw Error('Zu viele Platten im Vergleich.')
}
function preview(plates,index){
 const items=plates[0].models.map((m,i)=>({points:world(m),color:index===2?jointColors[Math.min(2,i)]:index===0?'#99afcf':'#54d9c0'}))
 return miniature(items,{width:500,height:300,direction:[.57,-1,.76],margin:1.15,layer:.25})
}
function row(name,x,highlight=false){
 return '<div class="line"><small>'+h(name)+'</small><b class="'+(highlight?'accent':'')+'">'+h(x)+'</b></div>'
}
function card(entry,i){
 if(entry.error)return '<div class="cut-eval unavailable"><h3>'+labels[i]+'</h3>'+hint(entry.error,'info')+'</div>'
 const r=entry
 return '<label class="cut-eval"><div class="row"><input type="radio" name="take" value="'+i+'"><h3 class="grow">'+labels[i]+'</h3></div>'+
 '<div class="cut-picture"><img alt="" src="'+r.png+'">'+(r.plates.length>1?tag('Platte 1 / '+r.plates.length):tag(r.count===1?'1 Körper':r.count+' Körper'))+'</div>'+
 row('Längste Brücke',fmt(r.bridge,2)+' mm',!r.bridge)+
 row('Ohne klare Auflage',fmt(r.loose,2)+' mm',!r.loose)+
 row('Stützbahnen',fmt(r.support/1000,2)+' m')+
 '<hr>'+row('Druckzeit',r.seconds>=3600?time(r.seconds,true)+' h':Math.floor(Math.round(r.seconds)/60)+' min '+Math.round(r.seconds)%60+' s')+row('Filament',grams(r.total))+
 (r.notes.length?'<p class="small">'+h(r.notes[0])+'</p>':'')+'</label>'
}
export function compareCut(original,parts,host){
 const serial=S.serial
 const initial='<div class="grid2"><div>'+field('Brückengrenze',numberInput('span',20,0,500,'any','mm','required'),'0 lässt die Brückenlänge bei der Einstufung offen.')+'</div><div>'+toggle('free',true,'Ohne Stützen testen')+'<p class="small mt">Setzt automatische Stützen und Formanpassungen in den Testkopien aus.</p></div></div>'+
 '<div class="mt20">'+hint('Drei Varianten werden einzeln mit dem aktuellen Prozess geslicet. Die Testplatten enthalten nur das gewählte Teil. Schichtaktionen, Höhenkurven, Höhenbereiche und Malbereiche der Ausgangsform entfallen für diesen Vergleich.')+'</div>'
 const d=modal({title:'Drucklagen vergleichen',icon:'columns-3',subtitle:original.name,body:initial,foot:confirmFoot('Druckbahnen berechnen','layers-3'),width:635,submit:async(f,d)=>{
  if(S.serial!==serial||!S.models.includes(original))throw Error('Die Ausgangsform hat sich geändert.')
  d.close()
  const free=f.has('free'),span=+f.get('span')
  await planComparison({host,original,parts,free,span,serial})
 }})
 return d
}
async function planComparison({host,original,parts,free,span,serial}){
 let interrupted=false
 const hold=modal({title:'Druckbahnen berechnen',icon:'layers-3',width:485,closable:false,body:'<div class="row">'+ic('loader-circle',20,'spin')+'<div class="cut-stage">Ausrichtung prüfen</div></div><progress class="cut-progress" value="0" max="3"></progress>',foot:'<button type="button" class="btn" data-stop>Vergleich abbrechen</button>'})
 $('[data-stop]',hold).onclick=async e=>{
  interrupted=true;e.currentTarget.disabled=true
  $('.cut-stage',hold).textContent='Wird abgebrochen …'
  await call('abortWork')
 }
 let data
 try{
  data=await working('Drucklagen vergleichen',async check=>{
   const all=[]
   const status=(text,n)=>{
    progress(text);$('.cut-stage',hold).textContent=text
    $('progress',hold).value=n
   }
   for(let index=0;index<3;index++){
    check();status(labels[index],index)
    try{
     const models=copyModels(index===2?parts:[original],true)
     for(const m of models){
      m.paint={color:{},support:{},seam:{}}
      m.heights=[];m.ranges=[]
      if(free)for(const settings of [m.settings,m.volumeSettings])if(settings){
       delete settings.enable_support
       delete settings.make_overhang_printable
      }
     }
     if(index===1){
      status('Drehungen vergleichen',1)
      const {W,D,H}=bed()
      const pose=await task('orient',{points:world(original),opts:{W,D,H,angle:S.config.overhangAngle,prefer:'support',exhaustive:original.points.length<1800000}})
      check()
      const best=pose.ranked.find(x=>x.fits&&!x.original&&x.base>.01)
      if(!best)throw Error('Keine alternative Lage mit Auflage im Bauraum gefunden.')
      orientBy(models,best.frame)
     }
     const plates=platesFor(models,index,free)
     const r={plates,bridge:0,loose:0,support:0,total:0,seconds:0,notes:[],count:models.length,scanned:0}
     for(const [i,p] of plates.entries()){
      check();status(labels[index]+(plates.length>1?' · Platte '+(i+1)+' / '+plates.length:''),index+i/plates.length)
      const {stats,summary,warnings}=await api.study({...job(p),maxSpan:span})
      check()
      r.bridge=Math.max(r.bridge,summary.longest)
      r.loose=Math.max(r.loose,summary.longestLoose)
      r.scanned+=summary.scanned
      r.support+=(stats.roleLengths?.[10]||0)+(stats.roleLengths?.[11]||0)
      r.total+=stats.total;r.seconds+=stats.seconds
      r.notes.push(...(warnings||[]))
     }
     if(!r.scanned)throw Error('Zu wenige Wandbahnen für einen Vergleich.')
     r.png=preview(plates,index)
     all.push(r)
    }catch(e){check();all.push({error:err(e)})}
   }
   check()
   return all
  })
 }catch(e){
  if(!interrupted)toast(err(e),'error')
  return
 }finally{hold.close()}
 const ok=data.filter(x=>!x.error)
 if(!ok.length){toast(data[0].error,'error');return}
 for(const r of ok)r.concern=(r.loose>.02?1:0)+(span>0&&r.bridge>span+.05?1:0)
 const ranked=[...ok].sort((a,b)=>a.concern-b.concern||a.loose-b.loose||a.support-b.support||a.seconds-b.seconds||a.total-b.total)
 const preferred=ranked[0]
 const title=labels[data.indexOf(preferred)]
 const why=preferred.concern?'Auch diese Variante braucht eine Prüfung der frei liegenden Bahnen.':span>0?'Keine erkannten freien Wandabschnitte über 0,02 mm und keine erkannten Brücken über '+fmt(span,1)+' mm.':'Keine erkannten freien Wandabschnitte über 0,02 mm. Die Brückenlänge ist nicht begrenzt.'
 const explanation='Bei vergleichbarer Auflage zählen weniger Stützbahnen, dann Zeit und Filament. Das Ergebnis berücksichtigt weder Fügekraft noch Materialverhalten oder die Sichtbarkeit der Naht.'
 const body='<div class="cut-evaluation">'+data.map(card).join('')+'</div>'+
 '<div class="mt">'+hint('Vorauswahl „'+title+'“. '+why,preferred.concern?'triangle-alert':'scan-line',preferred.concern?'warn':'good')+'</div>'+
 '<p class="small mt">„Ohne klare Auflage“ zeigt den längsten einseitig freien Abschnitt einer Bahn. '+explanation+'</p>'
 const d=modal({title:'Drucklagen im Vergleich',subtitle:original.name+' · '+(free?'Ohne automatische Stützen':'Aktueller Prozess'),icon:'columns-3',width:965,cls:'cut-compare',body,
  foot:'<span class="grow small muted">Die Ausgangsplatte bleibt erhalten.</span>'+confirmFoot('Auf neue Platte übernehmen','copy-plus'),submit:(f,d)=>{
   if(S.serial!==serial||!host.open)throw Error('Die Ausgangsform hat sich geändert. Vergleich erneut öffnen.')
   const choice=data[+f.get('take')]
   if(!choice?.plates)throw Error('Eine berechnete Variante auswählen.')
   if(S.plates.length+choice.plates.length>96)throw Error('Im Projekt sind bereits zu viele Druckplatten.')
   edit('Drucklage übernehmen',()=>{
    S.current=S.plates.length
    S.plates.push(...choice.plates)
    S.showcase=false;S.tool='select';select(S.models,false)
   })
   host.close()
   S.renderer.cutPlane(null);S.renderer.view('home')
   toast('Variante als Kopie eingefügt.')
  }})
 $('input[name=take][value="'+data.indexOf(preferred)+'"]',d).checked=true
}
