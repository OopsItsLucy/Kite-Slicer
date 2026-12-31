import {S,$,$$,uid,h,ic,ib,btn,act,opt,field,hint,tag,numberInput,toggle,modal,confirmFoot,clone,clamp,fmt,grams,time,money,chip,readable,shortMat,run,use,emit,on,call,toast,saveSoon,color} from './base.mjs'
import {cost,rates} from '../core/cost.mjs'

const settings=[
 ['price','Standardpreis','€/kg',9999],['electricity','Strompreis','€/kWh',100],['watts','Mittlere Leistung','W',30000],
 ['machine','Maschinenzeit','€/h',1000],['labor','Arbeitszeit','€/h',1000],['minutes','Handarbeit','min',1e5],
 ['reserve','Materialreserve','%',1000],['other','Sonstige Kosten','€',1e6],['markup','Aufschlag','%',1e4]
]
const defaults=()=>Object.fromEntries(settings.map(([k])=>[k,S.config.rates?.[k]??rates[k]]))
function dialog(v){
 let p=v==='manual'?null:S.preview||S.previews.get(S.plate.id)
 const r=defaults()
 const inputs=p?'':'<div class="grid3 mb20">'+field('Druckzeit',numberInput('hours',2,0,5000,1,'h','required'))+
 field('Minuten',numberInput('min',30,0,59,1,'min','required'))+field('Filament',numberInput('grams',75,0,1e6,'any','g','required'))+'</div>'
 const form=settings.map(([key,label,unit,max])=>field(label,numberInput(key,r[key],0,max,'any',unit,'required'))).join('')
 const body=inputs+'<div class="grid3">'+form+'</div><p class="copy small mt">Leistung und Preise sind einstellbare Annahmen. Verknüpfte Spulen haben Vorrang vor den Filamentprofilen. Der Standardpreis gilt ohne weitere Preisangabe.</p><div id="cost-estimate"></div>'
 const read=d=>Object.fromEntries(settings.map(([k])=>[k,+$('[name='+k+']',d).value]))
 const d=modal({title:'Kostenrechner',icon:'calculator',subtitle:p?p.name:'Freie Berechnung',width:675,body,foot:btn('resetCosts','Vorgaben','rotate-ccw','ghost')+'<span class="grow"></span>'+confirmFoot('Preise speichern'),submit:f=>{
  S.config.rates=read(d);saveSoon()
  if(S.view==='preview')call('previewSidebar')
  if(S.view==='history')call('history')
  toast('Kostensätze gespeichert.')
 }})
 const render=()=>{
  const stats=p?.stats||{seconds:+$('[name=hours]',d).value*3600+ +$('[name=min]',d).value*60,total:+$('[name=grams]',d).value}
  const out=cost(stats,p?.tools||[],read(d),S.inventory.spools)
  let breakdown=[['Material',out.material],['Reserve',out.reserve],['Strom · '+fmt(out.kWh,3)+' kWh',out.energy],['Maschinenzeit',out.machine],['Handarbeit',out.labor],['Sonstiges',out.other]]
  $('#cost-estimate',d).innerHTML='<div class="cost-card mt20"><div>'+breakdown.map(([k,n])=>'<div class="line"><small>'+h(k)+'</small><b>'+money(n)+'</b></div>').join('')+'</div><div><small>Selbstkosten</small><strong>'+money(out.base)+'</strong><small>Mit Aufschlag</small><strong>'+money(out.quote)+'</strong></div></div>'+
  (p?'<div class="row wrap mt">'+out.rows.map(x=>!x.grams?'':chip(p.tools[x.i]?.color,x.i+1,'tiny')+'<small>'+grams(x.grams)+' × '+money(x.price)+'/kg</small>').join('')+'</div>':'')
 }
 d.addEventListener('input',render)
 $('[data-a=resetCosts]',d).onclick=()=>{for(const [k] of settings)$('[name='+k+']',d).value=rates[k];render()}
 render()
}
export function registerCalculator(){use({costDialog:dialog})}
