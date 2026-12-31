import {h,ic,ib,btn,hint,fmt,grams,tag} from './base.mjs'
import {diagnosisMetrics} from '../core/diagnosis-motion.mjs'
import {colorEvidence,numberText,settingLabel,parameterName} from './diagnosis-evidence.mjs'

const finite=Number.isFinite
const int=v=>finite(v)?fmt(v,0):'–'
const numeric=(n,u)=>numberText(n,u,u==='mm'&&Math.abs(n)<100?3:2)
const pair=(title,one,two,compared)=>{
 const cell=(value,variant)=>'<b>'+(compared?'<i class="'+(variant?'dx-v':'dx-a')+'"></i><span class="dx-sr">'+(variant?'Variante':'Ausgangslage')+' </span>':'')+h(value)+'</b>'
 return '<div class="dx-score"><small>'+h(title)+'</small><div>'+cell(one,false)+(compared?cell(two,true):'')+'</div></div>'
}
function duration(seconds){
 if(!finite(seconds)||seconds<=0)return '–'
 const total=Math.round(seconds),h=Math.floor(total/3600),m=Math.floor(total/60)%60,s=total%60
 return [h&&h+' h',m&&m+' min',s||!h&&!m?s+' s':''].filter(Boolean).join(' ')
}
function totals(result){
 const {before:a,after:b,proof}=result
 const [title,unit]=diagnosisMetrics[a.metric]
 const measure=a.metric==='hole'&&proof?.proven
 const item=(label,get)=>pair(label,get(a),b&&get(b),!!b)
 const switches=a.metric==='back'||a.metric==='aligned'
 let main=measure?pair('Ø der geprüften Bahn',numeric(proof.data.before,'mm'),numeric(proof.data.after,'mm'),true):
  item((switches||unit==='mm/s'?'Ø ':a.metric==='elephant'?a.axis+' · ':'')+title,s=>numeric(s.value,unit))
 let extra=''
 if(switches&&proof?.proven)extra=pair('Verschobene Ansätze',fmt(proof.data.moved)+' von '+fmt(proof.data.comparable))
 else if(a.metric==='travel')extra=item('Leerweg in XY',s=>numeric(s.length,'mm'))
 else if(a.metric==='wall')extra=item('Spitze Außenwand',s=>numeric(s.flow,'mm³/s'))
 else if(a.metric==='top')extra=item('Lockere Füllung · Platte',s=>numeric(s.sparse,'mm'))
 else if(a.metric==='hole')extra=measure?item('Runde Innenkonturen',s=>int(s.value)):item('Mittlere Schicht',s=>int(s.middle))
 else if(a.metric==='purge')extra=item('Verschiedene Richtungen',s=>int(s.changes.length))
 else if(a.metric==='elephant')extra=item('Breite mittig',s=>numeric(s.series[s.middle-1].value,'mm'))
 else if(a.peak||b?.peak)extra=item('Höchste Vorgabe',s=>numeric(s.peak,'mm/s'))
 else extra=item('Abschnitte',s=>int(s.count))
 const timeline=item('Dauer · geschätzt',s=>duration(s.seconds))
 const material=item('Material · geschätzt',s=>s.grams==null?'–':grams(s.grams))
 return '<div class="dx-scores">'+main+extra+timeline+material+'</div>'
}

const xAt=(n,total)=>Math.round((total>1?6+748*(n-1)/(total-1):380)*100)/100
// The full series is retained for keyboard and number selection. Downsample
// just the drawing by preserving the low and high value of every pixel column.
function graph(a,b,n,slider){
 const all=b?[a,b]:[a]
 const total=Math.max(...all.map(x=>x.layers))
 if(total<=1||['elephant','hole','first','brim'].includes(a.metric)||b&&
   (a.layers!==b.layers||a.series.some((l,i)=>Math.abs(l.z-b.series[i].z)>.001)))return slider
 let lo=Infinity,hi=-Infinity,count=0
 for(const x of all)for(const l of x.series)if(finite(l.value)){lo=Math.min(lo,l.value);hi=Math.max(hi,l.value);count++}
 if(count<=1||!finite(lo)||!finite(hi))return slider
 const bottom=lo===hi?Math.min(0,lo-1):lo
 const top=lo===hi?Math.max(1,hi):hi
 const yAt=v=>Math.round((6+(top-v)*69/(top-bottom))*100)/100
 const line=s=>{
  const groups=[]
  const separate=total<=748
  for(const l of s.series){
   if(!finite(l.value))continue
   const x=xAt(l.n,total),last=groups.at(-1),y=yAt(l.value)
   if(!separate&&last&&Math.floor(last.x)===Math.floor(x)){
    last.y=Math.min(last.y,y);last.max=Math.max(last.max,y);last.n=l.n
   }else groups.push({x,y,max:y,n:l.n})
  }
  return groups.map(({x,y,max,n},i)=>{
   const previous=groups[i-1]
   const jump=!previous||n-previous.n>(separate?1:Math.ceil(total/748)*2)
   return (jump?'M':'L')+x+' '+y+(max>y?'V'+max:jump?'v.8':'')
  }).join('')
 }
 const curve=(s,cls)=>'<path d="'+line(s)+'" class="'+cls+'"/>'
 return '<div class="dx-chart"><div class="dx-y"><small>'+fmt(top,2)+'</small><small>'+fmt(bottom,2)+'</small></div>'+
  '<svg viewBox="0 0 760 81" preserveAspectRatio="none" aria-hidden="true"><path class="dx-gridline" d="M6 6H754M6 40H754M6 75H754"/>'+
  (b?curve(b,'dx-v-line'):'')+curve(a,'dx-a-line')+'<line class="dx-cursor" x1="0" x2="0" y1="0" y2="81" transform="translate('+xAt(n,total)+' 0)"/></svg>'+slider+'</div>'
}
function readout(s,n){
 const r=s.series[n-1]
 if(!r||!finite(r.value))return '–'
 if(s.metric==='back'||s.metric==='aligned')return 'X '+fmt(r.contour.x,2)+' · Y '+fmt(r.contour.y,2)+' mm'
 return numeric(r.value,diagnosisMetrics[s.metric][1])
}
export function layerLine(result,n){
 const {before:a,after:b}=result,r=a.series[n-1]
 const incoming=b?.series[n-1]
 const sameZ=!b||incoming&&r&&Math.abs(incoming.z-r.z)<.001
 const z=sameZ?'Z '+numberText(r?.z,'mm'):'Lagenhöhen weichen ab'
 return '<span class="dx-stack"><small>Schicht '+fmt(n)+' von '+fmt(a.layers)+'</small><b>'+h(z)+'</b></span>'+
  '<span class="dx-stack"><small><i class="dx-a"></i>Ausgangslage</small><b>'+h(readout(a,n))+'</b></span>'+
  (b?'<span class="dx-stack"><small><i class="dx-v"></i>Variante</small><b>'+h(readout(b,n))+'</b></span>':'')+
  (result.proof?.spot&&n!==result.proof.spot?btn('dxSpot','Zum Nachweis','scan-eye','small ghost'):'')
}
export function diagnosisLayer(d,result,n){
 const line=d.querySelector('.dx-readout')
 if(line)line.innerHTML=layerLine(result,n)
 const cursor=d.querySelector('.dx-cursor')
 if(cursor)cursor.setAttribute('transform','translate('+xAt(n,Math.max(result.before.layers,result.after?.layers||0))+' 0)')
 const slider=d.querySelector('[data-f=dxLayer]')
 if(slider)slider.value=n
 const field=d.querySelector('[data-f=dxLayerNumber]')
 if(field)field.value=n
}
function picker(result,n){
 const {before:a,after:b}=result
 const [title,unit]=diagnosisMetrics[a.metric]
 const single=a.layers<=1||['first','brim','hole'].includes(a.metric)
 const label=a.metric==='hole'?'Innenkonturen der mittleren Schicht':a.metric==='purge'?'Werkzeugwechsel je Schicht':title+' · '+unit
 return '<section class="dx-series"><div class="line"><h3>'+h(label)+'</h3>'+
  (single?'':'<span class="row gap4">'+ib('dxStep','chevron-left','Vorherige Schicht',-1,'tiny')+
   '<input type="number" step="1" min="1" max="'+a.layers+'" value="'+n+'" aria-label="Schichtnummer" data-f="dxLayerNumber">'+
   ib('dxStep','chevron-right','Nächste Schicht',1,'tiny')+'</span>')+'</div>'+
  (single?'':graph(a,b,n,'<input type="range" min="1" max="'+a.layers+'" step="1" value="'+n+'" data-f="dxLayer" aria-label="Schicht im Vergleich">'))+
  '<div class="dx-readout" aria-live="polite">'+layerLine(result,n)+'</div></section>'
}
function supplementary(result){
 const {before:a,after:b,proof,warnings}=result
 const s=diagnosisMetrics[a.metric][2]
 const text=[s]
 if(a.metric==='travel')text.push('Die Projektion erfasst auch angehobene Fahrten. Ein Verfahren kann einen langen Weg in mehrere kürzere Abschnitte teilen.')
 if(a.metric==='hole'&&proof?.data)text.push('Position der geprüften Öffnung · X '+fmt(proof.data.x,2)+' mm · Y '+fmt(proof.data.y,2)+' mm. Der angegebene Durchmesser ergibt sich aus dem geschlossenen Bahnumfang geteilt durch π.')
 if(['back','aligned'].includes(a.metric)&&proof?.data)text.push('Größte Verschiebung eines vergleichbaren Ansatzes · '+fmt(proof.data.longest,2)+' mm.')
 if(a.estimate||b?.estimate)text.push('Fehlt die Masse in der Datei, werden Bahndaten nur bei einem Filament mit bekanntem Durchmesser und bekannter Dichte umgerechnet.')
 text.push('Die Zeit und Masse betreffen immer die gesamte Platte. Die Zahlen beschreiben den geplanten Weg. Sie messen keine Kräfte, Beschleunigungen oder tatsächlichen Druckfehler.')
 return '<details class="dx-extra"><summary>Messmethode und Grenzen</summary>'+text.map(t=>'<p>'+h(t)+'</p>').join('')+'</details>'+
  (warnings.length?'<details class="dx-extra dx-warning"><summary>Hinweise zum Schnitt · '+warnings.length+'</summary>'+
    warnings.map(msg=>'<p>'+h(msg)+'</p>').join('')+'</details>':'')
}
export function resultsBody(ctx,result,n){
 const {plan:p,proof:q,before:a}=result
 const label=a.global?'Gesamte Platte':'Platz '+a.slot
 const title=p?'<div class="dx-proposal"><div class="grow"><small>Geprüfte Änderung · Prozess der Vergleichsplatte</small><b>'+h(parameterName(p))+'</b></div>'+
  '<b>'+h(settingLabel(p,'before'))+'</b>'+ic('arrow-right',15)+'<strong>'+h(settingLabel(p,'after'))+'</strong></div>':''
 const signal=q?hint(q.reason,q.proven?'circle-check':'info',q.proven?'good':'warn'):
  a.incomplete||a.coarse?hint('Für diese Detailprüfung ist die Platte zu groß. Eine kleinere Auswahl oder einzelne Probe verwenden.','triangle-alert','warn'):
  a.value==null?hint('Die Bahnen lassen sich nicht eindeutig zuordnen. Filamentplatz und Linienart prüfen.','info'):''
 const copy=q?.proven?'<p class="dx-safety">Die Vergleichsplatte erhält einen eigenen Prozess. Projektfilamente bleiben gemeinsam. Vor dem Druck die ganze Platte und alle Maße überprüfen.</p>':''
 return title+'<div class="line dx-headline"><h3>'+h(a.metric==='purge'?'Wechsel in der Druckdatei':'Werkzeugwege · '+label)+'</h3>'+
  (q?tag(q.proven?'Änderung im G-Code belegt':'Kein eindeutiger Nachweis',q.proven?'good':'warn'):'')+'</div>'+
  totals(result)+signal+(a.metric==='purge'?'<div class="dx-directions">'+colorEvidence(ctx,result)+'</div>':'')+picker(result,n)+supplementary(result)+copy
}
export function resultsFoot(result){
 return btn('dxCSV','CSV','download','small')+'<span class="grow"></span>'+btn('dismiss','Zurück')+
  btn('dxJump','Schicht zeigen','layers',result.proof?.proven?'':'primary','','Ausgangslage in der Vorschau öffnen')+
  (result.proof?.proven?btn('dxCopy','Variante als Platte','copy-plus','primary'):'')
}
