'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const {MessageChannel}=require('node:worker_threads')
const {prepareCloudFile,handoff}=require('../core/anycubic-file.cjs')
const {portalZoom,portalGeometry}=require('../core/anycubic-cloud.mjs')
const {filesURL,portalPage,allowResource,cloudModel,acceptsCloud,uploadPart,uploadLimit}=require('../core/anycubic-cloud.mjs')
const model='Anycubic Kobra 2 Pro',profile='Anycubic/'+model+' 0.4 nozzle'
test('Anycubic fits its available column at common desktop scales without enlarging the page',()=>{
 for(const [w,h] of [[900,548],[1024,700],[1099,720],[1100,768],[1414,886],[1920,1080]]){
  const rect=portalGeometry(w,h)
  assert.equal(rect.width+rect.x,w)
  assert.equal(rect.height+rect.y,h)
  assert.equal(rect.x,w>=1100?332:290)
  for(const need of [0,1400,1516]){
   const z=portalZoom(rect.width,'files',need)
   assert.ok(z>=.4&&z<=1)
   assert.ok(Math.max(1400,need)*z<=rect.width)
  }
  assert.ok(portalZoom(rect.width,'login')>=portalZoom(rect.width,'files'))
 }
 assert.equal(portalZoom(1024,'files',1400,1.35),1.35)
 assert.equal(portalZoom(1024,'files',1400,2.4),1.5)
})
const code='; Test cube\nG1 X1 Y2\n'
function fixture(){
 const item={id:profile,code:{bytes:Buffer.byteLength(code),sha:createHash('sha256').update(code).digest('hex')},
  direct:true,slots:1,used:[0],tools:[{material:'PLA'}]}
 const slices=new Map([['plate',item]])
 slices.read=async()=>code
 const env={catalog:[{id:profile,model,nozzle:0.4}],slices}
 const prepare=(values={})=>prepareCloudFile(env,{profile,token:'plate',name:'../Tür / 12mm',...values})
 return {item,prepare,slices}
}
test('Only supported stock Anycubic printer profiles can offer a portal job',()=>{
 assert.equal(cloudModel(profile),model)
 assert.ok(acceptsCloud({profile}))
 assert.equal(acceptsCloud({profile,variant:'mod'}),false)
 assert.equal(acceptsCloud({profile,hardware:'custom'}),false)
 for(const x of ['BBL','Anycubic Kobra 2 Neo','Anycubic Kobra 2','Anycubic Kobra S10'])assert.equal(cloudModel('Anycubic/'+x+' 0.4 nozzle'),'')
 const {item,prepare}=fixture()
 assert.deepEqual(prepare({token:null}),{details:{model,nozzle:0.4}})
 assert.throws(()=>prepare({profile:'unknown'}))
 for(const key of [{slots:2},{used:[1]},{direct:false},{hardware:'custom'},{id:'other'}]){
  const original={...item};Object.assign(item,key)
  assert.throws(()=>prepare());Object.assign(item,original);delete item.hardware
 }
 item.code.bytes=uploadLimit+1
 assert.equal(prepare().details.manual,true)
})
test('Changed, expired or tampered data never enters the handoff',async()=>{
 const {prepare,slices,item}=fixture()
 const result=prepare()
 assert.match(result.details.filename,/^Tur-12mm-[a-f0-9]{8}\.gcode$/)
 assert.equal(result.details.material,'PLA')
 assert.equal((await result.read()).toString(),code)
 slices.read=async()=>code.replace('Y2','Y3')
 await assert.rejects(result.read())
 slices.read=async()=>{slices.set('plate',{...item});return code}
 await assert.rejects(result.read())
 assert.equal(result.valid(),false)
})
test('Only the approved HTTPS file page may receive a file',()=>{
 assert.equal(portalPage(filesURL),'files')
 assert.equal(portalPage(filesURL+'/?tab=1'),'files')
 assert.equal(portalPage('https://uc.makeronline.com/login'),'login')
 assert.equal(portalPage(filesURL+'s'),'other')
 for(const url of ['http://cloud-universe.anycubic.com/file','https://cloud-universe.anycubic.com.example.org/file',
  'https://x@cloud-universe.anycubic.com/file','https://uc.makeronline.com:8080','file:///file','data:text/html,test','https://example.com/']){
  assert.equal(portalPage(url),'')
  assert.equal(allowResource({url,resourceType:'mainFrame'}),false)
 }
 assert.equal(allowResource({url:'https://example.org/',resourceType:'script'}),false)
})
class Channel{
 constructor(){
  const {port1,port2}=new MessageChannel()
  const listen=port1.on.bind(port1)
  port1.on=(type,fn)=>listen(type,type==='message'?data=>fn({data}):fn)
  Object.assign(this,{port1,port2})
 }
}
test('Handoff handles multiple chunks, interrupted sessions, and uncertain receipt without replay',async()=>{
 const body=Buffer.alloc(uploadPart*2+37,87)
 for(const mode of ['complete','interrupted','unknown','other']){
  const received=[]
  let page=mode==='other'?'https://uc.makeronline.com/':filesURL
  const contents={isDestroyed:()=>false,getURL:()=>page,postMessage:(command,meta,[port])=>{
   assert.equal(command,'kite-ac-file')
   assert.equal(meta.bytes,body.length)
   port.on('message',part=>{
    received.push(Buffer.from(part))
    if(mode==='interrupted')page='about:blank'
    if(received.length===3&&mode==='unknown')return port.close()
    port.postMessage(received.length===3?'offered':'next')
   })
   port.postMessage('next')
  }}
  const status=await handoff({MessageChannelMain:Channel,contents,current:()=>true,body,filename:'Test.gcode',timeout:3300})
  assert.equal(status,mode==='complete'?'offered':mode==='unknown'?'unknown':'missing')
  assert.equal(received.length,mode==='other'?0:mode==='interrupted'?1:3)
  if(mode==='complete')assert.deepEqual(Buffer.concat(received),body)
 }
})
