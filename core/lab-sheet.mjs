// Static A4 vector sheet. User text is written only as XML text, never as
// attributes, styles or links. No embedded scripts, images or external fonts.
import {labKinds} from './lab-plan.mjs'
import {labFindings,labScopes} from './lab-log.mjs'
import {verifySeries} from './lab-proof.mjs'

const ink='#152C32',muted='#465F68',accent='#087760',faint='#ECF6F2',line='#B9C9C9'
const string=value=>String(value??'').toWellFormed().replace(/[\u0000-\u001f\u007f\ufffe\uffff]/g,' ').replace(/\s+/g,' ').trim()
const xml=value=>string(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]))
const tone=value=>/^#[0-9A-F]{6}$/i.test(value)?value:'#B7C7C6'
const num=(n,d=5)=>n!==''&&n!=null&&Number.isFinite(+n)?(+n).toLocaleString('de-DE',{maximumFractionDigits:d}):'–'
const title=s=>string(s).replace(/\s*@.*$/,'').replace(/(\d)\.(\d+)mm/,'$1,$2 mm')
const width=ch=>/[\u3000-\u9FFF]|[^\u0000-\uFFFF]/u.test(ch)?1.05:/[MW@%]/.test(ch)?.96:/[ilI1. :,·]/.test(ch)?.38:.66
function fit(s,pixels,size){
 const clean=string(s),chars=Array.from(clean)
 if(chars.reduce((n,c)=>n+width(c),0)*size<=pixels)return clean
 let used=0,out=''
 for(const c of chars){
  if((used+width(c)+1)*size>pixels)break
  used+=width(c);out+=c
 }
 return out+'…'
}
function wrapped(s,limit,n){
 const words=string(s).split(' '),rows=[]
 let row='',len=0
 for(const word of words){
  const w=Array.from(word).reduce((a,c)=>a+width(c),0)
  if(row&&len+w+.38>limit){
   rows.push(row);row='';len=0
   if(rows.length===n){rows[n-1]+=' …';break}
  }
  row+=(row?' ':'')+word;len+=w+.38
 }
 if(row&&rows.length<n)rows.push(row)
 return rows
}

export function labSheetSVG(record){
 const {plan:p,review,changes}=record
 const report=verifySeries(p,record.pages)
 const d=p.device,c=p.conditions,cfg=labKinds[p.kind]
 const purge=p.kind==='purge',bridge=p.kind==='bridge'
 const stage=v=>num(v,purge?2:5)+' '+cfg.unit
 const code=string(record.uid).replace(/[^a-z0-9]/gi,'').slice(0,8).toUpperCase()
 const date=new Intl.DateTimeFormat('de-DE',{dateStyle:'medium',timeStyle:'short'}).format(new Date(record.time))
 const parts=['<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 840 1188" font-family="Arial, Helvetica, sans-serif">',
  '<title>Materiallabor · '+xml(cfg.title)+' · '+xml(code)+'</title>',
  '<desc>Messblatt mit einzeln ausschneidbaren Probenkarten</desc>']
 function text(x,y,s,size=15,weight=400,fill=ink,max=760,align='start'){
  parts.push('<text x="'+x+'" y="'+y+'" font-size="'+size+'" font-weight="'+weight+'" fill="'+fill+'" text-anchor="'+align+'">'+xml(fit(s,max,size))+'</text>')
 }
 function rect(x,y,w,h,fill,stroke='none',radius=0){
  parts.push('<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+radius+'" fill="'+fill+'" stroke="'+stroke+'"/>')
 }
 function rule(x,y,X,Y=y,dash=''){
  parts.push('<line x1="'+x+'" y1="'+y+'" x2="'+X+'" y2="'+Y+'" stroke="'+line+'"'+(dash?' stroke-dasharray="'+dash+'"':'')+'/>')
 }
 function mat(t,x){
  rect(x,139,371,109,'#FFFFFF',line,9)
  rect(x+15,155,25,25,tone(t.color),'#91A5A6',5)
  text(x+50,174,'Platz '+t.slot+' · '+title(t.material),18,700,ink,307)
  text(x+15,204,(t.spoolName||'Ohne Spule')+(t.lot?' · Charge '+t.lot:''),15,500,ink,343)
  text(x+15,229,num(t.diameter,2)+' mm · Düse '+num(t.temp)+' °C · Bett '+num(t.plate)+' °C',14,400,muted,343)
 }

 rect(0,0,840,1188,'#FFFFFF')
 rect(40,42,18,18,accent,accent,4)
 text(69,57,'MATERIALLABOR  /  MESSBLATT',14,700,accent)
 text(800,57,code+' · '+date,14,500,muted,360,'end')
 text(40,98,cfg.title+(purge?' · '+p.slot+' → '+p.target:''),33,700,ink,380)
 text(800,92,d.printer+' · '+num(d.nozzle,2)+' mm Düse',17,700,ink,376,'end')
 text(800,114,title(d.process)+' · '+num(c.layer_height,3)+' mm Schicht',14,400,muted,390,'end')
 mat(p.from,40)
 if(purge)mat(p.to,429)
 else{
  rect(429,139,371,109,faint,'none',9)
  text(445,173,bridge?'Freie Strecke '+num(p.span)+' mm':'Flache Vergleichsproben',18,700,accent,340)
  text(445,204,bridge?'Brückentempo '+num(c.bridge_speed)+' mm/s':'Deckflächenfaktor '+num(c.top_solid_infill_flow_ratio)+' ×',15,500,ink,340)
  text(445,229,'Material '+num(p.from.flow)+' × · Prozess '+num(c.print_flow_ratio)+' ×',14,400,muted,340)
 }
 const seconds=report.seconds,minutes=seconds==null?'–':num(Math.ceil(seconds/60),0)+' min'
 const metrics=[['Ausgangswert',stage(p.base)],['Schritt',num(p.step,2)+' %'],[purge?'Spülfaktor':'Stufen',purge?num(p.scale)+' ×':p.count],['Material geschätzt',num(report.grams,2)+' g'],['Zeit geschätzt',minutes]]
 for(const [i,[name,v]] of metrics.entries()){
  const x=40+i*152
  text(x,276,name,13,500,muted,150)
  text(x,301,v,19,700,ink,149)
 }
 rule(40,316,800)
 const intro=purge?['Jede Probe beim Abnehmen beschriften. Ein Wechsel pro Testplatte.','Eine und vier Farblagen auf Farbschleier und Lücken prüfen.']:
  bridge?['Die Kerben auf dem breiten Fuß zeigen die Nummer. Die freie Unterseite vergleichen.','Den größten Durchhang gegenüber einer geraden Bezugslinie in Millimetern notieren.']:
  ['Kerben zählen. Die Mitte nach dem Abkühlen im Streiflicht prüfen.','Eine geschlossene, ebene Oberfläche ohne Lücken oder Wülste auswählen.']
 for(const [i,s] of intro.entries())text(40,340+i*21,s,14,400,muted,760)

 const y0=382,step=p.count===7?48:p.count===5?58:70
 rect(40,y0,760,36,faint)
 const headings=[[54,'Nr.'],[111,purge?'Matrix':'Faktor'],[250,purge?'Sollmenge':bridge?'Spanne':'Änderung'],[386,'Befund'],[610,bridge?'Durchhang':'Punkte 1–5'],[735,'Wahl']]
 for(const [x,s] of headings)text(x,y0+23,s,14,700,accent)
 for(const [i,r] of p.rows.entries()){
  const y=y0+36+i*step,o=review?.observations[i],active=review?.selected===r.n
  const ty=y+step/2+5
  if(active)rect(40,y,760,step,'#F2F9F6')
  rule(40,y,800)
  text(54,ty,r.n,18,700,ink)
  text(111,ty,stage(r.value),16,700,ink,131)
  text(250,ty,purge?num(r.setting,3)+' mm³':bridge?num(p.span)+' mm':r.change?(r.change>0?'+':'')+num(r.change,2)+' %':'Referenz',15,500,r.change?ink:accent,127)
  if(o?.state)text(386,ty,labFindings[p.kind][o.state],15,500,ink,208)
  else rule(386,ty+3,587)
  if(o?.measure!=null)text(610,ty,num(o.measure)+(bridge?' mm':''),15,500,ink,111)
  else{
   rule(610,ty+3,bridge?678:698)
   if(bridge)text(684,ty,'mm',14,400,muted)
  }
  rect(744,ty-15,19,19,'#FFFFFF',muted,4)
  if(active)parts.push('<path d="M748 '+(ty-5)+' l4 4 7 -9" fill="none" stroke="'+accent+'" stroke-width="2.5"/>')
 }
 const bottom=y0+36+p.count*step
 rule(40,bottom,800)
 const last=changes.at(-1),selected=p.rows.find(r=>r.n===review?.selected)
 text(40,bottom+30,selected?'Auswahl · Probe '+selected.n+' · '+stage(selected.value):'Beste Probe ____________________',16,700,ink,389)
 if(last)text(800,bottom+30,labScopes[last.scope]+' · '+stage(last.before)+' → '+stage(last.after),14,500,accent,370,'end')
 else text(800,bottom+30,'Druckdatum ___________________',14,500,muted,369,'end')
 text(40,bottom+65,'Beobachtungen',15,700,ink)
 const first=bottom+94,lines=1+Math.floor((938-first)/26)
 const notes=wrapped(review?.note,53,lines)
 for(let i=0;i<lines;i++){
  const y=first+i*26
  rule(40,y+5,800)
  text(40,y,notes[i]||'',14,400,ink)
 }
 text(40,972,'PROBENKARTEN  /  ENTLANG DER LINIEN TRENNEN',13,700,muted)
 const w=760/p.count
 rule(40,988,800,988,'6 4');rule(40,1121,800,1121,'6 4')
 for(const [i,r] of p.rows.entries()){
  const x=40+i*w,cx=x+w/2
  rule(x,988,x,1121,'6 4')
  text(cx,1011,code,12,500,muted,w-12,'middle')
  text(cx,1039,'Probe '+r.n,17,700,ink,w-12,'middle')
  text(cx,1064,stage(r.value),15,700,accent,w-10,'middle')
  text(cx,1085,purge?p.slot+' → '+p.target:bridge?p.span+' mm · P'+p.slot:'Platz '+p.slot,13,500,muted,w-10,'middle')
  if(purge){
   rect(cx-26,1097,23,10,tone(p.from.color),line,2)
   rect(cx+3,1097,23,10,tone(p.to.color),line,2)
  }else for(let j=0;j<r.n;j++)rect(cx-(r.n-1)*5+j*10-3.5,1098,7,7,tone(p.from.color),'#91A5A6',1)
 }
 rule(800,988,800,1121,'6 4')
 text(40,1149,'Mengen und Zeiten stammen aus Probeschnitten. '+(bridge?'Durchhang in Millimetern eintragen.':'1 Punkt = schwach · 5 Punkte = sehr gut.'),13,400,muted,760)
 parts.push('</svg>')
 return parts.join('\n')
}
