import {S,h,fmt,ic,opt,color,$,$$} from './base.mjs'

const number=v=>Number(v.toFixed(3))
const path=paths=>paths.map(p=>'M'+p.map(([x,y])=>number(x)+' '+number(y)).join('L')+'Z').join('')
const rectPath=b=>path([[[b.minX,b.minY],[b.maxX,b.minY],[b.maxX,b.maxY],[b.minX,b.maxY]]])
const amount=(n,one,many)=>n+' '+(n===1?one:many)
const util=row=>fmt(row.bedArea?100*row.used/row.bedArea:0,1)+' %'
function graph(plan,row,side,parts){
 const bed=plan.border
 const minX=Math.min(...bed.map(p=>p[0])),maxX=Math.max(...bed.map(p=>p[0]))
 const minY=Math.min(...bed.map(p=>p[1])),maxY=Math.max(...bed.map(p=>p[1]))
 const W=maxX-minX,D=maxY-minY,pad=Math.max(W,D)*.025,step=Math.max(W,D)/18
 const key='nest-'+side+'-'
 const defs=[
  '<clipPath id="'+key+'bed"><path d="'+path([bed])+'"/></clipPath>',
  '<pattern id="'+key+'grid" width="'+step+'" height="'+step+'" patternUnits="userSpaceOnUse"><path d="M'+step+' 0H0V'+step+'" class="nest-grid-line"/></pattern>',
  '<pattern id="'+key+'lock" width="'+step/2+'" height="'+step/2+'" patternTransform="rotate(45)" patternUnits="userSpaceOnUse"><path d="M0 0V'+step/2+'" stroke="currentColor" stroke-width="'+step*.19+'" opacity=".65"/></pattern>',
 ]
 const paths=new Map(),paint=new Map()
 const objects=row.placed.map((placement,index)=>{
  const p=parts.get(placement.id)
  if(!paths.has(p.id))paths.set(p.id,path(p.paths))
  let fill=paint.get(p.id)
  if(!fill){
   const palette=p.slots.map(slot=>color(S.tools[slot-1]?.color,'#50bd9b'))
   fill=palette[0]||'#50bd9b'
   if(palette.length>1){
    const id=key+'color-'+p.id
    defs.push('<linearGradient id="'+id+'" x1="0%" y1="0%" x2="95%" y2="100%">'+palette.map((hex,i)=>
     '<stop offset="'+100*i/palette.length+'%" stop-color="'+hex+'"/><stop offset="'+100*(i+1)/palette.length+'%" stop-color="'+hex+'"/>').join('')+'</linearGradient>')
    fill='url(#'+id+')'
   }
   paint.set(p.id,fill)
  }
  const action=placement.fixed?'Fixiert':fmt(placement.angle,1)+'°'
  const title=p.name+(placement.copy?' · Satz '+(placement.copy+1):'')+' · '+action+' · X '+fmt(placement.x,1)+' · Y '+fmt(placement.y,1)+' mm'
  const shape=paths.get(p.id)
  return '<g transform="translate('+number(placement.x)+' '+number(placement.y)+') rotate('+number(placement.angle)+')" data-nest-part="'+p.id+'" data-info="'+h(title)+'" aria-label="'+h(title)+'"'+(index<35?' tabindex="0"':'')+'>'+
   '<path d="'+shape+'" fill="'+fill+'" class="nest-shape"/>'+
   (placement.fixed?'<path d="'+shape+'" fill="url(#'+key+'lock)" pointer-events="none"/>':'')+'</g>'
 }).join('')
 const blocked=plan.blocked.map(p=>'<path d="'+path([p])+'" class="nest-zone"/>').join('')
 const tower=row.towerBox?'<path d="'+rectPath(row.towerBox)+'" class="nest-tower"/>':''
 return '<svg role="img" aria-label="'+h(row.name)+'" viewBox="'+[minX-pad,minY-pad,W+2*pad,D+2*pad].join(' ')+'" fill-rule="evenodd">'+
  '<defs>'+defs.join('')+'</defs><g transform="translate(0 '+(minY+maxY)+') scale(1 -1)">'+
  '<path d="'+path([bed])+'" class="nest-bed"/><path d="'+path([bed])+'" fill="url(#'+key+'grid)"/>'+
  '<g clip-path="url(#'+key+'bed)">'+blocked+tower+objects+'</g></g></svg>'
}
const chart=(side,label,rows)=>'<section class="nest-chart" data-chart="'+side+'"><header><b>'+label+'</b><small></small></header>'+
 '<select aria-label="Platte '+label+'">'+rows.map((r,i)=>opt(i,(i+1)+' · '+r.name,0)).join('')+'</select><div class="nest-canvas"></div><footer></footer></section>'
export function displayPlan(root,plan,source){
 const {before,after,options}=plan
 const parts=new Map(plan.parts.map(p=>[p.id,p]))
 const metric=(title,x,y)=>'<div><small>'+title+'</small><strong>'+h(x)+ic('arrow-right',16)+h(y)+'</strong></div>'
 const locked=plan.parts.some(p=>source.input.items[p.id].fixed)
 const tower=after.pages.some(p=>p.towerBox)||before.pages.some(p=>p.towerBox)
 const legend=[['part','Bauteil'],...(locked?[['lock','Fixiert']]:[]),...(plan.blocked.length?[['zone','Sperrfläche']]:[]),...(tower?[['tower','Spülturm']]:[])]
 const groups=amount(after.groups,'Baugruppe','Baugruppen')
 const help=groups+' · '+amount(after.mixed,'Mehrfarbplatte','Mehrfarbplatten')+' · '+amount(options.copies,'Satz','Sätze')
 const notes=[...plan.notes]
 if(plan.baselineError)notes.unshift('Vorher · '+plan.baselineError)
 if(after.towers)notes.push('Die Vorschau reserviert den geschätzten Spülturm. Bei Bedarf wird die berechnete Position fixiert.')
 if(source.input.pages.some(p=>p.noSplit))notes.push('Platten mit Schichtaktionen, Kalibrierungen oder Spülobjekten werden jeweils zusammengehalten.')
 if(options.gap===0)notes.push('Ohne Abstand können Kontaktflächen beim Drucken zusammenwachsen.')
 notes.push('Die Belegung vergleicht die Modellumrisse mit der Druckfläche abzüglich der Sperrzonen. Überlappungen zählen einmal. Spültürme zählen separat. Die Suche garantiert kein mathematisches Optimum.')
 const pads=source.input.items.map(m=>m.guard)
 const max=k=>Math.max(...pads.map(p=>p[k]))
 const extra=[['Brim',max('brim')],['Skirt',max('skirt')],['Raft',max('raft')],['Druckkopf',max('head')]].filter(([,v])=>v>0).map(([label,v])=>label+' '+fmt(v,2)+' mm')
 if(extra.length)notes.unshift('Berücksichtigte Reserven bis zu '+extra.join(' · ')+'.')
 const risks=[['automatic','Auto-Brim'],['support','Stützen'],['variableSkirt','Skirt'],['sequential','Kopffreiheit']].filter(([key])=>pads.some(p=>p[key])).map(([,label])=>label)
 if(options.gap===0)risks.push('ohne Abstand')
 if(after.towers)risks.push('Spülturm')
 const label=risks.length?'Bitte prüfen · '+risks.join(' · '):'Reserven und Hinweise · '+notes.length
 root.innerHTML='<div class="nest-metrics'+(tower?' nest-with-tower':'')+'">'+metric('Platten',before.count,after.count)+metric('Flächenbelegung',fmt(before.percentage,1)+' %',fmt(after.percentage,1)+' %')+metric('Baugruppen',before.groups,after.groups)+(tower?metric('Spültürme',before.towers,after.towers):'')+'</div>'+
  '<div class="nest-charts">'+chart('before','Vorher',before.pages)+chart('after','Vorschlag',after.pages)+'</div>'+
  '<div class="nest-legend">'+legend.map(([k,label])=>'<span><i class="nest-key-'+k+'"></i>'+label+'</span>').join('')+'</div>'+
  '<div class="nest-hover">'+ic('move',15)+'<span></span></div>'+
  '<div class="nest-checked">'+ic('check',16)+'<b>Umrisse und Abstände geprüft</b><small>'+h(help)+'</small></div>'+
  '<div id="nest-trial-result" role="status" hidden></div>'+
  '<details class="nest-notes'+(risks.length?' nest-caution':'')+'"><summary>'+h(label)+'</summary>'+notes.map(n=>'<p>'+h(n)+'</p>').join('')+'</details>'
 const caption=$('.nest-hover span',root)
 caption.textContent='Bauteil markieren, um Drehung und Position zu sehen.'
 function focus(node){
  const key=node?.dataset.nestPart
  for(const entry of $$('.nest-active',root))entry.classList.remove('nest-active')
  if(key!=null)for(const peer of $$('[data-nest-part="'+key+'"]',root))peer.classList.add('nest-active')
  caption.textContent=node?.dataset.info||'Bauteil markieren, um Drehung und Position zu sehen.'
 }
 for(let section of $$('[data-chart]',root)){
  const side=section.dataset.chart,rows=plan[side].pages
  const picker=$('select',section)
  picker.value=String(Math.max(0,rows.findIndex(r=>r.id===source.current)))
  const render=()=>{
   const page=rows[+picker.value]
   $('header small',section).textContent=util(page)
   $('.nest-canvas',section).innerHTML=graph(plan,page,side,parts)
   $('footer',section).textContent=amount(page.placed.length,'Baugruppe','Baugruppen')+' · '+amount(page.slots.length,'Farbplatz','Farbplätze')
  }
  picker.onchange=render
  for(const event of ['pointerover','focusin'])section.addEventListener(event,e=>focus(e.target.closest('[data-nest-part]')))
  section.onpointerleave=()=>focus(null)
  render()
 }
}
