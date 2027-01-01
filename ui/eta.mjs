import {lx,isEnglish,numberLocale} from './language.mjs'
import {time} from './base.mjs'
function span(value){
 if(value<=60)return (isEnglish()?'under a minute':'unter 1 min')
 if(value<3600)return Math.round(value/60)+' min'
 const minutes=Math.round(value/60)
 return Math.floor(minutes/60)+' h '+String(minutes%60).padStart(2,'0')+' min'
}
const endAt=seconds=>new Date(Date.now()+seconds*1000).toLocaleTimeString(numberLocale(),{hour:'2-digit',minute:'2-digit'})
function range(e){
 if(e.high<60)return span(e.high)
 if(e.high>=3600)return span(e.low)+' – '+span(e.high)
 if(e.low<60)return (isEnglish()?'up to ':'bis zu ')+Math.ceil(e.high/60)+' min'
 return Math.floor(e.low/60)+'–'+Math.ceil(e.high/60)+' min'
}
export function etaText(s){
 const e=s?.forecast
 if(!s?.active||!s.online)return null
 if(s.state==='paused'||e?.phase==='paused')return {title:lx('Pausiert')}
 if(e?.phase==='attention')return {title:lx('Eingriff erforderlich')}
 if(e?.phase==='finishing'||s.percent>=100)return {title:lx('Abschluss läuft')}
 if(e?.phase==='updating'||!e?.seconds)return {title:lx('Restzeit wird ermittelt …')}
 const item=e.range?range(e):span(e.seconds)
 const title=item===span(30)?(isEnglish()?'Less than a minute':'Unter 1 min'):(e.range?lx('Noch'):lx('Noch ca.'))+' '+item
 const low=endAt(e.low),high=endAt(e.high)
 const end=e.range&&low!==high?low+'–'+high:endAt(e.seconds)
 const sources=[]
 if(e.plan)sources.push(lx('Druckplan'))
 if(e.curve)sources.push(lx('Schichtzeiten'))
 if(e.pace)sources.push(lx('Druckfortschritt'))
 if(e.learned)sources.push(lx('Druckverlauf'))
 if(!sources.length)sources.push(lx('Laufzeit'))
 const details=[sources.join(' · ')]
 if(e.raw>0)details.push(lx('Drucker meldet')+' '+time(e.raw,true))
 if(e.conflict)details.push(lx('Die Gerätezeit weicht vom Druckverlauf ab.'))
 return {title,end,details:details.join(' · '),conflict:e.conflict}
}
