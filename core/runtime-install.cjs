'use strict'
// A renderer can choose online/offline and cancel. It cannot provide URLs,
// paths, expected hashes or executables. Only the shipped manifest is used.
const fs = require('node:fs')
const f = fs.promises
const path = require('node:path')
const { createHash, randomUUID } = require('node:crypto')
const { Worker } = require('node:worker_threads')
const { pipeline } = require('node:stream/promises')
const { child } = require('./runtime-files.cjs')
const hosts = new Set(['github.com','release-assets.githubusercontent.com','objects.githubusercontent.com',
  'github-releases.githubusercontent.com','objects-origin.githubusercontent.com'])
const files = {
  win32: { cp:['CrealityPrint.exe','CrealityPrint_Slicer.dll','LICENSE.txt'],
    orca:['orca-slicer.exe','OrcaSlicer.dll','LICENSE.txt','python/LICENSE.txt'] },
  darwin: { cp:['CrealityPrint.app/Contents/MacOS/CrealityPrint','CrealityPrint.app/Contents/Info.plist'],
    orca:['OrcaSlicer.app/Contents/MacOS/OrcaSlicer','OrcaSlicer.app/Contents/Info.plist'] }
}
function plan(manifest, base, platform=process.platform, arch=process.arch) {
  if(!(platform==='win32'&&arch==='x64'||platform==='darwin'&&['x64','arm64'].includes(arch)))throw Error('PLATFORM')
  const ids = platform==='win32'?['cp-win','orca-win']:['cp-mac-'+arch,'orca-mac']
  const parts=ids.map(id=>{
    const key=id.split('-')[0], a=manifest?.[id]
    const repo=key==='cp'?'CrealityOfficial/CrealityPrint':'OrcaSlicer/OrcaSlicer'
    const prefix='https://github.com/'+repo+'/releases/download/'
    if(!a||!Number.isSafeInteger(a.size)||a.size<1||a.size>1024**3||
       !/^[0-9a-f]{64}$/.test(a.sha256)||!/^[a-zA-Z0-9_-][a-zA-Z0-9._-]{1,149}$/.test(a.file)||
       !a.url?.startsWith(prefix)||!/^v[\d.]+\/[\w.-]+$/.test(a.url.slice(prefix.length))||
       !a.url.endsWith('/'+a.file))throw Error('CONFIG')
    return {key,platform,file:a.file,size:a.size,sha256:a.sha256,url:a.url}
  })
  const stamp=parts.map(p=>p.sha256.slice(0,16)).join('-')
  const root=path.join(base,'v1-'+platform+'-'+arch+'-'+stamp)
  return {root,parts,platform,arch}
}
async function hashFile(file) {
  const h=createHash('sha256')
  for await (const chunk of fs.createReadStream(file))h.update(chunk)
  return h.digest('hex')
}
async function fingerprint(dir,part) {
  const names=[...files[part.platform][part.key],'covers/index.json']
  const digest={}
  for(const name of names){
    const target=child(dir,name)
    const stat=await f.lstat(target)
    if(!stat.isFile()||!stat.size)throw Error('INCOMPLETE')
    if(part.platform==='darwin'&&name.includes('/MacOS/'))await f.access(target,fs.constants.X_OK)
    digest[name]=await hashFile(target)
  }
  return JSON.stringify({source:part.sha256,digest})
}
async function complete(root,part) {
  const dir=child(root,part.key)
  try {
    if(!(await f.lstat(dir)).isDirectory())return false
    const receipt=await f.readFile(path.join(dir,'.kite-receipt.json'),'utf8')
    return receipt===await fingerprint(dir,part)
  } catch {return false}
}
async function missing(layout) {
  const verified=await Promise.all(layout.parts.map(p=>complete(layout.root,p)))
  return layout.parts.filter((_,i)=>!verified[i])
}
async function source(url,signal,request=fetch) {
  for(let i=0;i<6;i++) {
    const u=new URL(url)
    if(u.protocol!=='https:'||u.port||u.username||u.password||!hosts.has(u.hostname))throw Error('SOURCE')
    const r=await request(u.href,{redirect:'manual',signal,credentials:'omit',headers:{
      'User-Agent':'KiteSlicer-Setup','Accept-Encoding':'identity'}})
    if(r.status===200&&r.body)return r.body
    await r.body?.cancel()
    if(![301,302,303,307,308].includes(r.status)||!r.headers.get('location'))throw Error('NETWORK')
    url=new URL(r.headers.get('location'),u).href
  }
  throw Error('SOURCE')
}
async function receive(part,target,{offline,signal,progress=()=>{},request}={}){
  const hash=createHash('sha256')
  let read=0,last=0,stream,timer
  const idle=new AbortController()
  const abort=signal?AbortSignal.any([signal,idle.signal]):idle.signal
  const reset=()=>{clearTimeout(timer);timer=setTimeout(()=>idle.abort(),120000);timer.unref?.()}
  try {
    abort.throwIfAborted()
    reset()
    if(offline){
      const original=child(offline,part.file)
      const st=await f.lstat(original)
      if(!st.isFile()||st.size!==part.size)throw Error('HASH')
      stream=fs.createReadStream(original)
    }else stream=await source(part.url,abort,request)
    await pipeline(stream,async function*(chunks) {
      for await (const data of chunks) {
        reset()
        read+=data.length
        if(read>part.size)throw Error('HASH')
        hash.update(data)
        if(Date.now()-last>=120||read===part.size){progress(read);last=Date.now()}
        yield data
      }
    },fs.createWriteStream(target,{flags:'wx',mode:0o600}),{signal:abort})
    if(read!==part.size||hash.digest('hex')!==part.sha256)throw Error('HASH')
  }catch(e){
    if(signal?.aborted)throw Error('CANCEL')
    if(e.code==='ENOSPC')throw Error('SPACE')
    if(['HASH','SOURCE'].includes(e.message))throw e
    if(['EACCES','EPERM','EROFS'].includes(e.code))throw Error('ACCESS')
    throw Error(offline?'OFFLINE':'NETWORK')
  }finally{clearTimeout(timer)}
}
function unpackWorker(data){
  return new Promise((resolve,reject)=>{
    const task=new Worker(path.join(__dirname,'runtime-files.cjs'),{workerData:{type:'unpack-runtime',...data}})
    let status
    task.once('error',()=>reject(Error('UNPACK')))
    task.once('message',result=>{status=result})
    task.once('exit',code=>code===0&&status?.ok?resolve():reject(Error(status?.error||'UNPACK')))
  })
}
async function exchange(staged,target) {
  const backup=target+'.old-'+randomUUID()
  let moved=false
  try {await f.rename(target,backup);moved=true}
  catch(e){if(e.code!=='ENOENT')throw e}
  try {await f.rename(staged,target)}
  catch(e){if(moved)await f.rename(backup,target);throw e}
  if(moved)await f.rm(backup,{recursive:true,force:true,maxRetries:3})
}
async function mergeCovers({root,parts},refresh=false){
  const target=path.join(root,'covers'),index=Object.create(null)
  if(!refresh&&fs.existsSync(path.join(target,'index.json')))return target
  const stage=await f.mkdtemp(path.join(root,'.covers-'))
  try {
    let n=0
    for(const {key} of parts){
      const dir=path.join(root,key,'covers')
      const data=JSON.parse(await f.readFile(path.join(dir,'index.json'),'utf8'))
      for(const [name,id] of Object.entries(data)){
        if(index[name]||!Number.isSafeInteger(id)||id<1||id>5000)continue
        await f.copyFile(path.join(dir,id+'.png'),path.join(stage,(++n)+'.png'))
        index[name]=n
      }
    }
    await f.writeFile(path.join(stage,'index.json'),JSON.stringify(index))
    await exchange(stage,target)
    return target
  }finally{await f.rm(stage,{recursive:true,force:true,maxRetries:3})}
}
async function install(layout,{offline,signal,notify=()=>{},request}={}) {
  const {root}=layout
  await f.mkdir(root,{recursive:true,mode:0o700})
  const todo=await missing(layout)
  const total=todo.reduce((n,a)=>n+a.size,0)
  const disk=await f.statfs(root)
  if(todo.length&&disk.bavail*disk.bsize<Math.max(...todo.map(p=>p.size))+total*(layout.platform==='darwin'?4:2))throw Error('SPACE')
  let completed=0
  for(const part of todo){
    const {key,file,platform}=part
    const temp=await f.mkdtemp(path.join(root,'.download-'))
    const archive=child(temp,file),dest=path.join(temp,'next')
    const send=(phase,n=0)=>notify({key,phase,total,completed:completed+n})
    try {
      send('download')
      await receive(part,archive,{offline,signal,request,progress:n=>send('download',n)})
      if(signal?.aborted)throw Error('CANCEL')
      send('unpack',part.size)
      await unpackWorker({platform,key,archive,dest})
      const receipt=await fingerprint(dest,part)
      await f.writeFile(path.join(dest,'.kite-receipt.json'),receipt,{flag:'wx'})
      if(signal?.aborted)throw Error('CANCEL')
      await exchange(dest,path.join(root,key))
      completed+=part.size
    }finally{
      // Never traverse or delete a mountpoint. An interrupted detach can
      // leave it in place. Only remove the known private staging entries.
      await f.unlink(archive).catch(()=>{})
      await f.rm(dest,{recursive:true,force:true,maxRetries:3})
      await f.rmdir(path.join(temp,'volume')).catch(()=>{})
      await f.rmdir(temp).catch(()=>{})
    }
  }
  notify({phase:'prepare',total,completed})
  return {runtime:root,covers:await mergeCovers(layout,todo.length>0)}
}
module.exports={plan,missing,install,complete,receive,mergeCovers,source}
