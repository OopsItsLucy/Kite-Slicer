'use strict'
// Test the real panel and its sandbox. All HTTPS is replaced by local
// fixtures in a disposable, headless process before opening the panel.
const assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
async function portalSmoke(app,page,plate,shot=async()=>{}){
 const stub=await app.evaluate(({app,BrowserWindow})=>{
  if(process.env.SLICER_HEADLESS!=='1'||!process.env.SLICER_TEST_DIR||BrowserWindow.getAllWindows().some(w=>w.isVisible()))throw Error('Isolation')
  global.portalSessions=0
  global.fixture=e=>{
   global.portalSessions++
   e.protocol.handle('https',async request=>{
    const f=new URL(request.url)
    if(f.hostname!=='cloud-universe.anycubic.com')return new Response('blocked',{status:403})
    return new Response('<!doctype html><meta charset=utf-8><title>Offline fixture</title><input type=file accept=".png"><input id=file type=file accept=".stl,.gcode"><script>window.count=0;document.getElementById("file").onchange=()=>window.count++</script>',{headers:{'content-type':'text/html'}})
   })
  }
  app.on('session-created',global.fixture)
  return true
 })
 assert.ok(stub)
 const expected=await page.evaluate(async token=>window.slicer.plateCode(token),plate.token)
 const hash=createHash('sha256').update(expected).digest('hex')
 const next=app.waitForEvent('window',{timeout:13000})
 await page.evaluate(job=>{window.panelComplete=window.slicer.anycubicCloud(job)},plate)
 const panel=await next
 try{
  await panel.waitForSelector('#portal:not([hidden])',{timeout:17000})
  const press=sel=>panel.evaluate(sel=>document.querySelector(sel).click(),sel)
  assert.equal(await panel.evaluate(()=>typeof window.slicer),'undefined')
  assert.ok(await panel.locator('#handoff').isDisabled())
  assert.equal(await app.evaluate(()=>global.portalSessions),0)
  assert.match(await panel.locator('#job').textContent(),/Kobra 2 Pro/)
  await shot(app,'cloud-portal',panel)
  assert.ok(await panel.locator('#remember').isChecked())
  await press('#remember') // exercise shared-device mode
  await press('#connect')
  await panel.waitForFunction(()=>document.querySelector('#host')?.textContent.trim().endsWith('cloud-universe.anycubic.com'),null,{timeout:3500,polling:150})
  const readGuest=()=>app.evaluate(async({BrowserWindow,session})=>{
   const w=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/ui/anycubic/index.html'))
   const guest=w.contentView.children.find(v=>v.webContents!==w.webContents)?.webContents
   if(!guest||guest.session===session.defaultSession||guest.session.isPersistent()||w.isVisible())throw Error('Isolation')
   if(guest.getURL()!=='https://cloud-universe.anycubic.com/file')throw Error('Unexpected origin')
   return guest.executeJavaScript('({bridge:[typeof window.slicer,typeof window.kiteCloud,typeof window.require],count:window.count,inputs:document.querySelectorAll("input").length})')
  })
  await panel.waitForFunction(()=>!document.querySelector('#reload').hidden,null,{timeout:3500,polling:150})
  for(let i=0;i<60;i++){
   try{if((await readGuest()).inputs===2)break}catch{}
   await panel.waitForTimeout(100)
  }
  assert.deepEqual(await readGuest(),{bridge:['undefined','undefined','undefined'],count:0,inputs:2})
  assert.equal(await app.evaluate(()=>global.portalSessions),1)
  await panel.waitForFunction(()=>!document.querySelector('#review').hidden,null,{timeout:3500,polling:100})
  await press('#ok')
  assert.ok(await panel.locator('#handoff').isEnabled())
  await press('#handoff')
  await panel.waitForFunction(()=>document.getElementById('feedback')?.dataset.tone==='offered',null,{timeout:5200,polling:120})
  assert.equal((await readGuest()).count,1)
  const actual=await app.evaluate(async({BrowserWindow})=>{
   const w=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/ui/anycubic/index.html'))
   const guest=w.contentView.children.find(v=>v.webContents!==w.webContents).webContents
   return guest.executeJavaScript('(async()=>{const f=document.querySelector("#file").files[0];return {filename:f.name,hash:Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await f.arrayBuffer()))).map(n=>n.toString(16).padStart(2,"0")).join("")}})()')
  })
  assert.match(actual.filename,/^[a-zA-Z0-9._-]+\.gcode$/)
  assert.equal(actual.hash,hash)
  await panel.evaluate(()=>window.kiteCloud.send())
  assert.equal((await readGuest()).count,1)
  await press('#verify')
  assert.ok(await panel.locator('#done').isVisible())
  assert.equal((await readGuest()).count,1)
  await press('#forget')
  await panel.waitForSelector('#connect:visible')
  assert.equal(await panel.locator('#forget').isVisible(),false)
  console.log('Isolated cloud handoff passed. Same file, one handoff, no real account or printer.')
 }finally{
  await app.evaluate(({app})=>app.removeListener('session-created',global.fixture)&&true)
  await panel.evaluate(()=>{window.kiteCloud.close()}).catch(()=>{})
 }
 assert.deepEqual(await page.evaluate(()=>window.panelComplete),{offered:true})
 await accountSmoke(app,page,plate.profile)
}
async function accountSmoke(app,page,profile){
 // This second fixture is deliberately wider than the panel. No upload
 // control exists. The user must still be able to move on to Prepare.
 await app.evaluate(({app})=>{
  global.accountFixture=s=>s.protocol.handle('https',async()=>new Response(
   '<!doctype html><meta charset="utf-8"><style>body{margin:0;min-width:1516px}</style>Offline test account',
   {headers:{'content-type':'text/html'}}))
  app.on('session-created',global.accountFixture)
 })
 let panel
 const open=async()=>{
  const ready=app.waitForEvent('window',{timeout:13000})
  await page.evaluate(profile=>{window.panelComplete=window.slicer.anycubicCloud({profile})},profile)
  panel=await ready
  await panel.waitForSelector('#portal:not([hidden])')
 }
 const press=s=>panel.evaluate(sel=>document.querySelector(sel).click(),s)
 try{
  await open()
  await press('#connect')
  await panel.waitForSelector('#next:visible')
  const checked=await app.evaluate(async({BrowserWindow,session})=>{
   const w=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/ui/anycubic/index.html'))
   const g=w.contentView.children.find(v=>v.webContents!==w.webContents).webContents
   if(g.session===session.defaultSession||w.isVisible()||g.getURL()!=='https://cloud-universe.anycubic.com/file')throw Error('Isolation')
   global.testAccount=g.session
   for(let i=0;i<30;i++){
    if(await g.executeJavaScript('document.body.scrollWidth <= innerWidth+2'))return g.session.isPersistent()
    await new Promise(resolve=>setTimeout(resolve,100))
   }
   return false
  })
  assert.ok(checked)
  await press('#next')
  assert.deepEqual(await page.evaluate(()=>window.panelComplete),{offered:false,go:'prepare'})
  await open()
  await panel.waitForSelector('#next:visible')
  assert.ok(await app.evaluate(({BrowserWindow})=>{
   const w=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/ui/anycubic/index.html'))
   return w.contentView.children.some(v=>v.webContents.session===global.testAccount)
  }))
  await press('#forget')
  await panel.waitForSelector('#connect:visible')
  assert.equal((await panel.evaluate(async()=>(await window.kiteCloud.info()).state)).remember,false)
  console.log('Isolated account reuse, fit, sign-out and onward navigation passed.')
 }finally{
  await app.evaluate(({app})=>{
   app.removeListener('session-created',global.accountFixture)
   delete global.accountFixture
   delete global.testAccount
  })
  await panel?.evaluate(()=>window.kiteCloud.close()).catch(()=>{})
 }
 await page.evaluate(()=>window.panelComplete)
}
module.exports={portalSmoke}
