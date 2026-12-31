import {S,api,$,$$,btn,h,ic,chip,opt,call,field,modal,confirmFoot,clamp,fmt,toast,color,err,shortMat} from './base.mjs'
import {grouped,combined} from './document.mjs'
import {roles} from '../core/motion.mjs'
import {footprint,project,paint,nearestPath,scaleTick} from '../core/imprint.mjs'
const key=(id,icon,label,cls='')=>'<button type="button" class="ib '+cls+'" aria-label="'+h(label)+'" data-tip="'+h(label)+'" data-lens="'+id+'">'+ic(icon,17)+'</button>'
const action=(id,icon,label,cls='')=>'<button type="button" class="btn '+cls+'" data-lens="'+id+'">'+ic(icon,16)+h(label)+'</button>'
const flag=(name,label,checked=false)=>'<label class="row"><input type="checkbox" name="'+name+'" '+(checked?'checked':'')+'>'+h(label)+'</label>'
const signed=value=>(value>.0001?'+':'')+fmt(Math.abs(value)<.0001?0:value,3)
function describe(p,lens){
 if(!lens)return ''
 const list=[...lens.filaments].sort(([a],[b])=>a-b)
 const line=(n,v)=>'<div class="row">'+chip(p.tools[n]?.color,n+1,'xs')+'<span class="grow ellipsis">'+h(shortMat(p.tools[n]?.type||p.tools[n]?.material)||'Filament')+'</span><span>'+fmt(v/1000,2)+' m</span></div>'
 const dims=fmt(lens.bounds.w,2)+' × '+fmt(lens.bounds.h,2)+' mm'
 const width=fmt(lens.minWidth,3)+(Math.abs(lens.maxWidth-lens.minWidth)>.001?' – '+fmt(lens.maxWidth,3):'')+' mm'
 return '<div class="lens-kpis"><div><span>Außenmaße</span><b>'+dims+'</b></div><div><span>Bahnbreite</span><b>'+width+'</b></div></div><div class="lens-list">'+list.map(([n,v])=>line(n,v)).join('')+'</div>'
}
function tests(results){
 const first=results[0],value=first.decoded
 const exact=value!=null
 const same=results.filter(v=>v.decoded===value).length
 const spool=value?.startsWith('slicer-spool:')&&S.inventory?.spools?.find(s=>s.id===value.slice('slicer-spool:'.length))
 const state=exact?(same===3?'Alle drei Breiten lesbar':'Code erkannt'):'Kein sicherer Treffer'
 return '<div class="lens-check '+(exact?'found':'')+'"><b>'+ic(exact?'scan-line':'scan-qr-code',17)+state+'</b>'+
 (exact?'<p class="lens-decoded">'+h(value)+'</p>'+(spool?btn('spoolDetail',spool.name,'spool','small full',spool.id):''):'<p>Code mit etwas Rand ins Bild zoomen. Filamentfarben, Größe und Schicht prüfen.</p>')+
 '<div class="lens-trials">'+results.map(v=>'<div class="row"><span class="grow">'+signed(v.width)+' mm</span><span>'+(v.decoded==null?'Kein Treffer':v.decoded===value||value==null?'Gelesen':'Anderer Code')+'</span></div>').join('')+'</div></div>'
}
const startMessage='Einen Code ins Bild nehmen. Der Test liest die Filamentfarben in mehreren Auflösungen und variiert die Bahnbreite um ±0,06 mm.'
function makeUI(choices,n){
 const head='<div class="lens-bar"><div class="lens-face">'+key('top','arrow-down','Von oben')+key('bottom','arrow-up','Von unten · gespiegelt')+'</div><span class="lens-direction"></span><span class="grow"></span><div class="lens-zoom">'+key('out','minus','Verkleinern')+'<span>100 %</span>'+key('in','plus','Vergrößern')+key('fit','maximize','Einpassen')+'</div>'+key('measure','ruler','Abstand zwischen zwei Punkten messen')+key('grid','grid-2x2','Raster einblenden')+'</div>'
 const layer='<div class="lens-range">'+key('first','arrow-down-to-line','Erste Schicht')+key('prev','chevron-left','Vorherige Schicht')+
 '<input type="range" min="1" max="'+n+'" step="1" name="layer" aria-label="Schicht wechseln">'+key('next','chevron-right','Nächste Schicht')+key('last','arrow-up-to-line','Letzte Schicht')+
 '<input type="number" min="1" max="'+n+'" step="1" name="index" aria-label="Schichtnummer"><span> / '+n+'</span><span class="lens-z"></span></div>'
 const stage='<div class="lens-frame">'+head+'<div class="lens-sheet"><canvas aria-label="Schnitt durch die gewählte Schicht" tabindex="0"></canvas><canvas class="lens-overlay" aria-hidden="true"></canvas><div class="lens-empty" hidden></div></div><div class="lens-insight"></div>'+layer+'</div>'
 const crop=choices.length>1?field('Ausschnitt','<select name="crop">'+opt('','Gesamte Schicht')+choices.map((o,i)=>opt(i,(i+1)+' · '+o.name)).join('')+'</select>'):''
 const controls='<div class="lens-settings">'+crop+'<div class="grid2">'+
 field('Darstellung','<select name="mode">'+opt('tool','Filament')+opt('role','Linientyp')+opt('track','Einzelbahnen')+'</select>')+
 field('Breite','<select name="flow">'+opt('code','G-Code')+opt('volume','Aus Fluss')+'</select>')+'</div>'+
 '<div class="lens-width"><div class="row"><span class="grow">Breite anpassen</span><strong>0 mm</strong>'+key('reset','rotate-ccw','Zusatzbreite zurücksetzen')+'</div><input name="delta" aria-label="Zusatzbreite in Millimetern" type="range" min="-16" max="16" value="0" step="1"><div class="row"><small>−0,16 mm</small><span class="grow"></span><small>+0,16 mm</small></div></div>'+
 flag('aux','Stützen, Rand und Spülturm')+'<small class="lens-why"></small></div>'
 const qr='<section class="lens-qr">'+action('scan','scan-qr-code','QR-Code prüfen','full')+'<div class="lens-result" aria-live="polite">'+h(startMessage)+'</div><small>Digitale Näherung. Oberfläche, Licht und Material beeinflussen die Lesbarkeit am Druck.</small></section>'
 return stage+'<div class="lens-side"><section class="lens-details"></section>'+controls+qr+'</div>'
}
export function imprint(){
 const p=S.preview,ui=call('previewState')
 if(!p||!ui||S.view!=='preview')return
 call('stopPreview')
 const choices=p.external?[]:grouped(S.models.filter(m=>m.role==='part'&&m.printable)).map(list=>({name:list[0].name,box:combined(list)}))
 const n=p.layers.length
 let layer=ui.high,model,map,request,disposed=false,worker,view={zoom:1,bottom:false},widthDelta=0
 let measure=false,grid=false,marks=[],last=null,drag=null,quad
 const foot='<span class="grow">'+action('png','image-down','PNG speichern')+'</span>'+confirmFoot('Schicht anzeigen','layers')
 const d=modal({title:'Schichtlupe',subtitle:p.name,body:makeUI(choices,n),foot,cls:'imprint',width:1160,icon:'microscope',submit:()=>{call('seekLayer',layer)},onClose:()=>{
  disposed=true
  watch.disconnect();cancelAnimationFrame(request);worker?.terminate()
 }})
 const get=sel=>$(sel,d),field=name=>get('[name="'+name+'"]'),control=id=>get('[data-lens="'+id+'"]')
 const sheet=get('.lens-sheet'),canvas=get('canvas'),overlay=get('.lens-overlay')
 const ctx=canvas.getContext('2d',{alpha:false}),out=overlay.getContext('2d')
 const result=get('.lens-result'),info=get('.lens-insight')
 const colors=p.tools.map(x=>color(x.color))
 const palettes={role:(tool,role)=>roles[role]?.[1]||'#888888',tool:tool=>colors[tool]||'#889ba4'}
 let ratio=1,w=0,height=0
 function invalidate(){
  worker?.terminate();worker=null
  control('scan').disabled=!model
  result.innerHTML=h(startMessage);quad=null
 }
 function select(index,reset=true){
  layer=clamp(Math.round(index),0,n-1)
  field('layer').value=field('index').value=layer+1
  const byFlow=field('flow').value==='volume'
  const val=field('crop')?.value
  const crop=val!=null&&val!==''?choices[+val]?.box:null
  try{model=footprint(p,layer,{byFlow,includeAuxiliary:field('aux').checked,crop})}
  catch(e){model=null;toast(err(e),'error')}
  get('.lens-z').textContent='Z '+fmt(p.layers[layer].z,3)+' mm'
  get('.lens-details').innerHTML=describe(p,model)
  get('.lens-why').textContent=byFlow?'Näherung aus Materialfluss, Tempo und Höhe. Bei fehlenden Angaben gilt die Breite im G-Code.':'Breite aus G-Code-Hinweisen oder Düsendurchmesser. Änderungen gelten nur in der Lupe.'
  get('.lens-empty').hidden=!!model
  get('.lens-empty').textContent='Keine sichtbare Bahn in dieser Schicht.'
  for(const name of ['png','fit','out','in','measure','grid'])control(name).disabled=!model
  for(const name of ['first','prev'])control(name).disabled=!layer
  for(const name of ['last','next'])control(name).disabled=layer===n-1
  if(reset)view={zoom:1,bottom:view.bottom}
  marks=[];last=null
  invalidate();schedule()
 }
 function paintAt(target,projection){
  const bg=getComputedStyle(d).getPropertyValue('--base').trim()
  paint(target,model,projection,{palette:field('mode').value==='role'?palettes.role:palettes.tool,background:bg,widthDelta,edges:field('mode').value==='track'})
 }
 function schedule(){
  cancelAnimationFrame(request)
  request=requestAnimationFrame(draw)
 }
 function draw(){
  if(disposed||!w||!height)return
  map=model?project(model.bounds,{...view,w,h:height}):null
  if(model)paintAt(ctx,map)
  else ctx.clearRect(0,0,w,height)
  get('.lens-zoom span').textContent=fmt(view.zoom*100,0)+' %'
  get('.lens-direction').textContent=view.bottom?'Unterseite':'Oberseite'
  for(const [id,active] of Object.entries({top:!view.bottom,bottom:view.bottom,measure,grid})){
   const b=control(id);b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))
  }
  canvas.style.cursor=measure?'crosshair':drag?'grabbing':'grab'
  annotate()
 }
 function resize(){
  const rect=sheet.getBoundingClientRect()
  if(!rect.width||!rect.height)return
  ratio=Math.min(3,Math.max(1.5,devicePixelRatio),3200/Math.max(rect.width,rect.height))
  w=canvas.width=overlay.width=Math.round(rect.width*ratio)
  height=canvas.height=overlay.height=Math.round(rect.height*ratio)
  invalidate();draw()
 }
 const watch=new ResizeObserver(resize);watch.observe(sheet)
 function annotate(){
  out.setTransform(1,0,0,1,0,0);out.clearRect(0,0,w,height)
  info.textContent=''
  if(!map)return
  const css=getComputedStyle(d)
  const ink=css.getPropertyValue('--text').trim(),base=css.getPropertyValue('--base').trim()
  const scale=map.s/ratio
  const maxY=height/ratio
  out.scale(ratio,ratio)
  const line=(x,y,X,Y)=>{out.beginPath();out.moveTo(x,y);out.lineTo(X,Y);out.stroke()}
  const screen=pair=>map.screen(...pair).map(t=>t/ratio)
  const card=(x,y,text)=>{
   out.font='600 11px Inter, sans-serif'
   const l=out.measureText(text).width
   x=clamp(x,12+l/2,w/ratio-l/2-12);y=clamp(y,14,maxY-15)
   out.fillStyle=base;out.beginPath();out.roundRect(x-l/2-7,y-10,l+14,21,5);out.fill()
   out.textAlign='center';out.fillStyle=ink;out.fillText(text,x,y+4)
  }
  if(grid){
   const b=map.range
   const tick=scaleTick(26/scale)
   out.lineWidth=1;out.strokeStyle=ink;out.globalAlpha=.22
   for(let i=0,x=Math.ceil(b.minX/tick)*tick;x<=b.maxX&&i<300;i++,x+=tick){let [a]=screen([x,0]);line(a,0,a,maxY)}
   for(let i=0,y=Math.ceil(b.minY/tick)*tick;y<=b.maxY&&i<300;i++,y+=tick){let [,a]=screen([0,y]);line(0,a,w/ratio,a)}
   out.globalAlpha=1
  }
  const span=scaleTick(40/scale)
  out.lineWidth=1.5;out.strokeStyle=ink
  const next=18+span*scale
  line(18,maxY-16,next,maxY-16);line(18,maxY-20,18,maxY-13);line(next,maxY-20,next,maxY-13)
  card((18+next)/2,maxY-32,fmt(span,4)+' mm')
  if(quad){
   out.save()
   out.lineWidth=2;out.strokeStyle='#167aff';out.setLineDash([6,4])
   out.beginPath()
   for(const p of quad)out.lineTo(...screen(p))
   out.closePath();out.stroke();out.restore()
  }
  const delta=marks[1]||last
  if(measure&&marks.length){
   const a=screen(marks[0])
   if(delta){
    const b=screen(delta)
    out.strokeStyle='#1668e4';out.lineWidth=4;line(...a,...b)
    out.strokeStyle='#fff';out.lineWidth=1;line(...a,...b)
    const dx=delta[0]-marks[0][0],dy=delta[1]-marks[0][1]
    const len=Math.hypot(dx,dy)
    card((a[0]+b[0])/2,(a[1]+b[1])/2-18,fmt(len,3)+' mm')
    info.textContent='Abstand '+fmt(len,3)+' mm   ·   ΔX '+signed(dx)+'   ΔY '+signed(dy)+' mm'
   }
   for(const pos of marks){
    out.fillStyle='#fff';out.strokeStyle='#1668e4';out.lineWidth=2;out.beginPath();out.arc(...screen(pos),4,0,Math.PI*2);out.fill();out.stroke()
   }
  }
  if(!info.textContent){
   if(measure)info.textContent=marks.length?'Endpunkt anklicken':'Zwei Punkte für den Abstand anklicken'
   else if(last&&!drag){
    const hit=nearestPath(model,...last,2/scale)
    info.textContent='X '+fmt(last[0],2)+'   Y '+fmt(last[1],2)+' mm'+(hit?'   ·   '+(roles[hit.role]?.[0]||'Bahn')+'   ·   '+fmt(hit.width,3)+' mm   ·   '+fmt(hit.speed)+' mm/s   ·   Platz '+(hit.tool+1):'')
   }else info.textContent=fmt(model.count,0)+' Abschnitte   ·   Rad zum Zoomen, ziehen zum Verschieben'
  }
 }
 function zoom(mult,x=w/2,y=height/2){
  if(!map)return
  const [a,b]=map.world(x,y),z=clamp(view.zoom*mult,.4,75)
  const ratio=view.zoom/z
  view={...view,zoom:z,x:a-(a-map.x)*ratio,y:b-(b-map.y)*ratio}
  invalidate();draw()
 }
 function pointer(e){
  const r=canvas.getBoundingClientRect()
  return [(e.clientX-r.left)*w/r.width,(e.clientY-r.top)*height/r.height]
 }
 canvas.onwheel=e=>{
  e.preventDefault()
  zoom(Math.exp(clamp(-e.deltaY*.0019,-.55,.55)),...pointer(e))
 }
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.ondblclick=()=>{if(!measure)act('fit')}
 canvas.onpointerdown=e=>{
  if(!map)return
  const [x,y]=pointer(e)
  if(measure&&e.button===0){
   if(marks.length>=2)marks=[]
   marks.push(map.world(x,y));last=null
   annotate();return
  }
  drag={x,y,ox:map.x,oy:map.y}
  canvas.setPointerCapture(e.pointerId)
 }
 canvas.onpointermove=e=>{
  if(!map)return
  const [x,y]=pointer(e)
  last=map.world(x,y)
  if(drag){
   view.x=drag.ox-(x-drag.x)/map.s
   view.y=drag.oy-(y-drag.y)/map.sy
   invalidate();schedule()
  }else if(model.count<110000||measure)annotate()
 }
 canvas.onlostpointercapture=canvas.onpointerup=()=>{drag=null;schedule()}
 canvas.onpointerleave=()=>{last=null;annotate()}
 canvas.onkeydown=e=>{
  const id={ArrowLeft:'prev',ArrowRight:'next',ArrowUp:'next',ArrowDown:'prev',Home:'first',End:'last','+':'in','-':'out','0':'fit'}[e.key]
  if(id){e.preventDefault();act(id)}
 }
 function scan(){
  if(!model||!map)return
  invalidate();annotate()
  control('scan').disabled=true;result.textContent='Bild wird berechnet …'
  const k=1250/Math.max(w,height)
  const settings={...view,w:Math.round(w*k),h:Math.round(height*k)}
  const thread=worker=new Worker(new URL('./imprint-worker.mjs',import.meta.url),{type:'module'})
  const done=()=>{
   thread.terminate()
   if(worker===thread)worker=null
   control('scan').disabled=!model
  }
  thread.onmessage=({data})=>{
   if(disposed||thread!==worker)return
   if(data.progress){result.textContent='Lesetest '+data.progress+' / 3';return}
   done()
   if(data.error)result.textContent=data.error
   else {result.innerHTML=tests(data.results);quad=data.results[0].points;annotate()}
  }
  thread.onerror=()=>{done();result.textContent='Lesetest konnte nicht ausgeführt werden.'}
  thread.postMessage({model:{paths:model.paths.slice(),bounds:model.bounds},settings,colors,widthDelta})
 }
 async function exportImage(){
  if(!model)return
  const target=document.createElement('canvas'),k=3200/Math.max(w,height)
  target.width=Math.round(w*k);target.height=Math.round(height*k)
  const snap=project(model.bounds,{...view,w:target.width,h:target.height})
  paintAt(target.getContext('2d',{alpha:false}),snap)
  const blob=await new Promise(resolve=>target.toBlob(resolve))
  if(!blob)throw Error('PNG-Bild konnte nicht erzeugt werden.')
  const name=p.name+' · Schicht '+(layer+1)+(view.bottom?' von unten':'')
  if(await api.saveFile({name,format:'png',data:new Uint8Array(await blob.arrayBuffer())}))toast('Schicht als PNG gespeichert.')
 }
 async function act(id){
  if(id==='first'||id==='last'||id==='next'||id==='prev'){
   select(id==='first'?0:id==='last'?n-1:layer+(id==='next'?1:-1),view.zoom===1&&view.x==null)
   return
  }
  if(id==='png')return exportImage()
  if(id==='scan')return scan()
  if(id==='grid'){grid=!grid;draw();return}
  if(id==='measure'){measure=!measure;marks=[];draw();return}
  if(id==='in'||id==='out'){zoom(id==='in'?1.5:1/1.5);return}
  if(id==='fit')view={zoom:1,bottom:view.bottom}
  if(id==='top'||id==='bottom')view.bottom=id==='bottom'
  if(id==='reset'){field('delta').value=0;updateWidth();return}
  invalidate();draw()
 }
 function updateWidth(){
  widthDelta=Number(field('delta').value)/100
  get('.lens-width strong').textContent=signed(widthDelta)+' mm'
  invalidate();schedule()
 }
 field('delta').oninput=updateWidth
 field('mode').onchange=schedule
 field('layer').oninput=e=>select(+e.target.value-1,view.zoom===1&&view.x==null)
 field('index').onchange=e=>select(+e.target.value-1,view.zoom===1&&view.x==null)
 field('index').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();e.target.blur()}}
 field('aux').onchange=()=>select(layer)
 field('flow').onchange=()=>select(layer,false)
 if(field('crop'))field('crop').onchange=()=>select(layer)
 d.addEventListener('click',e=>{
  const b=e.target.closest('[data-lens]')
  if(b&&!b.disabled)act(b.dataset.lens).catch(e=>toast(err(e),'error'))
 })
 select(layer);resize()
 return d
}
