import {lx} from './language.mjs'
import {$,$$,S,api,ic,ib,btn,act,tag,field,hint,modal,h,fmt,run,call,use,saveSoon,toast,empty} from './base.mjs'
import {handbook} from './handbook.mjs'
import {topicDocs} from '../core/handbook.mjs'
import {systemTest} from './checkup.mjs'
import {navigate} from './shell.mjs'
import {displayPrinter} from './sidebar.mjs'
import {options} from '../core/options.mjs'

import {quickTopics, englishTopics} from '../core/quick-guide.mjs'
import {isEnglish} from './language.mjs'
function help(topic=''){
 const topics=isEnglish()?englishTopics:quickTopics
 let first=topic||({preview:'paths',workshop:'overhang',devices:'devices',filaments:'stock',history:'stock'})[S.view]||'start'
 let d=modal({title:lx('Kurzanleitung'),subtitle:lx('Du kannst jeden Schritt direkt in der App ausprobieren.'),icon:'book-open',cls:'guide',width:906,body:'<div class="guide-layout"><nav class="guide-nav"></nav><div class="guide-body"></div></div>',foot:btn('guideJump',lx('Handbuch'),'book-open','soft','handbook')+btn('guideJump',lx('Rundgänge'),'compass','soft','tours')+btn('guideJump',lx('Einführung'),'compass','ghost','welcome')+btn('guideJump',lx('Tastenkürzel'),'keyboard','ghost','keyHelp')+'<span class="grow"></span>'+btn('guideJump',lx('Suche öffnen'),'search','','search')+btn('dismiss',lx('Fertig'),'','primary')})
 function render(key){
  const current=topics.find(t=>t.id===key)||topics[0]
  $('[data-v="handbook"],[data-v^="handbook|"]',d).dataset.v='handbook|'+(isEnglish()?'ENGLISH':topicDocs[current.id]||'EINSTIEG')
  $('.guide-nav',d).innerHTML=topics.map(t=>'<button type="button" class="'+(current===t?'active':'')+'" data-topic="'+t.id+'">'+ic(t.icon,17)+h(t.title)+'</button>').join('')
  const body=$('.guide-body',d)
  body.innerHTML='<h2>'+h(current.lead)+'</h2>'+current.items.map(([title,text,label,a,value],i)=>'<section><span class="guide-idx">'+(i+1)+'</span><div><h3>'+h(title)+'</h3><p>'+h(text)+'</p>'+(label?btn('guideJump',label,'arrow-up-right','small',a+(value?'|'+value:'')):'')+'</div></section>').join('')
  body.scrollTop=0
 }
 $('.guide-nav',d).onclick=e=>{const b=e.target.closest('button');if(b)render(b.dataset.topic)}
 render(first)
}
function about(){
 const n=S.boot.catalog.filter(x=>!x.block),vendors=new Set(n.map(x=>x.v))
 const exact=options(S.meta.engine).all.length
 modal({title:lx('Über Kite Slicer'),width:615,cls:'about-dialog',body:'<div class="about-brand"><img src="/assets/mark.svg" alt="" width="62"><div><h2>Kite Slicer</h2><p>Version '+h(S.boot.version)+'</p></div></div>'+
 '<div class="summary-pills"><div><strong>'+fmt(n.length,0)+('</strong><small>'+lx('Geräteprofile')+'</small></div><div><strong>')+vendors.size+('</strong><small>'+lx('Profilgruppen')+'</small></div><div><strong>')+exact+('</strong><small>'+lx('Prozessoptionen¹')+'</small></div></div>')+
 ('<p class="copy">'+lx('¹ Für')+' ')+h(displayPrinter())+(lx('. Die Zahl berücksichtigt auch inaktive Optionen. Ein Profil kann eine Düsengröße oder Ausstattungsvariante bezeichnen. Die Unterstützung im lokalen Netz und der physische Druck sind gesondert zu prüfen.')+'</p>')+
 ('<hr><h3>Open Source</h3><p class="copy">'+lx('Die Anwendung und ihre eigenen Komponenten stehen unter der GNU Affero General Public License, Version 3. Die eingebetteten Rechenmodule, Profile, Schriftarten und Bibliotheken behalten ihre jeweiligen Lizenzen.')+'</p>')+
 '<div class="row">'+btn('legal',lx('Lizenz lesen'),'file-text','','license')+btn('legal',lx('Komponenten und Hinweise'),'package','','credits')+btn('updates',lx('Nach Updates suchen'),'refresh-cw','small')+'</div>',
 foot:btn('guideJump',lx('Anleitung'),'book-open','ghost','help')+btn('guideJump',lx('Systemtest'),'scan-line','soft','systemTest')+'<span class="grow"></span>'+btn('dismiss',lx('Schließen'),'','primary')})
}
async function legal(v){
 const res=await fetch(v==='license'?'/license.md':'/assets/credits.md')
 if(!res.ok)throw Error('Lizenzhinweis im Programmpaket fehlt.')
 const text=await res.text()
 modal({title:v==='license'?'GNU AGPL 3.0':lx('Komponenten und Hinweise'),width:770,icon:'file-text',body:'<pre class="legal-text">'+h(text)+'</pre>',foot:btn('dismiss',lx('Schließen'),'','primary')})
}
async function guideJump(value,b){
 const [id,v]=value.split('|')
 b.closest('dialog').close()
 if(id==='handbook')return call(id,v)
 if(['keyHelp','search','welcome','tours','workspaces','toolbox','about','backup','help','costDialog','deviceShelf','stocktake','systemTest'].includes(id))return call(id)
 return call('performCommand',{id,value:v,section:id==='trial'||id==='navigate'?'Allgemein':lx('Vorbereiten')})
}
export function registerGuide(){use({help,about,guideJump,legal,systemTest,handbook})}
