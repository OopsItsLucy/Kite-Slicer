'use strict'
// Run only for a local private build. No project, device IP or connection
// credentials are needed. Do not copy this folder into a public package.
const fs=require('node:fs')
const path=require('node:path')
const {localChoices}=require('../core/user-presets.cjs')
const read=file=>{
 const stat=fs.lstatSync(file)
 if(!stat.isFile()||stat.size>2*1024**2)throw Error('Invalid preset file')
 return JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))
}
function migrate(source,home){
 if(!source||!home||!fs.lstatSync(home).isDirectory()||!fs.lstatSync(source).isDirectory())throw Error('Provide a private local folder and an existing Kite data folder')
 const dir=path.join(home,'printer-presets-v1')
 if(fs.existsSync(dir))throw Error('Existing presets will not be overwritten')
 const selected=localChoices(read(path.join(source,'device.json')).saved)
 const incoming=path.join(source,'user')
 if(!fs.lstatSync(incoming).isDirectory())throw Error('Missing user folder')
 const stage=fs.mkdtempSync(path.join(home,'.presets-'))
 let total=0
 try{
  for(const kind of ['machine','process','filament']){
   const child=path.join(incoming,kind)
   if(!fs.existsSync(child)||!fs.lstatSync(child).isDirectory())continue
   const dest=path.join(stage,'user',kind)
   fs.mkdirSync(dest,{recursive:true,mode:0o700})
   for(const e of fs.readdirSync(child,{withFileTypes:true})){
    if(!e.isFile()||!e.name.endsWith('.json'))continue
    const preset=read(path.join(child,e.name))
    if(!preset||!preset.name||!preset.inherits)continue
    for(const k of Object.keys(preset))if(/gcode|post_process|mac|password|token|key|include|url|secret|host|^ip$/i.test(k))delete preset[k]
    fs.writeFileSync(path.join(dest,String(++total)+'.json'),JSON.stringify(preset),{flag:'wx',mode:0o600})
   }
  }
  if(!total&&!selected.length)throw Error('No profiles to migrate')
  fs.writeFileSync(path.join(stage,'selection.json'),JSON.stringify({version:1,saved:selected}),{flag:'wx',mode:0o600})
  fs.renameSync(stage,dir)
  return {presets:total,choices:selected.length}
 }finally{
  if(fs.existsSync(stage))fs.rmSync(stage,{recursive:true,force:true})
 }
}
if(require.main===module)console.log(migrate(process.argv[2],process.argv[3]))
module.exports={migrate}
