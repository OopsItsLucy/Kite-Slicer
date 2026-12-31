import {S,$,field,fmt} from './base.mjs'
import {button,selectField,picker} from './paint-form.mjs'
import {codeGrid,codeOptions} from '../core/paint-qr.mjs'

const levels=[['L','L · Niedrig'],['M','M · Mittel'],['Q','Q · Hoch'],['H','H · Sehr hoch']]
function lightness(hex){
 const n=parseInt(hex.slice(1),16)
 const [r,g,b]=[n>>16,(n>>8)&255,n&255].map(v=>(v/255)**2.2)
 return .2126*r+.7152*g+.0722*b
}
function contrast(a,b){
 const levels=[a,b].map(n=>lightness(S.tools[n-1].color)+.05)
 return Math.max(...levels)/Math.min(...levels)
}

// Read only the rendered geometry. The selection box, SVG overlay and source
// matrix cannot be visible to the reader. Transform the projected crop back
// to the module orientation before sampling at several optical scales.
function capture({canvas,x,y,size,angle}){
 const factor=canvas.width/canvas.clientWidth
 if(!Number.isFinite(size*factor)||size<1)throw Error('Das Motiv ist zu klein für die Vorschau.')
 const w=Math.min(1060,Math.max(260,Math.round(size*factor)))
 const out=new OffscreenCanvas(w,w),ctx=out.getContext('2d',{alpha:false})
 ctx.fillStyle='#fff'
 ctx.fillRect(0,0,w,w)
 ctx.translate(w/2,w/2)
 ctx.rotate(angle*Math.PI/180)
 const k=w/(size*factor)
 ctx.scale(k,k)
 ctx.drawImage(canvas,-x*factor,-y*factor)
 return out
}

export function codeEditor(root,{base,mark,scene}){
 root.innerHTML=field('Inhalt','<textarea rows="2" name="qrPayload" maxlength="580" spellcheck="false">Werkstatt 01</textarea>')+
 '<div class="grid2">'+selectField('correction','Fehlerkorrektur',levels,'M')+
 field('Hintergrund',picker('color','paper',0,{keep:true}))+'</div>'+
 '<div class="line paint-code-size"><span></span>'+
 button('read-code','scan-line','Code prüfen','outline small')+'</div>'+
 '<output class="paint-code-report" aria-live="polite"></output>'+
 '<p class="paint-explain">Vier Module Rand je Seite. Vertrauliche Angaben weglassen.</p>'
 const by=name=>$('[name="'+name+'"]',root)
 const read=$('[data-paint-cmd=read-code]',root)
 const size=$('.paint-code-size span',root),report=$('output',root)
 let previous,grid,stamp=0,active=false
 function prepare(){
  if(!+mark.value||+mark.value===base){
   const slots=S.tools.map((_,i)=>i+1).sort((a,b)=>contrast(b,base)-contrast(a,base))
   mark.value=slots[0]
  }
 }
 function output(text,level=''){
  report.textContent=text
  report.className='paint-code-report '+level
 }
 function reset(){
  active=false;stamp++
  size.textContent=''
  read.disabled=true;output('')
 }
 function options(width){
  const payload=by('qrPayload').value,correction=by('correction').value
  if(payload!==previous?.payload||correction!==previous?.correction){
   grid=codeGrid(payload,correction)
   previous={payload,correction}
  }
  if(S.tools.length<2)throw Error('Für einen farbigen QR-Code einen zweiten Filamentplatz einrichten.')
  const ink=+mark.value,paper=+by('paper').value
  if(paper>=0&&(ink||base)===(paper||base))throw Error('Für den Code zwei unterschiedliche Filamente wählen.')
  return codeOptions(grid,width,ink,paper)
 }
 function ready(width){
  active=true;read.disabled=false
  const p=width/grid.width
  const paper=+by('paper').value,ink=+mark.value
  size.textContent=(grid.width-8)+' × '+(grid.width-8)+' · '+fmt(p,2)+' mm je Modul'
  const tips=[]
  if(p<2*S.meta.nozzle)tips.push('Kleine Module für diese Düse. Breite erhöhen oder Text kürzen.')
  if(paper>=0&&contrast(ink||base,paper||base)<3)tips.push('Der Farbkontrast ist gering.')
  output(tips.join(' '),tips.length?'warn':'')
 }
 read.addEventListener('click',async()=>{
  if(!active)return
  const ticket=++stamp
  read.disabled=true
  output('Gerenderte Fläche wird geprüft …')
  try{
   const raster=capture(scene())
   const {readQR}=await import('./qr-read.mjs')
   if(ticket!==stamp||!root.isConnected)return
   const result=readQR(raster)
   if(result?.decoded===previous.payload)output('In der Modellvorschau lesbar. Nach dem Slicen die gedruckten Bahnen prüfen.','ok')
   else output('Vorschau nicht eindeutig lesbar. Kontrast, Breite und freie Ränder prüfen.','warn')
  }catch(e){if(ticket===stamp)output(e.message,'warn')}
  finally{if(ticket===stamp)read.disabled=false}
 })
 return {prepare,options,ready,reset}
}
