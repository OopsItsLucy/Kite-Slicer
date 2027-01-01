import {csv} from './table.mjs'

export const ledgeNames={base:'Original',supports:'Automatische Stützen',full:'Volle Schräge',ribs:'Rippen'}
export function ledgeCSV(results, rows, settings){
 const data=[['Aufbau','Schicht_mm','Erste_Schicht_mm','Außenbahn_mm','Winkel_zur_Senkrechten_Grad','Rippen','Lücke_max_mm','Zusatz_cm³','Stützmaterial','Masse_gesamt_g','Dauer_gesamt_s','Gesamt_frei_mm','Schicht_frei','Z_frei_mm','Gesamt_Brücke_mm','Lagen_der_Schräge_frei_mm','Lagen_der_Schräge_Brücke_mm','Andere_Lagen_frei_mm','Andere_Lagen_Brücke_mm']]
 for(const [key,name] of Object.entries(ledgeNames)){
  const row=rows[key]
  if(!row?.summary)continue
  const r=results[key],plans=r?.plans||[]
  const supported=row.support>.01
  const m=supported?null:row.impact
  const count=plans.reduce((s,p)=>s+p.ribCount,0)
  data.push([name,settings.layer,settings.first,settings.line,r?.points?settings.angle:null,
   count||null,count?+Math.max(...plans.map(p=>p.space)).toFixed(3):null,
   r?.volume?+(r.volume/1000).toFixed(4):null,supported?'Ja':'Nein',row.grams,row.seconds,
   m?.all.longestLoose,m?.all.critical?.layer,m?.all.critical?.z,m?.all.longest,m?.inside.longestLoose,m?.inside.longest,
   m?.outside.longestLoose,m?.outside.longest])
 }
 if(data.length===1)throw Error('Noch keine Druckbahnen berechnet.')
 return csv(data)
}
