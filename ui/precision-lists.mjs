import {$,api,btn,fmt,h,ic,modal,toast} from './base.mjs'
import {circleFeature,cylinderFeature} from '../core/precision-features.mjs'
import {precisionCsv} from '../core/precision-report.mjs'
import {csv} from '../core/table.mjs'
import {button,choice,featureTitle,value,xyz} from './precision-view.mjs'

function defects(index){
 return [index.open&&'Offene Kanten',index.nonmanifold&&'Mehrfachkanten',index.reverse&&'Uneinheitliche Richtung',
  index.broken&&'Entartete Dreiecke',index.volume<=0&&'Volumen prüfen'].filter(Boolean).join(' · ')
}
export function geometryHint(items){
 const bore=items.reduce((count,r)=>count+r.index.cylinders.filter(c=>c.inner).length,0)
 const rings=items.reduce((count,r)=>count+r.index.circles.length,0)
 const issues=items.some(r=>defects(r.index))
 const status=issues?'Einige Netze sind auffällig. Details über das Fragezeichen prüfen.':
  'Die Anzahl der Dezimalstellen ändert nur die Anzeige. Entscheidend ist die Auflösung des Netzes.'
 return '<div class="pr-help-card"><h4>'+ic('scan',15)+'Geometrie der Bauteile</h4>'+
  (rings||bore?'<p>'+bore+(bore===1?' Bohrungsachse':' Bohrungsachsen')+' · '+rings+(rings===1?' Kreisrand':' Kreisränder')+'</p>':'')+
  '<p class="'+(issues?'warn':'')+'">'+status+'</p>'+
  '<p>Mit der Schere öffnest du die Schnittansicht und misst Flächen im Inneren.</p></div>'
}
export function geometryDialog(items){
 const rows=items.map(({m,index})=>{
  const issues=defects(index)
  const count=index.cylinders.filter(c=>c.inner).length
  return '<div class="pr-net"><b>'+h(m.name)+'</b><small>'+fmt(index.n,0)+' Dreiecke · '+
   fmt(index.circles.length,0)+' Kreisränder · '+fmt(count,0)+' Bohrungsachsen</small>'+
   '<small>Ebenentoleranz '+h(value(index.tolerance,'mm',6))+'</small>'+
   (issues?'<small class="warn">'+h(issues)+'</small>':'')+'</div>'
 }).join('')
 const text=[
  'F passt die Ansicht ein. Die Tasten 1 bis 9 wählen die Fangarten von links nach rechts. Klicke auf A, B oder C, um genau diesen Bezug zu ersetzen.',
  'Die Punkte liegen in Millimetern auf dem geladenen Dreiecksnetz. Nachkommastellen beschreiben die Anzeige. Netzauflösung, Druckparameter und Material bestimmen das erreichbare Maß.',
  'Gerade Teilkanten und benachbarte ebene Dreiecke werden zusammengefasst. Ein vollständiger Kreis braucht mindestens zwölf Segmente. Der Durchmesser folgt den Netzecken. Zwischen ihnen ist der Abstand zur Achse kleiner.',
  'Für die lokale Wandstärke und Schraffur sind geschlossene, richtig orientierte Netze wichtig. Aussparungen und Modifikatoren werden erst beim Slicen verrechnet.'
 ]
 modal({title:'Netzdetails und Messgenauigkeit',icon:'ruler',width:675,cls:'pr-net-dialog',
  body:text.map(t=>'<p class="pr-caption">'+h(t)+'</p>').join('')+rows,foot:btn('dismiss','Schließen','','primary')})
}

export function openFeatureList(host,scene,state,choose){
 const candidates=[]
 const endsOnly=state.mode==='align'&&['plane','bed'].includes(state.op)
 for(const item of scene.items){
  if(!item.mesh.visible)continue
  const {cylinders,circles}=item.index
  if(!endsOnly)for(let k=0;k<cylinders.length;k++){
   const c=cylinders[k]
   candidates.push({item,k,category:c.inner?'bore':'outside',feature:c})
  }
  for(let k=0;k<circles.length;k++)candidates.push({item,k,category:'circle',feature:circles[k]})
 }
 const get=({item,k,category})=>category==='circle'?circleFeature(item,k):cylinderFeature(item,k)
 const drawer=document.createElement('section')
 drawer.className='pr-catalog'
 drawer.innerHTML='<div class="pr-guidebar">'+ic('circle-dot',18)+'<b>Kreise und Achsen</b><span class="grow"></span>'+
  button('back','','x','','ib','Zurück zur Auswahl')+'</div>'+
  '<div class="pr-filter"><input type="search" placeholder="Teil oder Ø suchen" aria-label="Teil oder Durchmesser suchen">'+
  choice('category','Elemente filtern',[['all','Alle'],['bore','Bohrungen'],['outside','Zylinder'],['circle','Kreise']],'all')+'</div>'+
  '<div class="pr-found"></div><div class="pr-found-list"></div><div class="pr-pages"></div>'
 host.append(drawer)
 const find=s=>$(s,drawer)
 const category=find('select'),query=find('input')
 const pageSize=48
 let page=0,rows=[]
 function render(){
  const q=query.value.toLocaleLowerCase('de-DE').replace(',','.').trim()
  const kind=category.value
  rows=candidates.filter(r=>{
   if(kind!=='all'&&r.category!==kind&&!(endsOnly&&r.feature.inner===(kind==='bore')))return false
   if(!q||r.item.m.name.toLocaleLowerCase('de-DE').includes(q))return true
   return Number((r.feature.radius*2).toFixed(state.digits)).toString().includes(q)
  })
  const start=page*pageSize,count=rows.length
  find('.pr-found').textContent=count?count+' Treffer · zum Markieren darüberfahren':'Keine passenden Elemente in der aktuellen Ansicht.'
  find('.pr-found-list').innerHTML=rows.slice(start,start+pageSize).map((row,i)=>{
   const f=get(row),end=f.end>=0?' · Stirnkreis '+(f.end+1):''
   const caption=featureTitle(f,state.digits)+(f.kind==='axis'?' × '+value(f.length,'mm',state.digits):'')
   return '<div class="pr-found-row" data-row="'+(i+start)+'"><button type="button" class="pr-ref" data-pr="choose" title="'+h(row.item.m.name)+'">'+
    '<b>'+h(caption)+'</b><small>'+h(row.item.m.name+end)+'</small><small>'+h(xyz(f.point,state.digits))+'</small></button>'+
    button('locate','','focus','','ib','Diesen Bezug zentrieren')+'</div>'
  }).join('')
  find('.pr-found-list').scrollTop=0
  find('.pr-pages').innerHTML=count>pageSize?
   (page>0?button('prev','Zurück'):'')+'<span>Seite '+(page+1)+' / '+Math.ceil(count/pageSize)+'</span>'+(start+pageSize<count?button('next','Weiter'):''):''
 }
 function close(){
  scene.setHover(null)
  drawer.remove()
  $('[data-pr=catalog]',host)?.focus()
 }
 function hover(e){
  const row=e.target.closest('[data-row]')
  if(row)scene.setHover(get(rows[+row.dataset.row]))
 }
 function filter(){page=0;scene.setHover(null);render()}
 drawer.oninput=filter
 find('.pr-found-list').onpointerleave=()=>scene.setHover(null)
 drawer.onpointerover=hover
 drawer.onfocusin=hover
 drawer.onkeydown=e=>{
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}
 }
 drawer.onclick=e=>{
  e.stopPropagation()
  const action=e.target.closest('[data-pr]')?.dataset.pr
  if(action==='back')return close()
  if(action==='next'||action==='prev'){
   page+=action==='next'?1:-1
   scene.setHover(null);render();return
  }
  const row=e.target.closest('[data-row]')
  if(!row||!action)return
  const f=get(rows[+row.dataset.row])
  if(action==='locate'){scene.fit(f.id,f);scene.setHover(f)}
  if(action==='choose'){close();choose(f)}
 }
 render()
 query.focus()
 return close
}

export function recordsDialog(records,{restore,note,refresh}){
 const body='<div class="pr-records"></div><p class="pr-caption">Die Liste bleibt bis zum Schließen des Präzisionsdialogs erhalten. CSV enthält die Einzelwerte und Koordinaten. Die Plattennotiz enthält je Messung den Hauptwert.</p>'
 const foot=button('csv','CSV speichern','download','','btn')+button('note','In Plattennotiz','notebook-pen','','btn')+
  '<span class="grow"></span>'+btn('dismiss','Zurück')
 const d=modal({title:'Messprotokoll',subtitle:'Aktuelle Sitzung · Werte in Modellkoordinaten',width:675,cls:'pr-record-dialog',
  icon:'list-ordered',body,foot,onClose:refresh})
 function render(){
  $('.pr-records',d).innerHTML=records.map((r,i)=>{
   const q=r.payload.values[0],parts=r.payload.points.filter(Boolean).map(f=>f.part+' · '+f.feature)
   return '<div class="pr-record"><div><b>'+h(q.name)+'</b><small>'+h(parts.join(' → '))+'</small></div><strong>'+
    h(value(q.value,q.unit,r.digits))+'</strong>'+button('inspect','','eye',i,'ib','Messung wieder aufrufen')+
    button('delete','','x',i,'ib','Aus dem Protokoll entfernen')+'</div>'
  }).join('')
 }
 d.addEventListener('click',async e=>{
  const target=e.target.closest('[data-pr]')
  if(!target||d.busy)return
  const {pr,key}=target.dataset
  d.busy=true
  try{
   if(pr==='inspect'){const r=records[+key];d.close();restore(r)}
   if(pr==='delete'){records.splice(+key,1);if(records.length)render();else d.close()}
   if(pr==='note'){note(records.map(r=>r.payload));d.close();toast('Messprotokoll an die Plattennotiz angehängt.')}
   if(pr==='csv'){
    const data=precisionCsv(records.map(r=>r.payload))
    if(await api.saveFile({name:'Messprotokoll',format:'csv',data}))toast('Messprotokoll gespeichert.')
   }
  }catch(error){toast(error.message,'error')}finally{d.busy=false}
 })
 render()
}

export function sectionDialog(data,cut,digits,preview){
 const {axis,level,reverse}=cut
 const which='XYZ'[axis],side=reverse?'≥':'≤'
 const subtitle=which+' '+side+' '+value(level,'mm',digits)+' · '+(preview?'Vorschau':'Original')
 const text=row=>row.busy?'Zu viele Schnittsegmente':!row.valid?'Kontur oder Netz prüfen':
  row.contours?row.contours+(row.contours===1?' Kontur':' Konturen'):'Kein Schnitt'
 const rows=data.map(r=>'<div class="pr-cross-row"><div><b>'+h(r.name)+'</b><small>'+h(text(r))+'</small></div>'+
  '<span>'+h(r.valid?value(r.area,'mm²',digits):'–')+'</span><span>'+h(r.length==null?'–':value(r.length,'mm',digits))+'</span></div>')
 const body='<div class="pr-cross-row pr-cross-head"><b>Bauteil</b><span>Fläche</span><span>Randlänge</span></div>'+rows.join('')+
  '<p class="pr-caption">Die Schraffur zeigt Material im geschnittenen Netz. Löcher werden ausgespart. Die Werte gelten je sichtbarem Bauteil. Überlappungen zwischen Teilen und zusätzliche Aussparungsobjekte werden nicht verrechnet.</p>'+
  '<p class="pr-caption">An einem Absatz gilt der Querschnitt von der sichtbaren Seite. Bei offenen oder uneindeutigen Konturen entfällt die Flächenangabe.</p>'
 modal({title:'Querschnitt',subtitle,icon:'scissors',width:670,cls:'pr-cross-dialog',body,
  foot:btn('dismiss','Schließen')+'<button type="submit" class="btn primary">'+ic('download',16)+'CSV speichern</button>',
  submit:async()=>{
   const header=['Teil','Ansicht','Achse','Höhe [mm]','Seite','Geschlossene Konturen','Fläche [mm²]','Randlänge [mm]','Hinweis']
   const rows=data.map(r=>[r.name,preview?'Vorschau':'Original',which,level,side,r.contours,r.area,r.length,text(r)])
   if(await api.saveFile({name:'Querschnitt-'+which,format:'csv',data:csv([header,...rows])}))toast('Querschnitt gespeichert.')
   return false
  }
 })
}
