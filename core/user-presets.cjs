'use strict'
// A local, explicitly supplied legacy profile export is separate from the
// application installation, network credentials and the neutral catalogue.
const fs=require('node:fs')
const path=require('node:path')
const keys=['machine','process','filament','filament_colors','flush_volumes_matrix','flush_volumes_vector']
function localChoices(rows){
 if(!Array.isArray(rows))return []
 return rows.slice(0,512).flatMap(row=>{
  if(!row||typeof row.machine!=='string'||!row.machine.trim()||row.machine.length>300)return []
  const data={}
  for(const name of keys){
   const value=row[name]
   if(typeof value==='string'&&value.length<=8192&&!/[\0\r\n]/.test(value))data[name]=value
  }
  if(!data.machine)return []
  if(data.filament_colors&&!data.filament_colors.split(',').every(x=>/^#[\da-f]{6}(?:[\da-f]{2})?$/i.test(x)))delete data.filament_colors
  for(const name of ['flush_volumes_matrix','flush_volumes_vector']){
   if(data[name]&&!data[name].split('|').every(x=>x.trim()&&Number.isFinite(+x)&&+x>=0&&+x<=10000))delete data[name]
  }
  return [data]
 })
}
function savedPresets(home){
 if(!home)return null
 try{
  const dir=path.join(home,'printer-presets-v1'),file=path.join(dir,'selection.json')
  if(!fs.lstatSync(dir).isDirectory())return null
  const st=fs.lstatSync(file)
  if(!st.isFile()||st.size>2*1024**2)return null
  const data=JSON.parse(fs.readFileSync(file,'utf8'))
  if(data.version!==1||!Array.isArray(data.saved))return null
  return {dir,saved:localChoices(data.saved)}
 }catch{return null}
}
module.exports={savedPresets,localChoices}
