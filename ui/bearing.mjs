import {S,api,$,$$,uid,h,ic,ib,btn,act,opt,field,hint,tag,numberInput,toggle,modal,confirmFoot,submitBtn,ask,clone,clamp,fmt,grams,time,money,chip,readable,shortMat,shortProcess,run,use,emit,on,call,toast,saveSoon,color,err} from './base.mjs'
import {supportKeys} from '../core/support.mjs'
import {roles} from '../core/motion.mjs'
import {working,task} from './tasks.mjs'
import {csv} from '../core/table.mjs'
const measure=v=>v<1000?fmt(v,1)+' mm':fmt(v/1000,2)+' m'
function userSpan(p){
 if(p.external||p.stats.used.length!==1)return 0
 const t=p.tools[p.stats.used[0]]
 const l=(S.profiles.measurements||[]).find(x=>!x.bridgeSample&&x.printer===p.id&&x.test==='bridge'&&x.material===t?.material&&x.nozzle===S.meta.nozzle&&x.process===p.process)
 return +l?.values?.best||0
}
export async function bearingData(p,settings={}){
 const {chunks,chunkSize,segments,layers,stats}=p
 const maxSpan=userSpan(p)
 const match=/^;\s*support_top_z_distance\s*=\s*([0-9.]+)\s*$/im.exec(p.code)
 const opts={maxSpan,supportGap:parseFloat(match?.[1])||0,alignedSupport:/^;\s*independent_support_layer_height\s*=\s*0\s*$/im.test(p.code),includeUnknown:false,...settings}
 const data=await working('Auflage je Schicht prüfen',async check=>{
  check()
  const a=await task('bearing',{chunks,chunkSize,segments,layers,stats,opts})
  check()
  return a
 })
 if(!data.report.rows.length)throw Error('Keine eindeutigen Schichthöhen zum Vergleichen.')
 data.report.measured=maxSpan
 return data
}
const symbol=k=>'<span style="--key:'+supportKeys[k][1]+'" class="dot-square"></span>'
const rowFor=(report,layer)=>report.rows[layer]?.layer===layer?report.rows[layer]:report.rows.find(r=>r.layer===layer)
function chart(report,N,focus){
 const width=260,scale=Math.max(2,report.longest,report.longestLoose)
 const cols=new Map()
 for(let row of report.rows){
  if(!row.point)continue
  let x=Math.floor(row.layer*width/N),last=cols.get(x)
  if(!last||last.level<row.point.level||last.level===row.point.level&&last.run<row.point.run)cols.set(x,row.point)
 }
 return '<svg viewBox="0 0 260 40" class="bearing-graph" preserveAspectRatio="none" aria-hidden="true"><path d="M0 37 H260 M0 20 H260" stroke="var(--stroke)" stroke-dasharray="2 3"/>'+[...cols].map(([x,p])=>{
  const bar=4+32*p.run/scale
  return '<rect x="'+x+'" y="'+(37-bar)+'" width="'+clamp(width/N,1.3,12)+'" height="'+bar+'" rx=".4" fill="'+supportKeys[p.code][1]+'"/>'
 }).join('')+'<line class="bearing-current" x1="0" x2="0" y1="0" y2="39" stroke="var(--text)" stroke-width="1.5" transform="translate('+((focus+.5)*260/N)+' 0)"/></svg>'
}
export function bearingLegend(p,ui){
 const {report:r}=p.bearing
 const percentage=r.contact==null?'–':fmt(r.contact*100,1)+' %'
 const info='<div class="bearing-stats"><div><small>Ø Auflage</small><b>'+percentage+'</b></div><div><small>Längste Brücke</small><b>'+fmt(r.longest,1)+' mm</b></div>'+ib('bearingSettings','sliders-horizontal','Prüfwerte anpassen','','tiny')+'</div>'
 const keys=[4,7,3,2,5,1,6,0].map(n=>{
  const len=r.totals[n],off=ui.masked.has(n)
  if(!len)return ''
  return '<button type="button" class="key-line '+(off?'off':'')+'"'+act('bearingKey',n,'Länge der markierten Bahnen · Umschalt für Solo')+'>'+symbol(n)+'<span class="clip">'+supportKeys[n][0]+'</span><span class="key-value">'+measure(len)+'</span>'+ic(off?'eye-off':'eye',14)+'</button>'
 }).join('')
 const problem=r.contact==null?hint('Keine bewertbaren Außenbahnen ab Schicht zwei. Bei fremdem G-Code die zusätzlichen Bahnen in den Prüfwerten aktivieren.'):r.coarse?hint('Großer Bauraum. Für Details das feinere Raster einschalten.','scan','warn'):''
 const nav='<div class="line bearing-jump">'+ib('bearingNext','chevron-left','Vorherige markierte Schicht',-1,'',!r.order.length)+btn('bearingOverview',r.order.length?fmt(r.order.length,0)+' Schichten prüfen':'Auswertung','scan-line','small ghost')+ib('bearingNext','chevron-right','Nächste markierte Schicht',1,'',!r.order.length)+'</div>'
 return info+problem+'<button type="button" class="bearing-chart"'+act('bearingChart','','Zu einer Schicht springen')+'>'+chart(r,p.layers.length,ui.high)+'</button>'+nav+keys+'<div class="bearing-detail" id="bearing-detail"></div>'
}
export function bearingSummary(p,ui,status){
 const el=$('#bearing-detail')
 if(!el)return
 const l=ui.high
 const s=$('.bearing-current')
 if(s)s.setAttribute('transform','translate('+((l+.5)*260/p.layers.length)+' 0)')
 const r=rowFor(p.bearing.report,l)
 let msg=r?.point?'Schicht '+(l+1)+' · '+supportKeys[r.point.code][0]+' · '+fmt(r.point.run,2)+' mm':'Schicht '+(l+1)+' · keine auffällige Strecke'
 if(ui.playing&&status)msg=supportKeys[status][0]
 el.textContent=msg
}
let helpers
function toggleClass(value,b,e){
 const ui=call('previewState'),q=+value
 if(e?.shiftKey){
  ui.masked.clear();supportKeys.forEach((v,n)=>{if(q!==n)ui.masked.add(n)})
 }else if(ui.masked.has(q))ui.masked.delete(q);else ui.masked.add(q)
 helpers.refreshKey();bearingSummary(S.preview,ui)
}
function jump(layer,center=true){
 const p=S.preview,ui=call('previewState')
 const point=rowFor(p.bearing.report,+layer)?.point
 ui.low=0;ui.single=false;ui.focus=true
 if(point)ui.masked.delete(point.code)
 helpers.previewSidebar();helpers.resetKey();helpers.moveLayer(+layer)
 if(center&&point){
  const area=clamp(point.run*1.65,14,100)
  S.renderer.view('focus',false,{x:point.x,y:point.y,z:point.z,w:area,d:area,h:area*.2})
 }
}
function next(direction){
 const p=S.preview,ui=call('previewState'),order=p.bearing.report.order.slice().sort((a,b)=>a-b)
 if(!order.length)return
 if(+direction<0)order.reverse()
 jump(order.find(l=>(l-ui.high)*direction>0)??order[0])
}
function settings(){
 const p=S.preview,r=p.bearing.report
 modal({title:'Auflage prüfen',subtitle:'Schicht für Schicht · lokale Berechnung',icon:'scan-line',width:560,body:
 '<div class="grid2">'+field('Brückengrenze',numberInput('span',r.maxSpan,0,500,.01,'mm','required'),(r.measured?'Messbuchwert '+fmt(r.measured,2)+' mm. ':'')+'0 bewertet keine Längengrenze.')+
 field('Lücke über Stützen',numberInput('gap',r.gap,0,2,'any','mm','required'),r.alignedSupport?'Im Schichtraster aufgerundet, zuletzt bis '+fmt(r.maxGap,3)+' mm.':'Zulässiger Abstand zur Stützfläche.')+'</div>'+
 '<div class="column mt20">'+toggle('precise',r.precise,'Feineres Raster verwenden')+toggle('unknown',r.includeUnknown,'Bahnen ohne bekannten Typ mitprüfen')+'</div>'+
 '<p class="copy">Das Raster ist aktuell '+fmt(r.grid,3)+' mm fein. Ein größeres Modell oder ein umfangreiches Programm kann die Auflösung begrenzen. Eine Grenze aus dem Messbuch bezieht sich auf den üblichen Prozess mit diesem Drucker, Material und dieser Düse.</p>'+
 hint('Das Ergebnis ist eine geometrische Näherung. Temperatur, Kühlung und die Haftung an benachbarten Bahnen derselben Schicht können es verändern.'),
 foot:confirmFoot('Neu berechnen','scan-line'),submit:async(f,d)=>{
  d.close()
  await helpers.analyzeBearing({maxSpan:+f.get('span'),supportGap:+f.get('gap'),precise:f.has('precise'),includeUnknown:f.has('unknown')})
 }})
}
async function exportMap(){
 const p=S.preview,r=p.bearing.report
 const fields=['Schicht','Z [mm]','Mittlere Auflage [%]','Längste Brücke [mm]','Längster freier Abschnitt [mm]','X [mm]','Y [mm]','Schwerpunkt',...supportKeys.map(([name])=>name+' [mm]')]
 const rows=r.rows.map(a=>[a.layer+1,a.z,a.contact==null?'':+(100*a.contact).toFixed(2),a.longest,a.loose,a.point?.x??'',a.point?.y??'',a.point?supportKeys[a.point.code][0]:'',...a.amounts])
 if(await api.saveFile({name:p.name+'-Auflage',format:'csv',data:csv([fields,...rows])}))toast('Prüfdaten gespeichert.')
}
function overview(){
 const p=S.preview,r=p.bearing.report
 const relevant=r.rows.filter(row=>row.amounts[4]>0||row.amounts[7]>0)
 const cards=[['Bahnen geprüft',measure(r.scanned)],['Freie Strecke bis',fmt(r.longestLoose,2)+' mm'],['Brücke bis',fmt(r.longest,2)+' mm']]
 const summary='<div class="summary-pills">'+cards.map(([label,value])=>'<div><strong>'+value+'</strong><small>'+label+'</small></div>').join('')+'</div>'
 const w=r.order.length?'<div class="line mt20"><h3>Markierte Schichten</h3><select id="bearing-sort">'+opt('rank','Freie Stellen zuerst')+opt('z','Nach Höhe')+opt('span','Längste Brücken')+'</select></div><div class="bearing-results"></div>':hint('Keine auffällige Strecke in den geprüften Bahnen. Bei unbekannten Bahntypen die Prüfwerte anpassen.')
 const summaryText='Raster '+fmt(r.grid,3)+' mm · '+r.rows.length+' Schichten · '+(r.maxSpan?'Brückengrenze '+fmt(r.maxSpan,2)+' mm':'ohne Brückengrenze')
 const body=summary+'<p class="copy">'+h(summaryText)+'</p>'+hint('In '+relevant.length+' Schichten fehlt mindestens einer Strecke die klare Auflage oder sie überschreitet deine Brückengrenze. Eine Markierung zeigt einen Prüfpunkt. Die Dauerfestigkeit des Teils lässt sich daraus nicht ableiten.','scan-line',relevant.length?'warn':'')+w+
 '<details class="bearing-explain"><summary>Wie wird die Auflage bewertet?</summary>'+
 '<p>Die Berechnung tastet die Wände, Überhanglinien, Brücken, Lücken und Unterseiten quer zur Druckrichtung an sieben Punkten ab. Sie vergleicht diese mit den bereits aufgetragenen Bahnen und dem hinterlegten Abstand für Stützen. Die erste Schicht zählt als Bettkontakt. Die mittlere Auflage gewichtet Breite und Länge jeder untersuchten Bahn.</p>'+
 '<p>Orange zeigt Abschnitte mit weniger als halber Auflage. Bei fehlender Auflage sucht die App in Bahnlängsrichtung nach Kontakt an beiden Enden. Blau bedeutet eine mögliche Brücke, Rot einen unklaren Halt. In der Legende zählt die volle Länge der entsprechend markierten Segmente. Die Tabelle zeigt den längsten auffälligen Abschnitt der jeweiligen Kategorie.</p>'+
 '<p>Die Prüfung erfolgt pro geradem Segment. Kurze Teilstücke, Kurven, das Raster, Überlappungen und unvollständige G-Code-Angaben können die Werte beeinflussen. Innenbrücken über Füllmaterial, Haftung an der Seite, Kühlung, Werkstoffe und Verformung werden nicht bewertet. Die Analyse ändert den G-Code nicht.</p></details>'
 const d=modal({title:'Auflage und Brücken',icon:'layers-2',subtitle:p.name,width:745,body,foot:btn('bearingCSV','CSV exportieren','download','ghost')+'<span class="grow"></span>'+(!p.external?btn('bearingImprove','Überhänge anpassen','triangle-right'):'')+btn('dismiss','Fertig','','primary')})
 function render(){
  const sort=$('#bearing-sort',d).value,rows=r.order.map(l=>rowFor(r,l)).filter(Boolean)
  if(sort==='z')rows.sort((a,b)=>a.layer-b.layer)
  if(sort==='span')rows.sort((a,b)=>b.longest-a.longest)
  $('.bearing-results',d).innerHTML=rows.slice(0,200).map(({layer,z,point,longest})=>'<button type="button" data-load-layer="'+layer+'">'+symbol(point.code)+'<span><b>Schicht '+fmt(layer+1,0)+'</b><small>Z '+fmt(z,3)+' mm</small></span><span><b>'+supportKeys[point.code][0]+'</b><small>'+h(roles[point.role]?.[0])+' · X '+fmt(point.x)+' / Y '+fmt(point.y)+'</small></span><span><b>'+fmt(point.run,2)+' mm</b><small>Brücke bis '+fmt(longest,1)+' mm</small></span>'+ic('arrow-up-right',16)+'</button>').join('')+(rows.length>200?'<p class="copy">Die ersten 200 Schichten dieser Sortierung. Alle Werte sind im CSV-Export enthalten.</p>':'')
 }
 if(r.order.length){
  render()
  $('#bearing-sort',d).onchange=render
  $('.bearing-results',d).onclick=e=>{
   const b=e.target.closest('[data-load-layer]');if(!b)return
   d.close();jump(+b.dataset.loadLayer)
  }
 }
}
export function registerBearing(actions){
 helpers=actions
 use({bearingKey:toggleClass,bearingNext:next,bearingOverview:overview,bearingSettings:settings,bearingCSV:exportMap,
  bearingChart:(v,b,e)=>{
   let rect=b.getBoundingClientRect(),at=e.detail?clamp((e.clientX-rect.x)/rect.width,0,.999):.5
   jump(Math.floor(at*S.preview.layers.length),false)
  },
  bearingImprove:async(v,b)=>{b.closest('dialog').close();return call('studyOverhang')}
 })
}
