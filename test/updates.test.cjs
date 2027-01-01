'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const os=require('node:os')
const path=require('node:path')
const {createHash}=require('node:crypto')
const {newer,parseRelease,latest,createUpdates}=require('../core/updates.cjs')
const {permitted,downloader}=require('../core/update-download.cjs')
const {EventEmitter}=require('node:events')
const bytes=Buffer.from('test package')
const hash=createHash('sha256').update(bytes).digest('hex')
const prefix='https://github.com/OopsItsLucy/Kite-Slicer/releases/'
function payload(tag='v0.23.0'){
  return {tag_name:tag,html_url:prefix+'tag/'+tag,draft:false,prerelease:false,
    body:'<!-- kite-de -->\r\n- Prüfung\r\n<!-- /kite-de -->\r\n<!-- kite-en -->\n- Test\n<!-- /kite-en -->',
    assets:['Kite-Slicer-Windows.exe','Kite-Slicer-macOS.dmg'].map(name=>({
      state:'uploaded',name,browser_download_url:prefix+'download/'+tag+'/'+name,
      size:bytes.length,digest:'sha256:'+hash
    }))}
}
const read=data=>parseRelease(data,'0.22.2','win32','x64')
async function fixture(t,overrides={}){
  const home=await fs.mkdtemp(path.join(os.tmpdir(),'kite-updates-'))
  t.after(()=>fs.rm(home,{recursive:true,force:true,maxRetries:3}))
  const sent=[],opened=[],shown=[],progress=[]
  let time=10
  const options={home,current:'0.22.2',platform:'win32',arch:'x64',
    request:async(url,opts)=>{sent.push({url,opts});return Response.json(payload())},
    download:async(release,file,signal,notify)=>{
      assert.equal(release.url,read(payload()).url)
      assert.equal(path.basename(file),'Kite-Slicer-Windows.exe')
      assert.equal(path.dirname(path.dirname(file)),path.join(home,'Updates'))
      notify(bytes.length)
      await fs.writeFile(file,bytes,{flag:'wx'})
    },open:file=>{opened.push(file);return ''},reveal:file=>shown.push(file),
    now:()=>time,progress:data=>progress.push(data),...overrides}
  return {home,options,sent,opened,shown,progress,app:createUpdates(options),tick:()=>{time+=86400000}}
}
test('One early lookup per process catches a release published after the previous daily check',async t=>{
  let tag='v0.22.2',requests=0
  const {app,options}=await fixture(t,{request:async()=>{requests++;return Response.json(payload(tag))}})
  assert.equal((await app.check(true)).state,'current')
  tag='v0.22.4'
  const next=createUpdates(options)
  assert.equal((await next.check(true)).state,'skip')
  const [setup,wizard]=await Promise.all([next.check('startup'),next.check('startup')])
  assert.equal(setup.version,'0.22.4')
  assert.deepEqual(setup,wizard)
  assert.equal((await next.check('startup')).version,'0.22.4')
  assert.equal(requests,2)
  next.later()
  assert.equal((await createUpdates(options).check('startup')).state,'skip')
  tag='v0.22.5'
  assert.equal((await createUpdates(options).check('startup')).version,'0.22.5')
  assert.equal(requests,4)
})
test('Offline early check can retry. A verified download survives the transition out of setup',async t=>{
  let online=false
  const {app,opened}=await fixture(t,{request:async()=>{
    if(!online)throw Error('offline')
    return Response.json(payload())
  }})
  assert.equal((await app.check('startup')).code,'network')
  online=true
  assert.equal((await app.check('startup')).state,'available')
  assert.equal((await app.fetchPackage()).state,'ready')
  assert.equal((await app.check('startup')).state,'ready')
  assert.deepEqual(opened,[])
})
test('Only stable, strictly newer numeric versions are upgrades',()=>{
  for(const [a,b,valid] of [['0.22.2','0.22.1',true],['0.9.9','0.10.0',false],['1.0.0','0.99.9',true],
    ['0.22.2','0.22.2',false],['0.22.2','0.22.2-rc.3',true],['0.1.1-rc','0.1.0',false],['0.1.2\n','0.1.1',false],
    ['0.03.1','0.2.1',false],['1.0','0.2.1',false],['1.0.0','unknown',false]])assert.equal(newer(a,b),valid)
})
test('Same DMG for both chips, EXE for Windows, no different operating system by default',()=>{
  assert.equal(read(payload()).name,'Kite-Slicer-Windows.exe')
  for(const arch of ['x64','arm64']){
    const r=parseRelease(payload(),'0.22.2','darwin',arch)
    assert.equal(r.name,'Kite-Slicer-macOS.dmg')
    assert.deepEqual(r.notes,{de:['Prüfung'],en:['Test']})
  }
  assert.throws(()=>parseRelease(payload(),'0.22.2','linux','x64'),/platform/)
  assert.equal(read(payload('v0.22.2')),null)
})
test('Unreleased, unverified, duplicate, malformed and off-project packages cannot be offered',()=>{
  for(const edit of [d=>d.draft=true,d=>d.prerelease=true,d=>d.html_url+='?x',d=>d.assets.push(d.assets[0]),d=>d.assets=[],
    (_,a)=>a.name+=' ',(_,a)=>a.browser_download_url='https://github.com/example/file.exe',(_,a)=>a.digest=null,(_,a)=>a.digest+='0',
    (_,a)=>a.state='open',(_,a)=>a.size=0,(_,a)=>a.size=1024**3+1,(_,a)=>a.size='1',(_,a)=>a.digest='abc']){
    const d=payload()
    edit(d,d.assets[0])
    assert.throws(()=>read(d),/metadata|incomplete/)
  }
  for(const tag of ['v0.22.3-alpha','v2.1.0/../../','2.1.0','v3.0.0\n'])assert.throws(()=>read(payload(tag)),/metadata/)
})
test('Metadata is bounded and hangs, denied requests and empty stable channels do not count as current',async()=>{
  for(const [status,reason] of [[404,/unpublished/],[403,/limit/],[429,/limit/],[503,/network/]]){
    await assert.rejects(latest({request:async()=>new Response('',{status})}),reason)
  }
  await assert.rejects(latest({request:async()=>new Response('x'.repeat(524289))}),/metadata/)
  await assert.rejects(latest({request:async()=>new Response('{bad')}),/metadata/)
})
test('Background checks are anonymous, deduplicated and limited to once per day per version',async t=>{
  const {app,options,sent,tick}=await fixture(t)
  const [a,b]=await Promise.all([app.check(true),app.check(true)])
  assert.equal(a.state,'available')
  assert.deepEqual(a,b)
  assert.equal(sent.length,1)
  assert.equal(sent[0].url,'https://api.github.com/repos/OopsItsLucy/Kite-Slicer/releases/latest')
  assert.equal(sent[0].opts.credentials,'omit')
  assert.equal(sent[0].opts.redirect,'error')
  assert.equal(sent[0].opts.body,undefined)
  assert.equal(sent[0].opts.headers.Authorization,undefined)
  assert.equal((await createUpdates(options).check(true)).state,'remind')
  app.later()
  assert.equal((await app.check(true)).state,'skip')
  assert.equal(sent.length,1)
  tick()
  assert.equal((await app.check(true)).state,'available')
  assert.equal((await app.check()).state,'available')
  assert.equal(sent.length,3)
})
test('No handoff until the user asks for an already verified download, even after a restart',async t=>{
  const {app,options,opened,shown,progress}=await fixture(t)
  await assert.rejects(app.handoff(),/integrity/)
  await app.check()
  const done=await app.fetchPackage()
  assert.equal(done.state,'ready')
  assert.equal(done.hash,hash)
  assert.equal(progress.at(-1).verifying,true)
  assert.equal(opened.length,0)
  assert.equal((await app.check()).state,'ready')
  await app.handoff(true)
  assert.equal(shown.length,1)
  assert.equal(opened.length,0)
  await createUpdates(options).handoff().then(()=>assert.fail(),e=>assert.match(e.message,/integrity/))
  await app.handoff()
  assert.deepEqual(shown,opened)
  await fs.writeFile(opened[0],Buffer.alloc(bytes.length))
  await assert.rejects(app.handoff(),/integrity/)
  assert.equal(opened.length,1)
})
test('Reopening the app uses only a reverified cache from the exact published version',async t=>{
  const {app,options,opened,shown}=await fixture(t)
  await app.check()
  await app.fetchPackage()
  const restarted=createUpdates({...options,download:async()=>assert.fail('duplicate download')})
  await assert.rejects(restarted.handoff(),/integrity/)
  assert.equal((await restarted.check()).state,'ready')
  assert.equal((await restarted.fetchPackage()).state,'ready')
  assert.equal(opened.length,0)
  await restarted.handoff(true)
  await fs.writeFile(shown[0],Buffer.alloc(bytes.length))
  const changed=createUpdates(options)
  assert.equal((await changed.check()).state,'available')
  await assert.rejects(changed.handoff(),/integrity/)
  assert.equal((await changed.fetchPackage()).state,'ready')
  assert.equal(opened.length,0)
  const next=createUpdates({...options,request:async()=>Response.json(payload('v0.23.1'))})
  assert.equal((await next.check()).state,'available')
  await assert.rejects(next.handoff(),/integrity/)
})
test('Cache entries cannot point to other folders, even if they contain matching bytes',async t=>{
  const {app,home,options}=await fixture(t)
  await app.check()
  await app.fetchPackage()
  const stamp=path.join(home,'updates.json')
  for(const folder of ['0.23.0-../../','../updates/0.23.0-test12','0.23.0-..','0.23.0-a/b123',false]){
    await fs.writeFile(stamp,JSON.stringify({folder}))
    const check=createUpdates(options)
    assert.equal((await check.check()).state,'available')
    await assert.rejects(check.handoff(),/integrity/)
  }
})
test('An interrupted or changed file is not kept or opened',async t=>{
  for(const bad of [Buffer.alloc(1),Buffer.alloc(bytes.length)]){
    const {app,home,opened}=await fixture(t,{download:async(_,file)=>fs.writeFile(file,bad)})
    await app.check()
    assert.deepEqual(await app.fetchPackage(),{state:'error',code:'integrity'})
    assert.deepEqual(await fs.readdir(path.join(home,'Updates')),[])
    await assert.rejects(app.handoff(),/integrity/)
    assert.equal(opened.length,0)
  }
})
test('The first download owns the operation and cancellation removes its private directory',async t=>{
  let started
  const ready=new Promise(r=>started=r)
  const {app,home}=await fixture(t,{download:async(_,file,signal)=>{
    await fs.writeFile(file,'partial')
    started()
    await new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true}))
  }})
  await app.check()
  const running=app.fetchPackage()
  await ready
  assert.equal((await app.fetchPackage()).state,'busy')
  assert.equal((await app.check()).state,'busy')
  app.cancel()
  assert.deepEqual(await running,{state:'error',code:'cancelled'})
  assert.equal(app.busy,false)
  assert.deepEqual(await fs.readdir(path.join(home,'Updates')),[])
})
test('Operating system blocking an installer is reported without a fallback invocation',async t=>{
  let n=0
  const {app}=await fixture(t,{open:()=>{n++;return 'blocked'}})
  await app.check()
  await app.fetchPackage()
  await assert.rejects(app.handoff(),/open/)
  assert.equal(n,1)
})
test('Only the exact release and secure GitHub asset hosts are admitted',()=>{
  const {url}=read(payload())
  assert.equal(permitted(url,url),true)
  assert.equal(permitted('https://release-assets.githubusercontent.com/github-production-release-asset/a?b=c',url),true)
  for(const x of ['http://objects.githubusercontent.com/','https://github.com/other','https://objects.githubusercontent.com.localhost/',
    'https://other@objects.githubusercontent.com/','https://objects.githubusercontent.com:8091/','file:///update.exe','bad']){
    assert.equal(permitted(x,url),false)
  }
})
test('A Chromium download must match the request, exact length, final path and chain',async()=>{
  const release=read(payload()),file='sandbox/test.exe'
  for(const change of ['chain','length','received','destination','interrupted','correct']){
    const s=new EventEmitter()
    Object.assign(s,{webRequest:{onBeforeRequest(fn){s.filter=fn}},setPermissionCheckHandler(){},setPermissionRequestHandler(){},
      downloadURL(url){
        const item=Object.assign(new EventEmitter(),{
          getURLChain:()=>change==='chain'?[url,'https://unrelated.invalid/']:[url],
          getTotalBytes:()=>change==='length'?1:bytes.length,
          getReceivedBytes:()=>change==='received'?1:bytes.length,
          getSavePath:()=>change==='destination'?file+'x':file,
          setSavePath:x=>assert.equal(x,file),cancel(){this.emit('done',{},'cancelled')}
        })
        let cancelled=false
        s.emit('will-download',{preventDefault(){cancelled=true}},item)
        if(cancelled)return
        item.emit('updated',{},change==='interrupted'?'interrupted':'progressing')
        item.emit('done',{},'completed')
      }})
    const download=downloader({fromPartition:()=>s})
    const result=download(release,file,new AbortController().signal,()=>{})
    if(change==='correct')await result
    else await assert.rejects(result,/network|integrity/)
  }
})
