import {lx,isEnglish} from './language.mjs'
import {h,ic,ib,btn,act,opt,tag,fmt,grams,money,chip,color} from './base.mjs'
import {opened} from '../core/stock-index.mjs'
import {lengthFromMass} from '../core/cost.mjs'

const single=(text,el='small')=>'<'+el+' class="clip" data-tip="'+h(text)+'">'+h(text)+'</'+el+'>'
const stack=(a,b)=>'<span class="stock-stack">'+single(a,'b')+single(b)+'</span>'
const mass=n=>n>=1000?fmt(n/1000,2)+' kg':grams(n)

export function stockViews(layout){
 const views=[['cards','layout-grid',lx('Kartenansicht')],['list','list',lx('Listenansicht')]]
 return ('<div class="segment stock-views" role="group" aria-label="'+lx('Ansicht')+'">')+views.map(([key,icon,title])=>
  '<button type="button" class="'+(layout===key?'active':'')+'"'+act('stockView',key,title)+' aria-pressed="'+(layout===key)+'">'+ic(icon,16)+'</button>').join('')+'</div>'
}
export function stockRange(page,filtered,bottom=false){
 if(!page.total||page.pages===1&&(!filtered||bottom))return ''
 const summary=(page.pages>1?fmt(page.start+1,0)+'–'+fmt(page.end,0)+' '+lx('von')+' ':'')+
  fmt(page.total,0)+(page.total===1?(' '+lx('Spule')):(' '+lx('Spulen')))+' · '+mass(page.balance)+' · '+money(page.value)
 const selection=filtered&&!bottom?btn('clearSpoolFilters',lx('Filter löschen'),'x','link small'):''
 const nav=page.pages>1?'<div class="row gap6">'+
  ib('stockPage','chevron-left',lx('Vorherige Seite'),page.index-1,'tiny',page.index===0)+
  ('<select data-f="stockPage" aria-label="'+lx('Seite auswählen')+'">')+Array.from({length:page.pages},(_,i)=>opt(i,(i+1)+' / '+page.pages,page.index)).join('')+'</select>'+
  ib('stockPage','chevron-right',lx('Nächste Seite'),page.index+1,'tiny',page.index===page.pages-1)+'</div>':''
 return '<div class="line stock-page-count"><div class="row gap12"><small aria-live="polite">'+h(summary)+'</small>'+selection+'</div>'+nav+'</div>'
}
export function stockHeading(sort){
 function head(key,title){
  const remaining=key==='less',active=sort===key||remaining&&sort==='more'
  const value=remaining&&sort==='less'?'more':key
  const hint=remaining?(value==='more'?lx('Mehr Bestand zuerst'):lx('Weniger Bestand zuerst')):isEnglish()?'Sort by '+title:'Nach '+title+' sortieren'
  return '<button type="button" class="row gap6 '+(active?'active':'')+'"'+act('stockSortBy',value,hint)+'>'+
   title+ic(active?sort==='more'?'arrow-down':'arrow-up':'arrow-up-down',13)+'</button>'
 }
 return '<div class="stock-line stock-list-labels"><div class="stock-entry">'+head('name',lx('Spule'))+head('location',lx('Lagerort'))+
  head('less',lx('Rest'))+head('price',lx('Preis je kg'))+('<span>'+lx('Status')+'</span></div><span></span></div>')
}
export function stockRow(s,link){
 const label=[s.brand,s.type,fmt(s.diameter,2)+' mm'].filter(Boolean).join(' · ')
 const detail=[s.code,s.lot?(lx('Charge')+' ')+s.lot:''].filter(Boolean).join(' · ')
 const rate=Math.min(100,Math.max(0,100*s.remaining/Math.max(1,s.total)))
 const status=s.archived?tag(lx('Archiviert')):link?.active?tag(lx('Im Einsatz'),'good'):
  link?.device?.status?.online&&!link.match?tag(lx('Platz prüfen'),'warn'):
  s.remaining<=s.threshold?tag(s.remaining>0?lx('Knapp'):lx('Leer'),'warn'):
  link?tag(lx('Verknüpft')):opened(s)?tag(lx('Angebrochen')):tag(lx('Auf Lager'))
 const placement=link?link.device.name+' · '+link.label:fmt(lengthFromMass(s.remaining,s.diameter,s.density),1)+(' '+lx('m übrig'))
 const controls=s.archived?ib('archiveSpool','archive-restore',lx('Wieder aktivieren'),s.id,'tiny'):
  ib('useSpool','box',lx('Auf der Druckplatte verwenden'),s.id,'tiny')+
  ib('spoolLink','link-2',lx('Mit einem Platz verbinden'),s.id,'tiny')+
  ib('weigh','scale',lx('Spule wiegen'),s.id,'tiny')
 return '<article class="stock-line" data-roll="'+h(s.id)+'"><button type="button" class="stock-entry"'+act('spoolDetail',s.id)+' aria-label="'+h(s.name+' · '+grams(s.remaining)+(' '+lx('· Spulendetails öffnen')))+'">'+
  '<span class="row gap12">'+chip(s.color,'','big')+stack(s.name,label)+'</span>'+stack(s.location||'–',detail||s.color)+
  '<span class="stock-stack"><span class="clip"><b>'+grams(s.remaining)+'</b><small> / '+grams(s.total)+'</small></span>'+
  '<span class="meter"><i style="width:'+rate+'%;background:'+color(s.color)+'"></i></span></span>'+
  stack(money(s.price),money(s.price*s.remaining/1000)+(' '+lx('Restwert')))+
  '<span class="stock-stack"><span>'+status+'</span>'+single(placement)+'</span></button>'+
  '<div class="row gap4">'+controls+ib('spoolMenu','ellipsis',lx('Spulenmenü'),s.id,'tiny')+'</div></article>'
}
