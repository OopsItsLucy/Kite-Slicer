'use strict'
// Test the shipped renderer and isolated IPC with simulated advertisements.
// Never connect a device or use a real network here.
const assert=require('node:assert/strict')
const printers=[
 {type:'creality',ip:'192.168.77.31',port:80,model:'K1',name:'Workshop'},
 {type:'anycubic',ip:'192.168.77.32',port:18910,model:'Anycubic Kobra S1'},
 {type:'bambu',ip:'192.168.77.33',port:8883,model:'Bambu Lab P1S',serial:'MOCK000001'},
 {type:'octoprint',ip:'192.168.77.34',port:5000,name:'<img src=x>'}
]
async function discoverySmoke(app,page,shot=async()=>{}){
 await app.evaluate(({ipcMain},rows)=>{
  if(process.env.SLICER_HEADLESS!=='1'||!process.env.SLICER_TEST_DIR)throw Error('An isolated test profile is required')
  ipcMain.removeHandler('desktop:findPrinters')
  ipcMain.handle('desktop:findPrinters',()=>({state:'ok',printers:rows}))
 },printers)
 // Reuse the shipped first-launch dialog. Its initial (network-free) test
 // lookup may have completed before IPC was replaced on a slow runner.
 await page.waitForSelector('.welcome[open] #intro-lan:not(.lan-searching)',{timeout:15000})
 if(!await page.locator('#intro-lan [data-found]').count()){
  await page.evaluate(()=>document.querySelector('#intro-lan [data-lan-action]').click())
 }
 const click=selector=>page.evaluate(sel=>document.querySelector(sel).click(),selector)
 const device='.device-editor[open]'
 const read=()=>page.evaluate(()=>{
  const form=document.querySelector('.device-editor[open] form')
  return Object.fromEntries(['type','profile','ip','port','serial','apiKey','name'].map(k=>[k,form.elements[k].value]))
 })
 await page.waitForSelector('#intro-lan [data-found="3"]',{timeout:15000})
 await shot(app,'discovered-printers')
 assert.equal(await page.locator('#intro-lan img').count(),0)
 await page.locator('#intro-query').fill('Anycubic Cobra Pro 2')
 await click('#intro-matches [data-printer]')
 assert.equal(await page.locator('#intro-usb').isVisible(),true)
 assert.match(await page.locator('#intro-device b').textContent(),/Kobra 2 Pro/)
 await shot(app,'kobra-2-without-ip')
 for(const [index,name] of [[2,'Bambu Lab P1S'],[1,'Anycubic Kobra S1'],[0,'Creality K1']]){
  await click('#intro-lan [data-found="'+index+'"]')
  const profile=await page.locator('#intro-device b').textContent()
  assert.ok(profile.includes(name),profile+' expected '+name)
  assert.ok((await page.locator('#intro-address').textContent()).includes(printers[index].ip))
 }
 assert.ok(await page.locator('#intro-nozzle option').count()>=2)
 await page.selectOption('#intro-nozzle','Creality/Creality K1_CFS-C 0.4 nozzle')
 await page.waitForSelector('#intro-address:not([hidden])')
 assert.equal(await page.locator('#intro-nozzle').inputValue(),'Creality/Creality K1_CFS-C 0.4 nozzle')
 await click('#intro-next')
 await click('#intro-next')
 await click('[data-connect=network]')
 await page.waitForSelector(device,{timeout:35000})
 const first=await read()
 assert.deepEqual([first.type,first.profile,first.ip,first.port],['creality','Creality/Creality K1_CFS-C 0.4 nozzle',printers[0].ip,'80'])
 const dismiss=()=>page.evaluate(()=>document.querySelector('.device-editor[open]').close())
 await dismiss()
 await page.waitForSelector(device,{state:'detached'})
 await page.evaluate(async()=>{
  const {call}=await import('./ui/base.mjs')
  call('addDevice')
 })
 await page.waitForSelector('#device-find [data-found="3"]',{timeout:15000})
 await click('#device-find [data-found="2"]')
 const bambu=await read()
 assert.deepEqual([bambu.type,bambu.profile,bambu.ip,bambu.port,bambu.serial,bambu.apiKey],
  ['bambu','BBL/Bambu Lab P1S 0.4 nozzle',printers[2].ip,'8883',printers[2].serial,''])
 await page.evaluate(()=>{
  const f=document.querySelector('.device-editor[open] form')
  f.elements.apiKey.value='EXAMPLE'
  f.elements.name.value='My machine'
  f.elements.name.dispatchEvent(new Event('input'))
 })
 await click('#device-find [data-found="1"]')
 const kobra=await read()
 assert.deepEqual([kobra.type,kobra.profile,kobra.ip,kobra.port,kobra.serial,kobra.apiKey,kobra.name],
  ['anycubic','Anycubic/Anycubic Kobra S1 0.4 nozzle',printers[1].ip,'18910','','','My machine'])
 await shot(app,'discovered-kobra')
 await click('#device-find [data-found="3"]')
 const server=await read()
 assert.deepEqual([server.type,server.port,server.profile],['octoprint','5000',''])
 await dismiss()
 assert.equal(await page.evaluate(async()=>(await import('./ui/base.mjs')).S.devices.length),0)
 console.log('Local discovery UI passed for K1 CFS-C, Kobra S1, P1S and a print server. No pairing or credentials.')
}
module.exports={discoverySmoke}
