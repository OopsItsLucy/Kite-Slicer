import {isPellet} from './feed-units.mjs'
import {fixedHead,fixedIssue} from './fixed-head.mjs'
import {readPause} from './print-pause.mjs'
// Modal parser shared by desktop preview, the input checker and the profile matrix.
// The parser never sends or executes machine instructions.
export const roles=[
 ['Fahrt','#91a3c6'],['Außenwand','#FF984E'],['Innenwand','#FFD066'],['Überhang','#F35870'],['Füllung','#8466E8'],
 ['Vollfüllung','#AC9AFF'],['Oberseite','#35BDB0'],['Unterseite','#428BE2'],['Brücke','#5AAFF9'],['Lücke','#C0937A'],
 ['Stütze','#7ACB62'],['Kontaktfläche','#267A55'],['Haftung','#FFB9CD'],['Spülturm','#E665AE'],['Glätten','#45CFEB'],
 ['Sonstige','#A7B2C7'],['Rückzug','#D62D8E'],['Spülen','#DA75C9'],['Benutzerdefiniert','#9A9592'],
 ['Innenbrücke','#7590dd'],['Schwebende Schale','#c3a9d8']
]
import {tandemMode,tandemStats} from './tandem.mjs'
export const STRIDE=14
export const attr={x:0,y:1,z:2,X:3,Y:4,Z:5,role:6,tool:7,speed:8,flow:9,width:10,height:11,fan:12,temp:13}
export function identify(value){
 const t=value.trim().toLowerCase()
 if(/internal[_ -]+bridge/.test(t))return 19
 if(/floating vertical shell/.test(t))return 20
 if(/overhang|overhang_wall/.test(t))return 3
 if(/external perimeter|outer wall|wall-outer/.test(t))return 1
 if(/inner wall|perimeter|wall-inner/.test(t))return 2
 if(/support.*(interface|contact)|support-interface/.test(t))return 11
 if(/support|raft/.test(t))return 10
 if(/top|skin/.test(t))return 6
 if(/bottom/.test(t))return 7
 if(/bridge/.test(t))return 8
 if(/gap/.test(t))return 9
 if(/wipe tower|prime tower|prime-tower/.test(t))return 13
 if(/ironing/.test(t))return 14
 if(/skirt|brim/.test(t))return 12
 if(/solid/.test(t))return 5
 if(/fill/.test(t))return 4
 if(/flush|purge/.test(t))return 17
 if(/custom/.test(t))return 18
 return 15
}
export function parseDuration(s){
 let seconds=0
 for(let match of String(s||'').matchAll(/(\d+(?:\.\d+)?)\s*(d|h|m|s)\b/gi))seconds+=Number(match[1])*({d:86400,h:3600,m:60,s:1}[match[2].toLowerCase()])
 return Math.round(seconds)
}
function arc(x,y,X,Y,p,cw,scale){
 let cx=x+(p.I||0)*scale,cy=y+(p.J||0)*scale
 if(p.R!=null){
  const chord=Math.hypot(X-x,Y-y),r=p.R*scale
  if(chord<1e-8||chord>2*Math.abs(r)+.01)return
  const factor=Math.sqrt(Math.max(0,r*r-chord*chord/4))/chord*(cw?-1:1)*(r<0?-1:1)
  cx=(x+X)/2-(Y-y)*factor;cy=(y+Y)/2+(X-x)*factor
 }
 const rad=Math.hypot(x-cx,y-cy)
 if(!Number.isFinite(rad)||rad<.0001||Math.abs(Math.hypot(X-cx,Y-cy)-rad)>.1)return
 const angle=Math.atan2(y-cy,x-cx)
 let delta=Math.atan2(Y-cy,X-cx)-angle
 if(cw&&delta>=-1e-9)delta-=Math.PI*2
 if(!cw&&delta<=1e-9)delta+=Math.PI*2
 if(p.P>1&&p.P<32)delta+=(cw?-1:1)*2*Math.PI*(Math.round(p.P)-1)
 const steps=Math.min(512,Math.max(2,Math.ceil(Math.abs(delta)/Math.min(.3,2*Math.acos(Math.max(-1,1-.03/rad))))))
 return {cx,cy,angle,delta,rad,steps}
}
const sum=arr=>arr.reduce((s,n)=>s+n,0)
const round=n=>+n.toFixed(3)
const names=/^;\s*(?:TYPE|FEATURE)\s*:\s*(.*)/i
const namedMark=/^;\s*(?:LAYER_CHANGE|CHANGE_LAYER)\b/i
const numberedMark=/^;\s*LAYER\s*:\s*-?\d+\b/i
// A profile can emit a display counter (including LAYER:0 before priming)
// as well as native layer markers. Count a physical layer only once.
function markerFamily(code,declared){
 const named=/^;\s*(?:LAYER_CHANGE|CHANGE_LAYER)\b/im.test(code)
 const numbered=/^;\s*LAYER\s*:\s*-?\d+\b/im.test(code)
 if(!named)return numbered?numberedMark:null
 if(numbered&&declared){
  const count=pattern=>{
   let n=0
   for(const _ of code.matchAll(new RegExp(pattern.source,'gim')))if(++n>declared)break
   return n
  }
  if(count(namedMark)!==declared&&count(numberedMark)===declared)return numberedMark
 }
 return namedMark
}
const num=/([A-Z])\s*(-?(?:\d+(?:\.\d*)?|\.\d+))/gi
const cmd=/^(?:N\d+\s*)?([GMT])0*(\d+)(?:\s|[A-Z]|$)/i
const arr=s=>s?.split(/[,;]/).map(v=>parseFloat(v)||0)||[]
function emptyBounds(){return [Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]}
function expand(b,x,y,z){if(x<b[0])b[0]=x;if(y<b[1])b[1]=y;if(z<b[2])b[2]=z;if(x>b[3])b[3]=x;if(y>b[4])b[4]=y;if(z>b[5])b[5]=z}
const valid=b=>b.every(Number.isFinite)?b.map(round):null

import {layerClock} from './print-clock.mjs'
export function summarize(code){
 const grams=arr(code.match(/^;\s*filament used \[g\]\s*=\s*(.+)/im)?.[1])
 const lengths=arr(code.match(/^;\s*filament used \[mm\]\s*=\s*(.+)/im)?.[1])
 const density=arr(code.match(/^;\s*filament_density\s*[:=]\s*(.+)/im)?.[1])
 const diameter=arr(code.match(/^;\s*filament_diameter\s*[:=]\s*(.+)/im)?.[1])
 const duration=code.match(/^;\s*estimated printing time \(normal mode\)\s*=\s*(.+)/im)?.[1]||code.match(/total estimated time:\s*([^\r\n;]+)/i)?.[1]
 const seconds=parseDuration(duration)||Number(code.match(/^;TIME\s*:\s*(\d+)/m)?.[1]||0)
 const total=Number(code.match(/^;\s*total filament used \[g\]\s*=\s*([\d.]+)/im)?.[1])||sum(grams)
 const swatches=code.match(/^;[ \t]*filament_colou?r[ \t]*=[ \t]*(.+)/im)?.[1]
 const colors=swatches?swatches.split(/[;,]/,64).map(s=>/^#[0-9a-f]{6}$/i.test(s.trim())?s.trim():null):[]
 const types=(code.match(/^;[ \t]*filament_type[ \t]*=[ \t]*(.+)/im)?.[1]||'').split(/[;,]/,64).map(s=>s.replaceAll('"','').trim().slice(0,40))
 const slots=(code.match(/^;\s*filament_settings_id\s*=\s*(.+)/im)?.[1]||'').split(';').map(s=>s.replaceAll('"','').trim())
 const nozzle=Number.parseFloat(code.match(/^;\s*nozzle_diameter\s*=\s*(.+)/im)?.[1]||'.4')
 const printer=code.match(/^;\s*printer_settings_id\s*=\s*(.+)/im)?.[1]
 const layerCount=Number(code.match(/^;\s*(?:total layer number|LAYER_COUNT)\s*:\s*(\d+)/im)?.[1]||0)
 const configuredLayer=Number(code.match(/^;[ \t]*layer_height[ \t]*=[ \t]*(\d+\.?\d*|\.\d+)[ \t]*$/im)?.[1])
 const configuredFirst=Number(code.match(/^;[ \t]*initial_layer_print_height[ \t]*=[ \t]*(\d+\.?\d*|\.\d+)[ \t]*$/im)?.[1])
 const changes=Number(code.match(/^;\s*total filament change\s*=\s*(\d+)/im)?.[1]||0)
 const timing=layerClock(code,layerCount,seconds)
 return tandemStats({grams,lengths,density,diameter,seconds:timing?.seconds||seconds,...(timing?{timing}:{}),total:round(total),colors,types,slots,nozzle,printer,layerCount,changes,...(configuredLayer>0&&Number.isFinite(configuredLayer)?{configuredLayer}:{}),...(configuredFirst>0&&Number.isFinite(configuredFirst)?{configuredFirst}:{}),...(isPellet(printer)?{pellet:true}:{})},tandemMode(printer,code))
}
export function parseMotion(code,{geometry=true,limit=4500000,progress,initialRelative=false,clip,pause,verifyRelay=false,layerFlow=verifyRelay,objectTools=false}={}){
 const summary=summarize(code)
 const head=fixedHead(summary.printer)
 if(head!=null&&!fixedIssue(code,summary.printer,Math.max(1,summary.slots.length,summary.colors.length,summary.grams.length)))summary.physicalTool=head
 let x=0,y=0,z=0,E=0,F=0,unit=1,absolute=true,relativeE=initialRelative,tool=0,prevTool=-1,role=15,fan=0,temp=0,lh=.2,width=summary.nozzle||.4
 let travel=0,printed=0,arcCount=0,badArcs=0,changes=0,retracts=0,dwell=0,totalTime=0,flush=0
 let segments=0,layer=null,wipe=false,purging=false,prevZ=0,lastPrintZ=-1,lastLine=0,active=false,markedZ=false
 let maxSpeed=0,maxFlow=0,maxTemp=0,maxBed=0,maxHeight=0,maxWidth=0,firstPrint=false,maxTravel=0,violation=null
 const pathBounds=emptyBounds(),objectBounds=emptyBounds(),wallBounds=emptyBounds(),towerBounds=emptyBounds(),layerBounds=emptyBounds(),used=new Set()
 const layers=[],events=[],extruded=[],roleLengths=Array(roles.length).fill(0),roleSeconds=Array(roles.length).fill(0),materialMM=[]
 const mark=markerFamily(code,summary.layerCount),hasMarks=!!mark
 const chunks=[],sourceChunks=[],chunkSize=65536
 let chunk,source,lineAt=0
 // Sparse quadruplets for preview only. Layer and tool are zero based.
 // Keep explicit flush lengths separate, including stationary purge moves.
 let consumption=layerFlow?[]:null
 const indices=layerFlow?new Int32Array(64).fill(-1):null
 function collect(mm,flushMove){
  if(!consumption||!(mm>0)||tool<0||tool>=64)return
  if(verifyRelay&&layer&&!layer.feedLine)layer.feedLine=lastLine
  let i=indices[tool],at=layers.length-1
  if(i<0||consumption[i]!==at){
   if(consumption.length>=1048576){consumption=null;return}
   i=indices[tool]=consumption.length
   consumption.push(at,tool,0,0)
  }
  consumption[i+(flushMove?3:2)]+=mm
 }
 function begin(at){
  if(layer)layer.end=segments
  layer={start:segments,end:segments,z:round(at),height:lh,time:0,distance:0,changes:0,line:lastLine}
  // TYPE / FEATURE stays in effect across layer changes. Single-wall prints
  // often set it only once for the entire perimeter above their base.
  layers.push(layer);active=true;markedZ=false
 }
 function add(X,Y,Z,kind,speed,rate){
  if(geometry&&segments>=limit)throw Error('Die Vorschau enthält zu viele Bewegungen. Kleinere Platte oder gröbere Auflösung wählen.')
  if(geometry){
   if(segments%chunkSize===0){chunk=new Float32Array(chunkSize*STRIDE);chunks.push(chunk);source=new Uint32Array(chunkSize);sourceChunks.push(source)}
   source[segments%chunkSize]=lineAt
   let i=segments%chunkSize*STRIDE
   chunk[i]=x;chunk[i+1]=y;chunk[i+2]=z;chunk[i+3]=X;chunk[i+4]=Y;chunk[i+5]=Z
   chunk[i+6]=kind;chunk[i+7]=tool;chunk[i+8]=speed;chunk[i+9]=rate;chunk[i+10]=width;chunk[i+11]=lh;chunk[i+12]=fan;chunk[i+13]=temp
  }
  if(kind!==0&&kind!==16&&kind!==17&&kind!==18){
   if(clip&&!violation&&clip(x,y,X,Y))violation={layer:layers.length,line:lastLine}
   expand(pathBounds,x,y,z);expand(pathBounds,X,Y,Z)
   if(kind===13){expand(towerBounds,x,y,z);expand(towerBounds,X,Y,Z)}
   else if(kind!==12&&kind!==10&&kind!==11){
    expand(objectBounds,x,y,z);expand(objectBounds,X,Y,Z)
    if(kind===1||kind===2||kind===3){expand(wallBounds,x,y,z);expand(wallBounds,X,Y,Z)}
   }
   if(layers.length===1){expand(layerBounds,x,y,z);expand(layerBounds,X,Y,Z)}
  }
  segments++;x=X;y=Y;z=Z
 }
 let i=0
 while(i<code.length){
  lineAt=i
  let j=code.indexOf('\n',i);if(j<0)j=code.length
  let line=code.slice(i,j).trim();i=j+1;lastLine++
  if((lastLine&32767)===0)progress?.(i/code.length)
  if(!line)continue
  if(line[0]===';'){
   if(mark?.test(line)){begin(z);continue}
   let r
   if((r=line.match(names)))role=identify(r[1])
   else if((r=line.match(/^;\s*(?:Z_HEIGHT|Z)\s*:\s*([\d.-]+)/i))&&layer&&Number.isFinite(+r[1])){layer.z=+r[1];if(layer.z>prevZ)layer.height=round(layer.z-prevZ);prevZ=layer.z;markedZ=true}
   else if((r=line.match(/^;\s*(?:HEIGHT|LAYER_HEIGHT)\s*:\s*([\d.]+)/i))){lh=+r[1]||lh;if(layer)layer.height=lh}
   else if((r=line.match(/^;\s*(?:WIDTH|LINE_WIDTH)\s*:\s*([\d.]+)/i)))width=+r[1]||width
   else if(/^;\s*WIPE_START/i.test(line))wipe=true
   else if(/^;\s*WIPE_END/i.test(line))wipe=false
   else if(/^;\s*FLUSH_START/i.test(line))purging=true
   else if(/^;\s*FLUSH_END/i.test(line))purging=false
   continue
  }
  if(active&&line.startsWith('M104 S')&&line.includes('; Slicer temperature '))events.push({type:'temp',temp:parseInt(line.slice(6)),layer:layers.length,line:lastLine,z:layer.z})
  const pos=line.indexOf(';');if(pos>=0)line=line.slice(0,pos).trim()
  if(/^(?:START_PRINT|PRINT_START|G9111)\b/i.test(line)){
   const hot=line.match(/\b(?:EXTRUDER_TEMP|EXTRUDERTEMP|EXTRUDER|TOOL_TEMP|HOTEND_TEMP)\s*=\s*([0-9.]+)/i)
   const bed=line.match(/\b(?:BED_TEMP|BEDTEMP|BED)\s*=\s*([0-9.]+)/i)
   if(hot&&Number.isFinite(+hot[1])){temp=+hot[1];maxTemp=Math.max(temp,maxTemp)}
   if(bed&&Number.isFinite(+bed[1]))maxBed=Math.max(+bed[1],maxBed)
   continue
  }
  if(active&&/^[MP]/i.test(line)){
   const command=readPause(line,pause)
   if(command)events.push({type:'pause',layer:layers.length,line:lastLine,z:layer.z,...(verifyRelay?{command}:{})})
  }
  const m=cmd.exec(line);if(!m)continue
  const letter=m[1].toUpperCase(),g=Number(m[2])
  if(letter==='T'){
   if(g>=64)continue
   const slot=g===summary.physicalTool?0:g
   if(slot!==prevTool&&prevTool>=0&&active){changes++;layer.changes++;events.push({type:'tool',tool:slot,from:prevTool,at:segments,layer:layers.length,line:lastLine,z:layer.z})}
   prevTool=tool=slot;continue
  }
  if(letter==='M'&&g===82){relativeE=false;continue}
  if(letter==='M'&&g===83){relativeE=true;continue}
  if(letter==='G'&&g===90){absolute=true;continue}
  if(letter==='G'&&g===91){absolute=false;continue}
  if(letter==='G'&&g===20){unit=25.4;continue}
  if(letter==='G'&&g===21){unit=1;continue}
  if(letter==='G'&&g>4&&g!==92)continue
  if(letter==='M'&&![104,109,106,107,140,190].includes(g))continue
  const p={}
  num.lastIndex=0;let hit
  while((hit=num.exec(line)))p[hit[1].toUpperCase()]=Number(hit[2])
  if(letter==='M'){
   if(g===104||g===109){temp=p.S??p.R??temp;maxTemp=Math.max(temp,maxTemp)}
   if(g===140||g===190)maxBed=Math.max(p.S??p.R??0,maxBed)
   if(g===106&&(!p.P||p.P===0))fan=Math.round(100*(p.S??255)/255)
   if(g===107&&(!p.P||p.P===0))fan=0
   continue
  }
  if(g===92){if(p.X!=null)x=p.X*unit;if(p.Y!=null)y=p.Y*unit;if(p.Z!=null)z=p.Z*unit;if(p.E!=null)E=p.E*unit;continue}
  if(g===4){dwell+=(p.S||0)+(p.P||0)/1000;continue}
  if(p.F!=null)F=p.F*unit/60
  const X=p.X==null?x:p.X*unit+(absolute?0:x),Y=p.Y==null?y:p.Y*unit+(absolute?0:y),Z=p.Z==null?z:p.Z*unit+(absolute?0:z)
  const de=p.E==null?0:p.E*unit-(relativeE?0:E)
  E+=de
  if(![X,Y,Z,de,F].every(Number.isFinite))throw Error('Ungültiger G-Code in Zeile '+lastLine)
  if(!hasMarks&&de>0&&(g===2||g===3||Math.hypot(X-x,Y-y)>.0001)&&Z>lastPrintZ+.0001){begin(Z);lastPrintZ=Z}
  if(!active){x=X;y=Y;z=Z;continue}
  const a=g===2||g===3?arc(x,y,X,Y,p,g===2,unit):null
  if(a)arcCount++
  else if(g===2||g===3)badArcs++
  const length=a?Math.hypot(a.delta*a.rad,Z-z):Math.hypot(X-x,Y-y,Z-z)
  if(de<-.05&&!wipe)retracts++
  if(purging&&de>0)flush+=de
  if(consumption&&de>0&&(purging||role===17&&!wipe))collect(de,true)
  if(length<.00001){x=X;y=Y;z=Z;continue}
  const kind=purging?17:wipe||de<0?16:de>0?role:0
  const time=length/Math.max(.5,F)
  let flow=0
  if(kind!==0&&kind!==16&&kind!==17&&kind!==18){
   printed+=length
   extruded[tool]=(extruded[tool]||0)+de
   if(consumption)collect(de,false)
   if(objectTools&&((kind>=1&&kind<=9)||kind===14||kind===19||kind===20)&&Math.hypot(X-x,Y-y)>.0001){
    const paths=layer.objectTools??=[]
    if(!paths.includes(tool))paths.push(tool)
   }
   const byRole=materialMM[tool]??=Array(roles.length).fill(0)
   byRole[kind]+=de
   used.add(tool)
   if(prevTool<0)prevTool=tool
   firstPrint=true
   flow=de*Math.PI*((summary.diameter[tool]||1.75)/2)**2/time
   if(!markedZ){
    layer.z=round(Z)
    if(Z>prevZ)layer.height=round(Z-prevZ)
    prevZ=Z;markedZ=true
   }
   maxSpeed=Math.max(maxSpeed,F);maxFlow=Math.max(maxFlow,flow);maxHeight=Math.max(maxHeight,lh);maxWidth=Math.max(maxWidth,width)
  }else if(kind===0){travel+=length;maxTravel=Math.max(maxTravel,F)}
  totalTime+=time;layer.time+=time;layer.distance+=length;roleLengths[kind]+=length;roleSeconds[kind]+=time
  if(a){
   const startZ=z
   for(let b=1;b<a.steps;b++){const ang=a.angle+a.delta*b/a.steps;add(a.cx+Math.cos(ang)*a.rad,a.cy+Math.sin(ang)*a.rad,startZ+(Z-startZ)*b/a.steps,kind,F,flow)}
  }
  add(X,Y,Z,kind,F,flow)
 }
 if(layer)layer.end=segments
 // A layer marker may appear ahead of the Z move and ahead of the tool
 // selection. Resolve event height once the first deposition is known.
 for(const event of events)event.z=layers[event.layer-1]?.z??event.z
 const seconds=summary.seconds||Math.round(totalTime+dwell)
 if(totalTime>0)for(let l of layers)l.seconds=seconds*l.time/totalTime
 if(!summary.grams.length){
  summary.grams=Array.from(extruded,(x,i)=>round((x||0)*Math.PI*((summary.diameter[i]||1.75)/2)**2*(summary.density[i]||1.24)/1000))
  summary.total=round(sum(summary.grams));summary.estimate=true
 }
 if(summary.tandem&&materialMM[0]&&materialMM.length===1)materialMM.push(materialMM[0].slice())
 if(geometry&&chunk){
  const count=(segments-1)%chunkSize+1
  chunks[chunks.length-1]=chunk.slice(0,count*STRIDE)
  sourceChunks[sourceChunks.length-1]=source.slice(0,count)
 }
 const stats={...summary,seconds,changes:changes||summary.changes,events,used:[...used],travel,printed,arcCount,badArcs,retracts,extruded,materialMM,flush,maxSpeed,maxFlow,maxHeight,maxWidth,maxTemp,maxBed,roleLengths,roleSeconds,pathBounds:valid(pathBounds),objectBounds:valid(objectBounds),wallBounds:valid(wallBounds),towerBounds:valid(towerBounds),layerBounds:valid(layerBounds),firstPrint,lines:lastLine}
 stats.violation=violation;stats.maxTravel=maxTravel
 return {chunks,sourceChunks,chunkSize,layers,segments,stats,...(layerFlow?{layerFlow:consumption?new Float64Array(consumption):null}:{})}
}
