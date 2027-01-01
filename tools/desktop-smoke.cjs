'use strict'
// A packaged app test for disposable local/hosted desktops. Uses temporary
// settings, generated geometry, no device credentials and no printer IP.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const os=require('node:os')
const {_electron}=require('playwright-core')
const {cube}=require('./matrix.cjs')
const executablePath=path.resolve(process.argv[2])
const home=fs.mkdtempSync(path.join(os.tmpdir(),'kite-desktop-test-'))
const cache=process.argv[3]&&path.resolve(process.argv[3])
const env={...process.env}
for(const key of Object.keys(env))if(/^(SLICER_|PROFILE_PACK|ELECTRON_RUN_AS_NODE|GH_TOKEN|GITHUB_TOKEN)/.test(key))delete env[key]
Object.assign(env,{SLICER_TEST_DIR:home,SLICER_HEADLESS:'1'})
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function shot(app,name){
  if(!process.env.KITE_SHOTS)return
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].webContents.invalidate())
  await delay(800)
  const png=await app.evaluate(async({BrowserWindow})=>(await BrowserWindow.getAllWindows()[0].webContents.capturePage(undefined,{stayHidden:true})).toPNG())
  fs.writeFileSync(path.join(process.env.KITE_SHOTS,name+'.png'),png)
}
async function desktop(first){
  const app=await _electron.launch({executablePath,args:['--user-data-dir='+home],env,timeout:60000})
  const errors=[]
  function pageWatch(p){
    p.on('pageerror',e=>{errors.push(e.message);console.error('Page error',e.message)})
    p.on('console',m=>{if(['error','warning'].includes(m.type()))console.log('Renderer',m.text().slice(-440))})
    p.on('crash',()=>console.error('Desktop renderer crashed'))
  }
  app.on('window',pageWatch)
  app.on('console',m=>{if(m.type()==='error')console.error('Main error',m.text().slice(-350))})
  let page
  try{
    page=await app.firstWindow({timeout:60000})
    if(first){
      await page.waitForSelector('#start:not([hidden])',{timeout:30000})
      await page.waitForFunction(()=>document.querySelector('#bytes')?.textContent?.includes('MB'))
      assert.match(page.url(),/setup\/index.html$/)
      console.log('Setup',await page.locator('#bytes').textContent())
      assert.doesNotMatch(await page.locator('body').innerText(),/creality|orca|\.zip|\.dmg/i)
      const original=await page.locator('h1').innerText()
      await page.locator('#lang').click()
      assert.notEqual(await page.locator('h1').innerText(),original)
      await shot(app,'component-setup')
      await page.locator('#lang').click()
      if(cache){
        await app.evaluate(({dialog},empty)=>{dialog.showOpenDialog=async()=>({filePaths:[empty],canceled:false})},home)
        await page.locator('#details').click()
        await page.locator('#offline').click()
        await page.waitForSelector('#error:visible',{timeout:15000})
        await app.evaluate(({dialog},dir)=>{dialog.showOpenDialog=async()=>({filePaths:[dir],canceled:false})},cache)
      }
      const next=app.waitForEvent('window',{timeout:720000})
      await page.locator(cache?'#offline':'#start').click()
      const problem=page.waitForSelector('#error:visible',{timeout:710000}).then(async()=>{
        throw Error('Setup failed. '+await page.locator('#error').textContent())
      },()=>next)
      page=await Promise.race([next,problem])
    }
    console.log('Workspace starting on',process.platform,process.arch)
    try{
      await page.waitForFunction(()=>document.body?.dataset.ready==='true'||document.querySelector('#splash h2')?.textContent?.includes('konnte nicht starten'),null,{timeout:90000})
      if(!await page.locator('body[data-ready=true]').count())throw Error('Desktop startup failed')
    }catch(error){
      console.error('Desktop diagnostics',await page.evaluate(()=>({
        url:location.protocol,ready:document.readyState,text:document.body?.innerText.slice(-400),
        webgl:!!document.createElement('canvas').getContext('webgl2')
      })).catch(()=>null))
      console.log('Graphics',await app.evaluate(({app})=>app.getGPUFeatureStatus()).catch(()=>null))
      throw error
    }
    assert.match(page.url(),/^slicer:\/\/studio\//)
    const result=await page.evaluate(async()=>{
      const {S}=await import('./ui/base.mjs')
      return {devices:S.devices.length,count:S.boot.catalog.length,images:S.boot.catalog.filter(x=>x.cover).length,
        models:S.models.length,view:S.view,graphics:S.renderer.gl.isCpuRenderer?'CPU':'WebGL',version:S.boot.version}
    })
    console.log(first?'First launch':'Offline relaunch',result)
    assert.equal(result.devices,0)
    assert.equal(result.models,0)
    assert.equal(result.view,'home')
    assert.ok(result.count>=1200&&result.images>400)
    if(first){
      await page.waitForSelector('.welcome[open]')
      await shot(app,'printer-setup')
      await require('../test/desktop-discovery.cjs').discoverySmoke(app,page,shot)
      await require('../test/desktop-cad.cjs').cadSmoke(app,page,shot)
      for(const id of ['Creality/Creality K1 0.4 nozzle','Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle','Anycubic/Anycubic Kobra S1 0.4 nozzle','BBL/Bambu Lab A1 0.4 nozzle']){
        const center=await page.evaluate(async id=>{
          const m=await window.slicer.meta(id)
          return {cx:m.cx,cy:m.cy,id:m.id}
        },id)
        assert.equal(center.id,id)
        const diagnostic=await page.evaluate(async job=>{
          const {stats:s,token}=await window.slicer.slice(job)
          return {token,layers:s.layerCount,seconds:s.seconds,grams:s.total}
        },{id,models:[cube(center)]})
        const {token,...metrics}=diagnostic
        console.log(id,metrics)
        assert.ok(diagnostic.layers>3&&diagnostic.seconds>0&&diagnostic.grams>0)
        if(id.includes('Kobra 2 Pro'))await require('../test/desktop-anycubic.cjs').portalSmoke(app,page,{profile:id,token,name:'Bracket 15mm'})
      }
    }
    assert.deepEqual(errors,[])
  }finally{
    await page?.evaluate(async()=>{if(window.slicer)await window.slicer.close()}).catch(()=>{})
    await app.close().catch(()=>{})
  }
}
async function main(){
  await desktop(true)
  await desktop(false)
  console.log('Packaged app and both engines passed on',process.platform,process.arch)
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{
  fs.rmSync(home,{force:true,recursive:true,maxRetries:4})
})
