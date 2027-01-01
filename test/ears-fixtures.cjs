'use strict'
const {box}=require('./braces-fixtures.cjs')
const {earsSample}=require('../core/ears-sample.mjs')
const {earSettings,earDefaults,earProcess}=require('../core/ears-shape.mjs')
const {layoutEars,designEars}=require('../core/ears-geometry.mjs')
const {nearestEar}=require('../core/ears-outline.mjs')
const {attachEars}=require('../core/ears-build.mjs')
const bed={minX:0,maxX:220,minY:0,maxY:220,cx:110,cy:110,H:230,rectangle:true,nozzle:.4,engine:'cp'}
const settings=earSettings(),active=earProcess(settings)
const part=(points,name='Halter',slot=1)=>({points,name,role:'part',slot,printable:true})
const fixture=async(models,options={})=>{
 const profile=earSettings(options.settings)
 const source={models:models||(await earsSample()).map((p,i)=>part(p.points,p.name,i+1)),bed,tools:1,...options}
 const layout=await layoutEars(source,profile)
 const point=(id,x,y,kind='ear',values={})=>({...earDefaults(profile),...nearestEar(layout,{x,y},0,.04),id,kind,...values})
 const design=points=>designEars(layout,points,source)
 const candidate=async points=>attachEars(source.models,await design(points),profile)
 return {source,layout,point,design,candidate}
}
const group=models=>{
 const sets=new Map()
 for(const p of models.filter(m=>m.printable!==false)){
  const key=p.group||p
  if(!sets.has(key))sets.set(key,[])
  sets.get(key).push(p)
 }
 return [...sets.values()]
}
const mixed=async()=>{
 const test=await fixture()
 const marks=[test.point(1,69,85),test.point(2,69,135,'tab',{turn:10}),test.point(3,150.2,128,'disc')]
 const models=await test.candidate(marks)
 return {...test,marks,models}
}
module.exports={box,bed,settings,active,part,fixture,group,mixed}
