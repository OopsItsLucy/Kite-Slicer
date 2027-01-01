import {lx,numberLocale,isEnglish,message} from './language.mjs'
export const api=window.slicer
export const $=(selector,root=document)=>root.querySelector(selector)
export const $$=(selector,root=document)=>[...root.querySelectorAll(selector)]
export const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n))
export const uid=()=>crypto.randomUUID()
export const pad=n=>String(n).padStart(2,'0')
export const now=()=>Date.now()
export const fmt=(n,d=1)=>Number.isFinite(+n)?(+n).toLocaleString(numberLocale(),{maximumFractionDigits:d}):'–'
export const cleanName=(s='')=>s.replace(/\.[a-z0-9]{1,6}$/i,'').replace(/_/g,' ')
export const shortMat=s=>String(s||'').replace(/\s*@.*$/,'').replace(/^Generic /,'')
export const shortProcess=s=>isEnglish()?String(s||'').replace(/\s*@.*$/,'').replace(/(\d)\.(\d+)mm/,'$1.$2 mm'):String(s||'').replace(/\s*@.*$/,'').replace(/(\d)\.(\d+)mm/,'$1,$2 mm').replace('Fine','Fein').replace('High Quality','Hohe Qualität').replace('Extra Draft','Grob').replace('Draft','Entwurf')
export const time=(seconds,full=false)=>{
 if(!Number.isFinite(seconds)||seconds<=0)return '–'
 let s=Math.round(seconds),h=Math.floor(s/3600),m=Math.floor(s/60)%60
 if(full)return (h?pad(h)+':':'')+pad(m)+':'+pad(s%60)
 return h>0?h+' h '+pad(m)+' min':m>0?m+' min':s+' s'
}
export const date=(ms=Date.now(),withTime=false)=>new Intl.DateTimeFormat(numberLocale(),{day:'2-digit',month:'2-digit',year:'numeric',...(withTime?{hour:'2-digit',minute:'2-digit'}:{})}).format(new Date(ms))
export const money=n=>new Intl.NumberFormat(numberLocale(),{style:'currency',currency:'EUR'}).format(Number(n)||0)
export const grams=n=>fmt(n,n>=100?0:n>=10?1:2)+' g'
export const h=s=>String(s??'').replace(/[<>&"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[v])
export const color=(x,f='#72b5c8')=>/^#[0-9a-f]{6}$/i.test(x)?x:f
export function readable(hex){
 const c=parseInt(color(hex).slice(1),16)
 return (c>>16)*.299+((c>>8)&255)*.587+(c&255)*.114>152?'#102128':'#ffffff'
}
const aliases={'scan-triangle':'triangle-right'}
const symbols=new Map()
export async function loadIcons(){
 const svg=await (await fetch('/assets/icons.svg')).text()
 for(const m of svg.matchAll(/<symbol id="([a-z0-9-]+)"[^>]*>([\s\S]*?)<\/symbol>/g))symbols.set(m[1],m[2].trim())
 for(const [name,svg] of symbols){
  let resolved=svg
  for(let i=0;i<5&&resolved.includes('<use ');i++)resolved=resolved.replace(/<use href="#([a-z0-9-]+)"\s*\/>/g,(_,id)=>symbols.get(id)||'')
  if(resolved!==svg)symbols.set(name,resolved)
 }
}
export const ic=(name,size=18,cls='')=>{
 if(!name)return ''
 const symbol=symbols.get(aliases[name]||name)
 return '<svg class="icon '+cls+'" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"'+(!symbol?' data-missing="'+h(name)+'"':'')+'>'+(symbol||symbols.get('circle')||'')+'</svg>'
}
export const act=(a,v='',title='')=>' data-a="'+h(a)+'" data-v="'+h(v)+'"'+(title?' aria-label="'+h(title)+'" data-tip="'+h(title)+'"':'')
export const btn=(a,label,icon='',cls='',v='',tip='',disabled=false)=>'<button type="button" class="btn '+cls+'"'+act(a,v,tip)+(disabled?' disabled':'')+'>'+ic(icon,16)+h(label)+'</button>'
export const ib=(a,icon,tip,v='',cls='',disabled=false)=>'<button type="button" class="ib '+cls+'"'+act(a,v,tip)+(disabled?' disabled':'')+'>'+ic(icon)+'</button>'
export const tag=(label,cls='')=>'<span class="tag '+cls+'">'+h(label)+'</span>'
export const opt=(value,label,current='')=>'<option value="'+h(value)+'"'+(String(current)===String(value)?' selected':'')+'>'+h(label)+'</option>'
export const opts=(list,current)=>list.map(x=>typeof x==='object'?opt(x.value??x.id,x.label??x.name,current):opt(x,x,current)).join('')
export const field=(label,body,more='')=>'<label class="field"><span>'+h(label)+'</span>'+body+(more?'<small>'+h(more)+'</small>':'')+'</label>'
export const numberInput=(key,value,min,max,step='any',unit='',more='')=>'<span class="number"><input type="number" name="'+h(key)+'" value="'+h(value)+'" min="'+min+'" max="'+max+'" step="'+step+'" '+more+'>'+(unit?'<em>'+h(unit)+'</em>':'')+'</span>'
export const toggle=(key,on,label='',v='',tip='')=>'<label class="toggle"'+(tip?' data-tip="'+h(tip)+'"':'')+'><input type="checkbox" name="'+h(key)+'" data-f="'+h(key)+'" data-v="'+h(v)+'" '+(on?'checked':'')+' aria-label="'+h(label||tip||key)+'"><span></span>'+(label?'<b>'+h(label)+'</b>':'')+'</label>'
export const chip=(hex,label='',cls='')=>'<span class="swatch '+h(cls)+'" style="--sw:'+color(hex)+';--txt:'+readable(hex)+'">'+h(label)+'</span>'
export const hint=(s,icon='info',cls='')=>'<div class="notice '+cls+'">'+ic(icon,17)+'<div>'+h(s)+'</div></div>'
export const empty=(icon,title,body,actions='')=>'<div class="empty">'+ic(icon,38)+'<h3>'+h(title)+'</h3><p>'+h(body)+'</p><div class="row">'+actions+'</div></div>'
export const clone=x=>x==null?x:structuredClone(x)
class Previews extends Map{
 delete(id){
  const entry=this.get(id)
  if(entry?.token)api.releasePlates([entry.token]).catch(()=>{})
  return super.delete(id)
 }
 clear(){
  const tokens=[...this.values()].map(item=>item.token).filter(Boolean)
  if(tokens.length)api.releasePlates(tokens).catch(()=>{})
  return super.clear()
 }
}
export const S={
 boot:null,meta:null,devices:[],previews:new Previews(),view:'prepare',mode:'easy',
 workspace:null,config:null,profiles:null,inventory:null,queue:null,
 setup:{id:'',tools:[],matrix:[],tower:null,settings:{},machine:{}},
 name:'Unbenannt',plates:[],current:0,focus:null,tool:'select',slot:1,showcase:false,
 dirty:false,working:false,serial:0,preview:null,selection:new Set(),renderer:null,
 get plate(){return this.plates[this.current]},get models(){return this.plate?.models||[]},
 get picked(){return this.models.find(x=>x.id===this.focus)||this.models.find(x=>this.selection.has(x.id))},
 get chosen(){return this.models.filter(x=>this.selection.has(x.id))},
 get supply(){return this.plate?.materialProfile||this.setup},
 get tools(){return this.supply.tools},get currentDevice(){return this.devices.find(d=>d.id===this.config.device)||this.devices[0]}
}
const actions=Object.create(null),changes=Object.create(null),input=Object.create(null)
export const use=(map,forms={},inputs={})=>{Object.assign(actions,map);Object.assign(changes,forms);Object.assign(input,inputs)}
export function err(e){
 const s=String(e?.message||e||lx('Fehler')).replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/,'').trim()
 return message(s)||lx('Unbekannter Fehler')
}
export const call=(name,...args)=>actions[name]?.(...args)
export async function run(name,...args){
 try{return await actions[name]?.(...args)}catch(e){if(!/(?:Abgebrochen|Cancelled)$/i.test(err(e)))toast(err(e),'error');console.error(e)}
}
const pub=new EventTarget()
export const on=(key,fn)=>pub.addEventListener(key,ev=>fn(ev.detail))
export const emit=(key,detail)=>pub.dispatchEvent(new CustomEvent(key,{detail}))
let persist,storeChain=Promise.resolve()
export function saveSoon(sync=false){
 clearTimeout(persist)
 const invoke=()=>{
  const send=()=>api.saveState(S.workspace)
  storeChain=storeChain.then(send,send)
  storeChain.catch(e=>toast(err(e),'error'))
  return storeChain
 }
 if(sync)return invoke()
 persist=setTimeout(invoke,320)
}
export function toast(message,type='done',delay=type==='error'?7500:3500){
 let target=$('#notifications')
 if(!target)return
 for(const child of [...target.children])if(child.textContent===String(message))child.remove()
 let div=document.createElement('div')
 div.className='toast '+type;div.setAttribute('role',type==='error'?'alert':'status')
 div.innerHTML=ic(({error:'circle-alert',warn:'triangle-alert',info:'info'})[type]||'circle-check',18)+'<span>'+h(message)+'</span>'+ic('x',15)
 target.append(div)
 const clear=()=>div.remove()
 div.onclick=clear;setTimeout(clear,delay)
 while(target.childElementCount>2)target.firstChild.remove()
}
export function modal({title='',subtitle='',icon='',body='',foot='',cls='',width=560,closable=true,submit,onClose}){
 closeMenu()
 for(let n of $$('#notifications .done,#notifications .info'))n.remove()
 const d=document.createElement('dialog')
 d.className='modal '+cls;d.style.setProperty('--size',width+'px')
 d.innerHTML='<form class="dialog-shell"><div class="dialog-head">'+(icon?'<div class="badge">'+ic(icon,21)+'</div>':'')+'<div class="grow"><h2>'+h(title)+'</h2>'+(subtitle?'<p>'+h(subtitle)+'</p>':'')+'</div>'+(closable?ib('dismiss','x',lx('Schließen')):'')+'</div><div class="dialog-body">'+body+'</div>'+(foot?'<div class="dialog-foot">'+foot+'</div>':'')+'</form>'
 document.body.append(d)
 d.addEventListener('cancel',e=>{if(!closable)e.preventDefault()})
 d.addEventListener('close',()=>{attachOverlays();onClose?.(d.returnValue);d.remove();hideTip()},{once:true})
 d.addEventListener('click',e=>{if(e.target===d&&closable){let r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}})
 $('form',d).onsubmit=async e=>{
  e.preventDefault();if(!submit||d.busy)return
  d.busy=true
  try{
   const result=await submit(new FormData(e.target),d)
   if(result!==false&&d.open)d.close('ok')
  }catch(e){toast(err(e),'error')}finally{d.busy=false}
 }
 d.showModal();attachOverlays()
 const focus=$('[autofocus]',d)
 if(focus)focus.focus()
 else if(d.contains(document.activeElement))document.activeElement?.blur()
 return d
}
export function submitBtn(label=lx('Übernehmen'),icon='check',cls='primary'){
 return '<button class="btn '+cls+'" type="submit">'+ic(icon,16)+h(label)+'</button>'
}
export const confirmFoot=(label=lx('Übernehmen'),icon='check',cls='primary')=>btn('dismiss',lx('Zurück'))+submitBtn(label,icon,cls)
export function ask(title,body,yes=lx('Fortfahren'),danger=false){
 return new Promise(resolve=>modal({title,body:'<p class="copy">'+h(body)+'</p>',icon:danger?'triangle-alert':'info',width:445,foot:confirmFoot(yes,danger?'trash-2':'check',danger?'danger':'primary'),submit:()=>true,onClose:ret=>resolve(ret==='ok')}))
}
export function textPrompt(title,label,value='',confirm=lx('Übernehmen')){
 return new Promise(resolve=>{
  let result=null
  modal({title,width:420,body:field(label,'<input name="name" maxlength="120" value="'+h(value)+'" required autofocus>'),foot:confirmFoot(confirm),submit:f=>{const s=String(f.get('name')).trim();if(!s)throw Error(lx('Bitte einen Namen eingeben.'));result=s},onClose:()=>resolve(result)})
 })
}
let activeMenu
export function closeMenu(){activeMenu?.remove();activeMenu=null}
export const menuItem=(a,label,icon='',v='',kbd='',disabled=false)=>'<button type="button"'+act(a,v)+(disabled?' disabled':'')+'>'+ic(icon,16)+'<span>'+h(label)+'</span>'+(kbd?'<kbd>'+h(kbd)+'</kbd>':'')+'</button>'
export function menu(anchor,html,width=242){
 closeMenu();hideTip()
 const el=document.createElement('div')
 el.className='pop-menu';el.style.width=width+'px';el.innerHTML=html
 const r=anchor.getBoundingClientRect?.()||{left:anchor.x,bottom:anchor.y,top:anchor.y,right:anchor.x}
 const parent=anchor.closest?.('dialog')||document.body
 parent.append(el)
 el.style.left=clamp(r.left,8,innerWidth-width-8)+'px'
 el.style.top=clamp(r.bottom+6+el.offsetHeight>innerHeight?r.top-el.offsetHeight-6:r.bottom+6,8,innerHeight-el.offsetHeight-8)+'px'
 activeMenu=el;return el
}
let tipDelay,tipEl
function hideTip(){clearTimeout(tipDelay);tipEl=null;$('#tip').hidden=true}
function attachOverlays(){
 const target=$$('dialog[open]').at(-1)||document.body
 for(let x of ['#notifications','#tip']){
  const el=$(x)
  if(el&&el.parentElement!==target)target.append(el)
 }
}
use({dismiss:(v,b)=>b.closest('dialog')?.close()})
export function events(){
 document.addEventListener('pointerover',e=>{
  const src=e.target.closest?.('[data-tip]')
  if(src===tipEl)return
  hideTip()
  if(!src?.dataset.tip||S.config?.hints===false)return
  tipEl=src
  tipDelay=setTimeout(()=>{
   if(!src.isConnected||!src.matches(':hover'))return
   const el=$('#tip'),r=src.getBoundingClientRect()
   el.hidden=false;el.textContent=src.dataset.tip
   el.style.left=clamp(r.x+r.width/2-el.offsetWidth/2,8,innerWidth-el.offsetWidth-8)+'px'
   el.style.top=clamp(r.bottom+el.offsetHeight+12>innerHeight?r.top-el.offsetHeight-8:r.bottom+8,8,innerHeight-el.offsetHeight-8)+'px'
  },480)
 })
 document.addEventListener('scroll',hideTip,true)
 document.addEventListener('pointerdown',e=>{hideTip();if(activeMenu&&!activeMenu.contains(e.target))closeMenu()},true)
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&activeMenu){e.preventDefault();e.stopImmediatePropagation();closeMenu()}},true)
 document.addEventListener('click',e=>{
  let el=e.target.closest?.('[data-a]')
  if(!el||el.disabled||e.defaultPrevented)return
  const root=el.closest('.pop-menu')
  run(el.dataset.a,el.dataset.v,el,e)
  if(root&&activeMenu===root)closeMenu()
 })
 for(let [event,map] of [['change',changes],['input',input]]){
  document.addEventListener(event,async e=>{
   const el=e.target,name=el.dataset?.f
   if(!name||!map[name])return
   try{await map[name](el.type==='checkbox'?el.checked:el.value,el,el.dataset.v,e)}
   catch(error){toast(err(error),'error');emit('invalid',name)}
  })
 }
 window.addEventListener('unhandledrejection',e=>toast(err(e.reason),'error'))
 window.addEventListener('resize',()=>{closeMenu();hideTip()})
}
