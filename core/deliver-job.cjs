'use strict'
// A send is always tied to one immutable plate token and one connection.
// The renderer can ask for a dialog, but cannot provide commands, a remote
// path, additional network endpoints or an approval.
const {isDuet,duetUploadBlock}=require('./duet-profile.mjs')
const {uploadBlock}=require('./connected-slots.mjs')
const {fitsDevice}=require('./machine.mjs')
const {equipment}=require('./output-review.cjs')
const {upload,uploadName}=require('./devices.cjs')
const {canTransfer,canRequestPrint,feederName}=require('./print-capability.mjs')
const {materialsOf,verifyIdle,pending,checkPlan,startStored}=require('./print-start.cjs')

const clean=(value,n=240)=>String(value??'').replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,n)
const waiting=new Set()
function reviewSettings(config={}) {
  const language=config.language==='en'?'en':'de'
  const theme=['dark','night','light'].includes(config.theme)?config.theme:'dark'
  return {theme,language,accent:/^#[0-9a-f]{6}$/i.test(config.accent)?config.accent:''}
}
function selectContext(hub,d,profile,item,print,notes) {
  const status=d.status||{}
  let link,issue='',deliver
  try {
    if(!canTransfer(d)&&!(print&&d.type==='acbridge'))throw Error('Für diese Verbindung ist keine Übertragung eingerichtet.')
    link=hub.link(d.id)
    if (!d.enabled||!status.online||!link.isFresh()) throw Error('Gerät ist offline.')
    if (waiting.has(d.id)) throw Error('Für dieses Gerät läuft bereits eine Übertragung.')
    if (d.type==='bambu'||d.type==='anycubic') {
      if (!status.canUpload) throw Error(status.uploadIssue||'Das Gerät kann gerade keine Datei empfangen.')
      if (d.type==='bambu'&&!item.packet) throw Error('Druckpakete in den Einstellungen aktivieren und die Platte neu slicen.')
      if (d.type==='anycubic'&&status.model!==profile.model) throw Error('Gemeldetes Druckermodell und Profil prüfen.')
      deliver=link.prepareUpload(item,profile)
    }
    if (print) {
      if (!canRequestPrint(d,profile.model,item.slots)) throw Error('Direktstart auf diesem Gerät nicht verfügbar.')
      verifyIdle(d,status,profile.model)
      if (pending(link)) throw Error('Start bereits angefordert. Status am Drucker prüfen.')
    }
    if (d.type==='acbridge') {
      deliver=link.prepareUpload(item,profile)
    } else if (isDuet(d.type)) {
      const problem=duetUploadBlock(d,profile)
      if (problem) throw Error(problem)
      deliver=link.prepareUpload(item,profile)
    } else if (d.type==='elegoo') {
      const problem=uploadBlock(d,{tools:item.tools,stats:{used:item.used}})
      if (problem) throw Error(problem)
      deliver=link.prepareUpload(item)
    }
  } catch(e) {issue=e.message}
  const report=notes?.find?.(n=>n.id===d.id)
  const target={id:d.id,name:d.name,ip:d.ip,type:d.type,issue,info:clean(deliver?.detail,900),
    active:!!status.active,cfs:!!status.cfs,online:!!status.online,ams:!!status.ams,ace:!!status.ace,
    slots:(status.slots||[]).filter(s=>!s.external&&s.loaded).map(s=>({
      key:s.key,slot:s.slot,color:s.color,type:s.type,name:s.name,selected:!!s.selected
    })),
    estimate:report?.estimate===true,note:clean(report?.note,480)}
  return {device:hub.get(d.id),link,socket:link?.socket,session:link?.session,item,profile,shown:status,deliver,target}
}
async function deliverJob({hub,slices,catalog,review,settings},request) {
  const {token}=request,print=request.intent==='print'
  const item=slices.get(token)
  const profile=catalog.find(e=>e.id===item.id&&!e.block)
  if (!profile) throw Error('Das Druckerprofil fehlt. Bitte neu slicen.')
  const tools=print?materialsOf(item):(item.tools||[]).map((t,index)=>({...t,index})).filter(t=>item.used?.includes(t.index))
  const match=hub.list().filter(d=>fitsDevice(d,item.id,item.hardware)&&
    (print?canRequestPrint(d,profile.model,item.slots):canTransfer(d)))
  if (!match.length)throw Error('Kein passendes Ziel. Verbindung und Druckerprofil prüfen.')
  const makePlan=d=>selectContext(hub,d,profile,item,print,Array.isArray(request.notes)?request.notes:[])
  const plans=match.map(makePlan)
  // Re-read the current snapshot without authorizing any action. Keep the
  // original device and plate identities even if a printer reconnects.
  function refresh(id){
    const index=plans.findIndex(p=>p.target.id===id)
    const device=hub.list().find(d=>d.id===id)
    if(index<0||!device||hub.get(id)!==plans[index].device||slices.get(token)!==item||
       !fitsDevice(device,item.id,item.hardware))throw Error('Verbindung oder Druckplatte hat sich geändert. Erneut prüfen.')
    const next=makePlan(device)
    plans[index]=next
    return next.target
  }
  const initial=plans.find(x=>x.target.id===request.id)||plans.find(x=>!x.target.issue)||plans[0]
  const custom=JSON.parse(item.hardware||'{}').size
  const dim=custom?[custom.width,custom.depth,custom.height]:[profile.W,profile.D,profile.H]
  const warnings=[...new Set([...(item.warnings||[]),...(Array.isArray(request.warnings)?request.warnings:[])].slice(0,40).map(t=>clean(t,410)).filter(Boolean))]
  const model={...settings,kind:print?'print':'store',id:initial.target.id,targets:plans.map(x=>x.target),
    title:clean(request.name,82)||'Kite',machine:item.machine,process:item.profile,slots:item.slots,
    dimension:dim.join(' × ')+' mm',nozzle:profile.nozzle,seconds:item.seconds,grams:item.total,tools,
    warnings,feed:equipment([item],catalog)}
  return review(model,async(choice,{assertOpen,progress})=>{
    if (choice?.approve!==true)return null
    const plan=plans.find(x=>x.target.id===choice.id)
    if (!plan) throw Error('Unbekanntes Ziel.')
    if (plan.target.issue) throw Error(plan.target.issue)
    const {device,link,deliver}=plan,id=device.id
    if (waiting.has(id)) throw Error('Es läuft bereits eine Übertragung.')
    const ctx={...plan,choice}
    const assertCurrent=()=>{
      assertOpen()
      if (slices.get(token)!==item||hub.get(id)!==device||hub.link(id)!==link||link.socket!==plan.socket||link.session!==plan.session||
          !link.isFresh()||!fitsDevice(device,item.id,item.hardware)) throw Error('Verbindung oder Druckplatte hat sich geändert. Erneut prüfen.')
    }
    const label=clean(choice.name,82)
    if (!label)throw Error('Dateinamen eingeben.')
    const packet=device.type==='bambu'
    const filename=uploadName(label.replace(/\.gcode\.3mf$/i,''))+(packet?'.3mf':'')
    const proof={}
    waiting.add(id)
    try{
      assertCurrent()
      if (print)checkPlan(ctx)
      const code=await slices.read(token,packet?'packet':'code')
      assertCurrent()
      if (print)checkPlan(ctx)
      const key=deliver?'':hub.key(device)
      progress('sending')
      if (deliver)await deliver(filename,code,assertCurrent)
      else await upload(device,key,filename,code,print?proof:undefined)
      const result={id,filename,state:'stored',title:label,estimate:choice.estimate===true&&plan.target.estimate}
      if (print) {
        try {
          result.state=await startStored(ctx,{assertCurrent,progress,key,filename,storage:proof.storage})
          const system=feederName(device.type).toLowerCase()
          if(system&&choice.source===system){
            result.routes=tools.map(({index})=>{
              const slot=plan.target.slots.find(s=>s.key===choice.routes[index])
              return {tool:index+1,key:slot.key,slot:slot.slot,color:slot.color,type:slot.type}
            })
          }else if(system&&plan.target[system])result.routes=[]
        } catch(e) {
          result.state='withheld'
          if(device.type==='acbridge')result.temporary=true
          result.reason=clean(e.message)
        }
      }
      return result
    } finally {
      try{if(device.type==='acbridge')await link.discard(plan.session)}finally{waiting.delete(id)}
    }
  },refresh)
}
module.exports={deliverJob,reviewSettings}
