import {lx} from './language.mjs'
import {S,h,ic,opt,field,numberInput} from './base.mjs'
import {markColor,markLabel} from './paint-brush.mjs'
export function button(name,icon,label,cls='small',title=label){
 return '<button type="button" class="'+(label?'btn ':'ib ')+cls+'" data-paint-cmd="'+h(name)+'" aria-label="'+h(title)+'"'+(label?'':' data-tip="'+h(title)+'"')+'>'+ic(icon,16)+h(label)+'</button>'
}
export function selectField(name,label,list,value){
 return field(label,'<select name="'+name+'">'+list.map(([k,v])=>opt(k,lx(v),value)).join('')+'</select>')
}
export function numeric(name,label,value,min,max,unit='mm',step='any'){
 return field(label,numberInput(name,value,min,max,step,unit,'required'))
}
export const round=v=>Math.round(v*1000)/1000
export function picker(kind,name,selected,{keep=false,erase=true,all=false,source=false}={}){
 const marks=kind==='color'?S.tools.map((_,i)=>i+1):[1,2]
 const choices=marks.map(n=>opt(n,markLabel(kind,n),selected)).join('')
 const reset=source?lx('Unmarkiert'):markLabel(kind,0)
 return '<span class="paint-picker"><i></i><select name="'+h(name)+('" aria-label="'+lx('Farbe oder Markierung')+'">')+
  (all?opt('all',kind==='color'?lx('Alle Farben'):lx('Alle Markierungen'),selected):'')+choices+
  (erase?opt(0,reset,selected):'')+(keep?opt(-1,lx('Unverändert'),selected):'')+'</select></span>'
}
export function colorPickers(root,kind){
 for(const el of root.querySelectorAll('.paint-picker')){
  const n=+el.querySelector('select').value
  el.classList.toggle('paint-void',!(n>0))
  el.style.setProperty('--ink',n>0?markColor(kind,n):'transparent')
 }
}
export function resolutionChoice(){
 return selectField('resolution',lx('Oberflächendetail'),[[.06,lx('Sehr fein · 0,06 mm')],[.12,lx('Fein · 0,12 mm')],[.24,lx('Normal · 0,24 mm')],[.48,lx('Grob · 0,48 mm')] ],.12)
}
