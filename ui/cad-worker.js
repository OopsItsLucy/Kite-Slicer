'use strict'
importScripts('/lib/occt/occt-import-js.js')
self.onmessage=async({data})=>{
 try{
  const lib=await occtimportjs({locateFile:name=>'/lib/occt/'+name})
  const {ext,bytes,quality}=data.payload
  const read=['stp','step'].includes(ext)?'ReadStepFile':['iges','igs'].includes(ext)?'ReadIgesFile':'ReadBrepFile'
  const result=lib[read](bytes,{linearUnit:'millimeter',linearDeflectionType:'absolute_value',linearDeflection:quality||.08,angularDeflection:.35})
  if(!result.success||!result.meshes?.length)throw Error('Keine CAD-Flächen gefunden. Datei und Einheit prüfen.')
  let parts=[],total=0
  for(let mesh of result.meshes){
   let p=mesh.attributes.position.array,idx=mesh.index.array
   if(!p?.length||!idx?.length)continue
   total+=idx.length/3
   if(idx.length>6000000||total>5000000)throw Error('Das CAD-Netz ist zu groß. Gröbere Auflösung wählen.')
   const points=new Float32Array(idx.length*3)
   for(let j=0;j<idx.length;j++)for(let k=0;k<3;k++)points[j*3+k]=p[idx[j]*3+k]
   parts.push({points,name:mesh.name||'',color:mesh.color?mesh.color.slice(0,3):null})
  }
  if(!parts.length)throw Error('Keine exportierbaren CAD-Körper gefunden.')
  postMessage({result:parts},parts.map(x=>x.points.buffer))
 }catch(e){postMessage({error:String(e.message||e)})}
}
