'use strict'
// The only accepted input is an immutable local PlateStore result. Additional
// checks bind it to a single-nozzle profile and the actual reported envelope.
// This validator neither rewrites nor executes commands from the file.
const {createHash,randomUUID}=require('node:crypto')
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads')
const {duetFileProfile,duetTemplate,noDuetUpload}=require('./duet-profile.mjs')
const {DuetError,directory}=require('./duet-http.cjs')
const MiB=1024**2
const rejected='Unbestätigte RepRapFirmware-Datei. Bitte die Platte mit der passenden Vorlage neu slicen.'
const outside='Mindestens eine Bewegung liegt außerhalb des bestätigten Duet-Bauraums.'
const heaterError='Die Temperatur der Druckdatei überschreitet die bestätigte Duet-Heizungsgrenze.'
const unexplained='Die Druckdatei enthält für die Duet-Ablage nicht freigegebene Befehle.'
const stop=(message=rejected)=>{throw new DuetError(message)}
const number=/^-?(?:\d+(?:\.\d*)?|\.\d+)$/
const check=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi
function snapshot(config,item,e,hardware){
 if(!duetFileProfile(e)||config.profile!==e.id||config.variant||config.hardware||
    item?.id!==e.id||item.machine!==e.machine||item.hardware!==''||item.slots!==1)stop(noDuetUpload)
 const {bytes,sha}=item.code||{}
 if(!Number.isSafeInteger(bytes)||!check(bytes,1,150*MiB)||typeof sha!=='string'||!/^[a-f0-9]{64}$/.test(sha))stop()
 if(!hardware?.controlled||!hardware.single||!hardware.maxTemp||!hardware.maxBed)stop()
 return Object.freeze({stock:duetTemplate(e.id),bytes,sha,maxTemp:hardware.maxTemp,maxBed:hardware.maxBed})
}
function checkName(filename){
 if(typeof filename!=='string'||!/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{1,61}\.gcode$/.test(filename)||filename.includes('..'))
  stop('Bitte einen kurzen G-Code-Dateinamen ohne Verzeichnisse verwenden.')
}
const names=['printer_settings_id','printer_model','gcode_flavor','nozzle_diameter','filament_diameter',
 'single_extruder_multi_material','manual_filament_change','filament_self_index','filament_type',
 'nozzle_temperature','nozzle_temperature_initial_layer']
function settings(text,target){
 const tags=['HEADER_BLOCK_START','HEADER_BLOCK_END','EXECUTABLE_BLOCK_START','EXECUTABLE_BLOCK_END','CONFIG_BLOCK_START','CONFIG_BLOCK_END']
 const positions=tags.map(tag=>{
  const marker='; '+tag
  const p=text.indexOf(marker)
  if(p<0||text.lastIndexOf(marker)!==p||p!==0&&text[p-1]!=='\n'||!['\r','\n'].includes(text[p+marker.length]))stop()
  return p
 })
 if(positions[0]!==0||positions.some((p,i)=>i>0&&p<=positions[i-1]))stop()
 const [, ,start,end,config,last]=positions
 if(start>16*MiB||text.length-end>4*MiB)stop()
 const command=/^[ \t]*[^; \t\r\n]/m
 if(command.test(text.slice(0,start))||command.test(text.slice(end)))stop()
 const map=new Map()
 for(const line of text.slice(config,last).split(/\r?\n/)){
  const match=line.match(/^; *([a-z_]+) *= *(.+)$/)
  if(!match||!names.includes(match[1]))continue
  if(map.has(match[1])||match[2].length>256)stop()
  map.set(match[1],match[2].trim())
 }
 const a=Object.fromEntries(map),s=target.stock
 if(map.size!==names.length||a.printer_settings_id!==s.machine||a.printer_model!==s.model||
   a.gcode_flavor!=='reprapfirmware'||!number.test(a.nozzle_diameter)||+a.nozzle_diameter!==s.nozzle||
   !number.test(a.filament_diameter)||+a.filament_diameter!==1.75||a.single_extruder_multi_material!==(s.model==='SeeMeCNC BOSSdelta 500 0521'?'0':'1')||
   a.manual_filament_change!=='0'||a.filament_self_index!=='1'||!a.filament_type||/[,;]/.test(a.filament_type))stop()
 for(const value of [a.nozzle_temperature,a.nozzle_temperature_initial_layer])
  if(!number.test(value)||!check(+value,140,target.maxTemp))stop(heaterError)
 return {start,end}
}
function checkXY(s,x,y){
 if(x!=null&&!check(x,s.minX,s.maxX)||y!=null&&!check(y,s.minY,s.maxY))stop(outside)
 if(s.circle&&((x==null)!==(y==null)||x!=null&&Math.hypot(x,y)>s.W/2))stop(outside)
}
const tau=2*Math.PI
const norm=a=>(a%tau+tau)%tau
function arc(stock,start,end,p,dir){
 if([start.X,start.Y,end.X,end.Y].some(v=>!Number.isFinite(v)))stop(unexplained)
 const dx=end.X-start.X,dy=end.Y-start.Y,dist=Math.hypot(dx,dy)
 let cx,cy,r
 if('R' in p){
  if('I' in p||'J' in p||dist===0||dist>2*Math.abs(p.R))stop(unexplained)
  r=Math.abs(p.R)
  const k=dir*Math.sign(p.R)*Math.sqrt(Math.max(0,r*r-dist*dist/4))/dist
  cx=(start.X+end.X)/2-k*dy
  cy=(start.Y+end.Y)/2+k*dx
 }else{
  cx=start.X+(p.I||0);cy=start.Y+(p.J||0)
  r=Math.hypot(start.X-cx,start.Y-cy)
  const finish=Math.hypot(end.X-cx,end.Y-cy)
  if(!r||Math.abs(r-finish)>.01)stop(unexplained)
  r=Math.max(r,finish)
 }
 if(p.P!==undefined&&(!Number.isInteger(p.P)||p.P<1))stop(unexplained)
 const a=Math.atan2(start.Y-cy,start.X-cx),b=Math.atan2(end.Y-cy,end.X-cx)
 const span=!dist||p.P>1?tau:norm(dir*(b-a))
 // For a disk the farthest point is collinear with the two centers.
 // For a rectangle extrema occur at the four cardinal directions.
 const checks=stock.circle?[Math.atan2(cy,cx)]:[0,Math.PI/2,Math.PI,3*Math.PI/2]
 for(const angle of checks){
  if(norm(dir*(angle-a))<=span)checkXY(stock,cx+r*Math.cos(angle),cy+r*Math.sin(angle))
 }
}
const allowed={
 G0:'XYZEF',G1:'XYZEF',G2:'XYZEFIJRP',G3:'XYZEFIJRP',G17:'',G21:'',G28:'',G90:'',G91:'',G92:'E',
 M73:'PQRSC',M82:'',M83:'',M84:'',M104:'ST',M106:'SP',M107:'TP',M109:'ST',
 M140:'S',M190:'S',M201:'XYZE',M203:'XYZE',M204:'PST',M205:'XYZE',M221:'S',
 M566:'XYZE',M572:'DS',T0:'','T-1':''
}
function argumentsOf(cmd,args){
 if(!Object.hasOwn(allowed,cmd))stop(unexplained)
 const params=Object.create(null)
 for(const fragment of args){
  const key=fragment[0],value=fragment.slice(1)
  if(!allowed[cmd].includes(key)||key in params||!number.test(value)||!check(+value,-1e8,1e8))stop(unexplained)
  params[key]=+value
 }
 return params
}
function inspect(text,target){
 const {start,end}=settings(text,target)
 const {stock}=target
 let position={},absolute=false,homed=false,layer=false,extruded=false,heating=false
 for(let cursor=start;cursor<end;){
  const index=text.indexOf('\n',cursor)
  if(index<cursor||index-cursor>8192)stop(unexplained)
  const line=text.slice(cursor,index).replace(/\r$/,'')
  cursor=index+1
  if(/[\r\x00-\x08\x0b-\x1f\x7f]/.test(line))stop()
  if(/^; *(?:CHANGE_LAYER|LAYER_CHANGE)\b/.test(line))layer=true
  if(/^;/.test(line))continue
  const body=line.split(';',1)[0].trim()
  if(!body)continue
  if(/^M486 S(?:-1|\d{1,6})(?: A"[^"\\{}]{1,240}")?$/.test(body))continue
  if(body.startsWith('M557 ')){
   const range=body.match(/^M557 P\d{1,2} X(-?[\d.]+):(-?[\d.]+) Y(-?[\d.]+):(-?[\d.]+)$/)
   if(!range||stock.circle)stop(unexplained)
   checkXY(stock,+range[1],+range[3])
   checkXY(stock,+range[2],+range[4])
   continue
  }
  const [cmd,...args]=body.split(/[ \t]+/)
  const p=argumentsOf(cmd,args)
  if(cmd==='G28'){homed=true;position={};continue}
  if(cmd==='G90'||cmd==='G91'){absolute=cmd==='G90';continue}
  if(cmd==='M104'||cmd==='M109'||cmd==='M140'||cmd==='M190'){
   const nozzle=cmd==='M104'||cmd==='M109'
   if((p.T??0)!==0||!check(p.S,0,nozzle?target.maxTemp:target.maxBed))stop(heaterError)
   if(nozzle)heating=p.S>=140
   continue
  }
  if(cmd==='M572'&&p.D!==0||cmd==='M107'&&(p.T??0)!==0)stop(unexplained)
  if(!['G0','G1','G2','G3'].includes(cmd))continue
  if(!homed)stop(unexplained)
  const next={...position}
  for(const axis of ['X','Y','Z'])if(axis in p)next[axis]=absolute?p[axis]:position[axis]+p[axis]
  checkXY(stock,next.X,next.Y)
  if(next.Z!=null&&!check(next.Z,0,stock.H))stop(outside)
  if(cmd==='G2'||cmd==='G3')arc(stock,position,next,p,cmd==='G3'?1:-1)
  if(layer&&p.E>0&&heating&&next.X!=null&&next.Y!=null&&next.Z!=null)extruded=true
  position=next
 }
 if(!extruded||!layer||!homed)stop()
}
function verify(bytes,target){
 if(bytes.length!==target.bytes||createHash('sha256').update(bytes).digest('hex')!==target.sha)stop()
 const text=bytes.toString('utf8')
 if(text.includes('\x00')||text.includes('\ufffd'))stop()
 inspect(text,target)
}
async function validated(target,filename,code,signal){
 checkName(filename)
 if(typeof code!=='string'||code.length>target.bytes||!code.isWellFormed()||Buffer.byteLength(code)!==target.bytes)stop()
 if(signal?.aborted)stop()
 const bytes=Buffer.allocUnsafeSlow(target.bytes)
 bytes.write(code)
 if(bytes.length<=MiB){verify(bytes,target);return bytes}
 // Keep the host responsive for large plates and transfer the same buffer
 // back after verification, avoiding an extra copy for the HTTP payload.
 return new Promise((resolve,reject)=>{
  const task=new Worker(__filename,{workerData:{type:'duet-check',bytes,target},transferList:[bytes.buffer]})
  let done=false
  const end=(error,result)=>{
   if(done)return
   done=true
   signal?.removeEventListener('abort',cancel)
   if(error)reject(new DuetError(error))
   else resolve(result)
  }
  const cancel=()=>{
   task.terminate().catch(()=>{})
   end('Duet-Verbindung vor der Übertragung prüfen.')
  }
  signal?.addEventListener('abort',cancel,{once:true})
  task.on('error',()=>end(rejected))
  task.on('exit',()=>end(rejected))
  task.on('message',r=>{
   if(r.message)end(r.message)
   else if(r.bytes?.byteLength===target.bytes)end('',Buffer.from(r.bytes.buffer,r.bytes.byteOffset,r.bytes.byteLength))
   else end(rejected)
  })
 })
}
function listed({rows,truncated}){
 const items=[]
 for(const file of rows){
  const {name,folder,bytes,modified}=file
  if(folder||!/\.(?:gcode|gco|g)$/i.test(name)||name.startsWith('.')||
   /[<>\/\\\x00-\x1f\x7f:?#%\u202a-\u202e\u2066-\u2069]/.test(name))continue
  const date=/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/.test(modified)?Date.parse(modified):0
  items.push({id:randomUUID(),name,bytes,at:check(date,0,4102444800000)?date:0,area:directory,
   channels:[],mm:0,grams:0,seconds:0,layer:0,heat:0,bed:0,image:false,detail:false,canOpen:false})
 }
 return {items,area:directory,tree:[],truncated}
}
function matches(list,filename){
 const target=filename.toLowerCase()
 if(list.truncated)stop('Der Duet-Dateikatalog ist unvollständig. Speicher am Gerät prüfen.')
 return list.rows.filter(x=>x.name.normalize('NFKC').trim().replace(/[. ]+$/,'').toLowerCase()===target)
}
if(!isMainThread&&workerData?.type==='duet-check'){
 const {bytes,target}=workerData
 try{
  verify(Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength),target)
  parentPort.postMessage({bytes},[bytes.buffer])
 }catch(e){parentPort.postMessage({message:e instanceof DuetError?e.message:rejected})}
}
module.exports={snapshot,validated,listed,matches}
