// Optional data in our project format. Always keep the mesh as the primary
// representation. Unknown generators and external font/SVG files are ignored.
import {cadRecipe} from './cad-design.mjs'
const forms=new Set(['cube','cylinder','sphere','cone','torus','prism','text','ripple','tray','gear','label'])
const fonts=new Set(['inter_regular','inter_semibold','inter_extrabold','inter_italic','helvetiker_bold','helvetiker_regular','gentilis_bold','optimer_regular'])
const numbers=new Set('w d h t r sides diam bottom top tube size space diameter height ribs twist wall base depth width radius teeth bore rotation dia dx dy angle weight stretch track spacing slant'.split(' '))
const booleans=new Set(['bevel','mirror','fit'])
const choices={
 shape:['wave','straight','hourglass','facet','diamond'],method:['engrave','inlay','raise'],
 holes:['none','left','pair'],level:['L','M','Q','H'],align:['left','center','right']
}
export function recipe(input){
 if(input?.name==='cad'&&input.v===1)return cadRecipe(input)
 if(!input||input.v!==1||!forms.has(input.name)||!input.values||typeof input.values!=='object')return null
 const values={}
 for(const [key,val] of Object.entries(input.values)){
  if(numbers.has(key)&&Number.isFinite(val)&&Math.abs(val)<10000)values[key]=val
  if(booleans.has(key)&&typeof val==='boolean')values[key]=val
  if(Object.hasOwn(choices,key)&&choices[key].includes(val))values[key]=val
  if(key==='font'&&fonts.has(val))values.font=val
 }
 const result={v:1,name:input.name,values}
 if(input.name==='label'){
  if(!['qr','text'].includes(input.kind)||![0,1].includes(input.part))return null
  result.kind=input.kind
  result.part=input.part
  result.pair=!!input.pair
  if(input.kind==='qr'&&typeof input.caption==='string')result.caption=input.caption.slice(0,48).replace(/[\x00-\x1f]/g,' ')
 }
 if(input.name==='label'||input.name==='text'){
  if(typeof input.message!=='string'||input.message.length>(result.kind==='qr'?580:180))return null
  if(result.kind!=='qr'&&!values.font)return null
  result.message=input.message.replaceAll('\0','')
 }
 return result
}
export function labelRecipe(form,options,index,part,pair){
 const {design,entries}=options
 const values={}
 for(const key of [...numbers,...booleans,...Object.keys(choices),'font']){
  const input=form.elements.namedItem(key)
  if(input)values[key]=numbers.has(key)?input.valueAsNumber:booleans.has(key)?input.checked:input.value
 }
 return recipe({v:1,name:'label',part,pair,kind:design.kind,caption:design.captions?.[index],message:entries[index],values})
}
