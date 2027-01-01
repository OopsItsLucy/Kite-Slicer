// Shared by the picker and host. Status works for the available stock
// RepRapFirmware templates. For file delivery require a narrower profile
// with its own start/end sequence and a matching reported build envelope.
export const isDuet=type=>type==='duet'||type==='dsf'
export function allowsDuet(e){
 return !!e&&!e.block&&!e.personal&&!e.variant&&!e.custom&&!e.hardware&&e.source==='orca'&&
  e.firmware==='reprapfirmware'&&typeof e.machine==='string'&&e.id===e.v+'/'+e.machine&&
  Array.isArray(e.nozzles)&&e.nozzles.length>=1&&e.nozzles.length<=2&&
  e.nozzles.every(d=>Number.isFinite(d)&&d>0&&d<=2)
}
const templates=new Map()
function admit(v,model,name,W,D,H,circle,sizes){
 for(const nozzle of sizes){
  const machine=name+' '+nozzle.toFixed(1)+' nozzle',id=v+'/'+machine
  const minX=circle?-W/2:0,minY=circle?-D/2:0
  templates.set(id,Object.freeze({v,id,model,machine,W,D,H,circle,rectangle:!circle,
   minX,minY,maxX:minX+W,maxY:minY+D,nozzle}))
 }
}
admit('CONSTRUCT3D','Construct 1','Construct 1',225,260,180,false,[.4])
admit('CONSTRUCT3D','Construct 1 XL','Construct 1 XL',325,370,400,false,[.6])
for(const [model,d,h] of [
 ['Artemis 300',290,500],
 ['BOSSdelta 300',300,495],
 ['BOSSdelta 500 0505',500,500],
 ['BOSSdelta 500 0510',500,1000],
 ['BOSSdelta 500 0521',500,2100],
 ['RostockMAX v3.2',270,385],
 ['RostockMAX v4',280,385]
]){
 const key=model==='Artemis 300'?'Artemis':model
 admit('SeeMeCNC','SeeMeCNC '+model,'SeeMeCNC '+key,d,d,h,true,[.4,.5,.7,1])
}
export const duetTemplate=id=>templates.get(id)
export function duetFileProfile(e){
 const stock=duetTemplate(e?.id)
 return !!stock&&allowsDuet(e)&&e.cap===1&&e.nozzles.length===1&&
  e.nozzles[0]===stock.nozzle&&Object.keys(stock).every(key=>e[key]===stock[key])
}
export const noDuetUpload='Für diese RepRapFirmware-Vorlage sind nur Status und Dateiliste verfügbar.'
export function duetGeometryIssue(stock,bed){
 if(!stock)return noDuetUpload
 if(!bed)return 'Duet meldet keinen eindeutig vergleichbaren Bauraum.'
 const shape=stock.circle?bed.kind==='delta'&&bed.radius===stock.W/2:['cartesian','coreXY','coreXZ'].includes(bed.kind)
 if(!shape||bed.minZ!==0||bed.maxZ!==stock.H||['minX','minY','maxX','maxY'].some(k=>bed[k]!==stock[k])){
  return 'Form, Grenzen oder Nullpunkt des gemeldeten Duet-Bauraums weichen von der Vorlage ab.'
 }
 return ''
}
export function duetUploadBlock(d,e){
 if(!isDuet(d?.type))return ''
 if(!d.status?.online)return 'Keine aktuelle Verbindung zum Duet.'
 if(d.profile!==e?.id||d.variant||d.hardware||!duetFileProfile(e))return noDuetUpload
 if(!d.status.canUpload)return d.status.uploadIssue||'Der Duet ist noch nicht bereit.'
 return duetGeometryIssue(duetTemplate(e.id),d.status.build)
}
