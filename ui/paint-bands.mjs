import {lx,isEnglish} from './language.mjs'
import {S,$,$$,h,ic,opt,fmt,field,numberInput,toggle,clamp} from './base.mjs'
import {markColor,markLabel} from './paint-brush.mjs'
import {button,selectField,numeric,round,picker,colorPickers,resolutionChoice} from './paint-form.mjs'
import {bandLayout} from '../core/paint-masks.mjs'
import {stencilFrame} from '../core/paint-stencil.mjs'

const directions=[[2,'Z · Höhe'],[0,'X · Breite'],[1,'Y · Tiefe'],['xz','Schräg · X/Z'],['yz','Schräg · Y/Z'],['xy','Schräg · X/Y']]
export function bandEditor({fields,models,kind,queue}){
 const marks=kind==='color'?S.tools.slice(0,4).map((_,i)=>i+1):[1,2]
 if(marks.length===1)marks.push(0)
 const rows=marks.map(value=>({width:1,value}))
 fields.innerHTML='<div class="grid2">'+selectField('direction',lx('Ausrichtung'),directions,2)+numeric('repeat',lx('Wiederholungen'),2,1,128,'×',1)+'</div>'+
 '<div class="paint-slant" hidden>'+numeric('slant',lx('Neigung'),30,-89,89,'°')+'</div>'+
 '<div class="paint-bounds">'+numeric('lo',lx('Von'),0,-100000,100000)+numeric('hi',lx('Bis'),1,-100000,100000)+button('extent','expand','','outline',lx('Gesamte Auswahl abdecken'))+'</div>'+
 '<div class="paint-strip-box"><div class="paint-strip"></div><small class="paint-widths"></small></div>'+
 ('<div class="line"><strong>'+lx('Muster')+'</strong><span class="grow"></span>')+button('equal','equal',lx('Gleich breit'),'small ghost')+button('add','plus',lx('Band'),'small outline')+'</div>'+
 '<div class="paint-band-list"></div>'+
 '<div class="line">'+toggle('fit',true,isEnglish()?'Fit to range':'Einpassen','',lx('Skaliert die Bandbreiten im gleichen Verhältnis auf den gewählten Bereich.'))+
 toggle('reverse',false,lx('Umkehren'),'',lx('Beginnt am oberen Ende des Bereichs.'))+'</div>'+
 '<p class="paint-explain"></p>'+resolutionChoice()+
 ('<p class="paint-note">'+lx('Die Bänder färben die Oberfläche. Für einen durchgehenden Filamentwechsel auf einer ganzen Schicht die Druckvorschau verwenden.')+'</p>')
 const by=name=>$('[name="'+name+'"]',fields)
 const strip=$('.paint-strip',fields),label=$('.paint-widths',fields)
 const list=$('.paint-band-list',fields)
 function axis(){
  const direction=by('direction').value
  if(direction.length===1)return +direction
  const t=+by('slant').value*Math.PI/180,s=Math.sin(t),c=Math.cos(t)
  return direction==='xz'?[s,0,c]:direction==='yz'?[0,s,c]:[s,c,0]
 }
 function extent(){
  const dir=axis(),angled=Array.isArray(dir)
  $('.paint-slant',fields).hidden=!angled
  let low=Infinity,high=-Infinity
  for(const {points:p} of models){
   for(let i=0;i<p.length;i+=3){
    const t=angled?p[i]*dir[0]+p[i+1]*dir[1]+p[i+2]*dir[2]:p[i+dir]
    low=Math.min(low,t);high=Math.max(high,t)
   }
  }
  by('lo').value=Math.floor(low*1000)/1000
  by('hi').value=Math.ceil(high*1000)/1000
 }
 function current(){
  const fit=by('fit').checked
  const lo=+by('lo').value,hi=+by('hi').value
  return {axis:axis(),lo,hi,fit,pattern:rows.map(r=>({...r})),repeat:+by('repeat').value,reverse:by('reverse').checked,resolution:+by('resolution').value}
 }
 function widths(){
  const {lo,hi,repeat,fit}=current()
  const total=rows.reduce((sum,r)=>sum+r.width,0)
  return fit?(hi-lo)/(total*repeat):1
 }
 function showRows(){
  const fit=by('fit').checked
  list.innerHTML=rows.map(({value,width},i)=>
   '<div class="paint-band-row" data-pos="'+i+'">'+picker(kind,'mark'+i,value,{keep:true})+
   numberInput('width'+i,width,.001,100000,'any',fit?'×':'mm','required aria-label="Breite von Band '+(i+1)+'"')+
   button('up','arrow-up','','tiny',lx('Band nach oben verschieben'))+
   button('remove','x','','tiny',lx('Band entfernen'))+'</div>').join('')
  $('[data-paint-cmd=up]',list).disabled=true
  $('[data-paint-cmd=add]',fields).disabled=rows.length>=32
  for(const b of $$('[data-paint-cmd=remove]',list))b.disabled=rows.length===1
  $('.paint-explain',fields).textContent=fit?
   lx('Die Werte geben das Verhältnis der Breiten an. Ziehe die Trennlinien im Muster, um es anzupassen.'):
   lx('Feste Breiten in Millimetern. Das letzte Band endet spätestens an der Obergrenze. Freie Bereiche bleiben unverändert.')
  colorPickers(list,kind)
 }
 function showStrip(){
  const settings=current()
  try{
   const schedule=bandLayout(settings),span=settings.hi-settings.lo
   const smallest=Math.min(...schedule.map(b=>b.hi-b.lo))
   const range=schedule.reduce((sum,b)=>sum+b.hi-b.lo,0)
   label.textContent=schedule.length+' '+(schedule.length===1?lx('Band'):lx('Bänder'))+' · '+fmt(range,2)+' mm · min. '+fmt(smallest,3)+' mm'
   label.classList.toggle('paint-warning',smallest<settings.resolution*1.5)
   const scale=widths()
   strip.innerHTML=schedule.map(({lo,hi,value})=>{
    const col=value>0?markColor(kind,value):'transparent'
    return '<span class="'+(value>0?'':'paint-void')+'" style="left:'+100*(lo-settings.lo)/span+'%;width:'+100*(hi-lo)/span+'%;--ink:'+col+'" data-tip="'+h(markLabel(kind,value)+' · '+fmt(hi-lo,3)+' mm')+'"></span>'
   }).join('')
   let sum=0,last=-1
   for(let i=0;i<rows.length-1;i++){
    sum+=rows[i].width
    const part=sum*scale/span
    if(part>=.996||part<=.004||part-last<.03)continue
    last=part
    const handle=document.createElement('i')
    handle.dataset.boundary=String(i)
    handle.style.left=(settings.reverse?1-part:part)*100+'%'
    handle.title=lx('Bandbreiten ziehen')
    strip.append(handle)
   }
  }catch(error){strip.replaceChildren();label.textContent=error.message}
 }
 function update(){showStrip();queue()}
 let drag=null
 strip.addEventListener('pointerdown',e=>{
  const handle=e.target.closest('[data-boundary]')
  if(!handle||e.button!==0)return
  const i=+handle.dataset.boundary,opts=current()
  drag={id:e.pointerId,x:e.clientX,i,a:rows[i].width,b:rows[i+1].width,
   unit:(opts.reverse?-1:1)*(opts.hi-opts.lo)/strip.clientWidth/widths()}
  strip.setPointerCapture(e.pointerId);e.preventDefault()
 })
 strip.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return
  const {i,x,a,b,unit}=drag
  const left=round(clamp(a+(e.clientX-x)*unit,.001,a+b-.001))
  by('width'+i).value=rows[i].width=left
  by('width'+(i+1)).value=rows[i+1].width=round(a+b-left)
  update()
 })
 strip.addEventListener('lostpointercapture',()=>{drag=null})
 fields.addEventListener('input',e=>{
  const el=e.target,key=el.name
  if(!key)return
  if(key==='direction'||key==='slant')extent()
  else if(key==='fit'){
   // Change the unit without changing the displayed footprint.
   if(!el.checked){
    const sum=rows.reduce((v,r)=>v+r.width,0)
    const factor=(+by('hi').value-+by('lo').value)/sum/+by('repeat').value
    if(Number.isFinite(factor)&&factor>0)for(const r of rows)r.width=Math.max(.001,round(r.width*factor))
   }
   showRows()
  }else if(key.startsWith('mark'))rows[+key.slice(4)].value=+el.value
  else if(key.startsWith('width'))rows[+key.slice(5)].width=+el.value
  update()
 })
 fields.addEventListener('click',e=>{
  const button=e.target.closest('[data-paint-cmd]'),key=button?.dataset.paintCmd
  if(!key)return
  const i=+button.closest('[data-pos]')?.dataset.pos
  if(key==='extent')extent()
  else if(key==='equal'){
   const width=by('fit').checked?1:round((+by('hi').value-+by('lo').value)/+by('repeat').value/rows.length)
   for(const r of rows)r.width=Math.max(.001,width)
  }else if(key==='add'&&rows.length<32){
   const last=rows.at(-1),value=marks[(marks.indexOf(last.value)+1)%marks.length]
   rows.push({width:last.width,value})
  }else if(key==='remove'&&rows.length>1)rows.splice(i,1)
  else if(key==='up'&&i>0)[rows[i-1],rows[i]]=[rows[i],rows[i-1]]
  else return
  showRows();update()
  if(key==='add')list.scrollTop=list.scrollHeight
 })
 extent();showRows();showStrip()
 return {options:current,frame:()=>stencilFrame(by('direction').value==='1'||by('direction').value==='yz'?'right':'front')}
}
