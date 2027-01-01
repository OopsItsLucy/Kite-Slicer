'use strict'
// Only the main process can choose the repository, version, destination and
// expected checksum. A renderer may ask for the next stable release, never
// supply a URL or run a local path.
const fs=require('node:fs')
const f=fs.promises
const path=require('node:path')
const {createHash}=require('node:crypto')
const {readJSON,writeJSON}=require('./storage.cjs')
const project='OopsItsLucy/Kite-Slicer'
const endpoint='https://api.github.com/repos/'+project+'/releases/latest'
const prefix='https://github.com/'+project+'/releases/'
const day=86400000
const maxMetadata=512*1024
const packages={win32:'Kite-Slicer-Windows.exe',darwin:'Kite-Slicer-macOS.dmg'}
const stable=/^(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,4})$/
function valid(v){return typeof v==='string'&&stable.test(v)&&!/\s/.test(v)}
function newer(version,current){
  if(typeof current!=='string')return false
  const local=current.split('-')[0]
  if(!valid(version)||!valid(local))return false
  const a=version.split('.').map(Number),b=local.split('.').map(Number)
  for(let i=0;i<3;i++)if(a[i]!==b[i])return a[i]>b[i]
  return current.startsWith(local+'-')
}
function releaseNotes(body){
  const notes={de:[],en:[]}
  if(typeof body!=='string')return notes
  // Only short plain-text lists, never remote HTML, styles, or clickable links.
  for(const lang of ['de','en']){
    const value=body.split('<!-- kite-'+lang+' -->')[1]?.split('<!-- /kite-'+lang+' -->')[0]
    if(!value)continue
    notes[lang]=value.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').split('\n')
      .filter(x=>/^[-*] .{1,185}$/.test(x)).slice(0,4).map(x=>x.slice(2).trim()).filter(Boolean)
  }
  return notes
}
function parseRelease(data,current,platform,arch){
  if(!(['win32','darwin'].includes(platform)&&(arch==='x64'||platform==='darwin'&&arch==='arm64')))throw Error('platform')
  const tag=data?.tag_name
  if(typeof tag!=='string'||tag[0]!=='v'||!valid(tag.slice(1))||data.html_url!==prefix+'tag/'+tag||
     data.draft!==false||data.prerelease!==false||!Array.isArray(data.assets))throw Error('metadata')
  const version=tag.slice(1)
  if(!newer(version,current))return null
  const name=packages[platform],list=data.assets.filter(x=>x?.name===name)
  if(list.length!==1)throw Error('incomplete')
  const [a]=list
  const url=prefix+'download/'+tag+'/'+name
  if(a.state!=='uploaded'||a.browser_download_url!==url||!Number.isSafeInteger(a.size)||
    a.size<1||a.size>1024**3||typeof a.digest!=='string'||!/^sha256:[a-f0-9]{64}$/.test(a.digest)||a.digest.length!==71)throw Error('metadata')
  return {version,name,url,size:a.size,hash:a.digest.slice(7),notes:releaseNotes(data.body)}
}
async function latest({request=fetch,current,platform=process.platform,arch=process.arch}){
  const response=await request(endpoint,{credentials:'omit',redirect:'error',cache:'no-store',
    signal:AbortSignal.timeout(14000),headers:{Accept:'application/vnd.github+json','User-Agent':'Kite-Slicer-Updates'}})
  if(response.status!==200||!response.body||Number(response.headers.get('content-length'))>maxMetadata){
    await response.body?.cancel()
    if(response.status===404)throw Error('unpublished')
    if([429,403].includes(response.status))throw Error('limit')
    throw Error(response.status===200?'metadata':'network')
  }
  let size=0
  const chunks=[]
  for await (const chunk of response.body){
    size+=chunk.byteLength
    if(size>maxMetadata)throw Error('metadata')
    chunks.push(chunk)
  }
  let data
  try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw Error('metadata')}
  return parseRelease(data,current,platform,arch)
}
async function verify(file,release){
  const st=await f.lstat(file)
  if(!st.isFile()||st.size!==release.size||st.nlink!==1)throw Error('integrity')
  const hash=createHash('sha256')
  for await(const part of fs.createReadStream(file))hash.update(part)
  if(hash.digest('hex')!==release.hash)throw Error('integrity')
}
function errorCode(e){
  if(e?.code==='ENOSPC')return 'space'
  if(['EPERM','EACCES','EROFS'].includes(e?.code))return 'access'
  return ['platform','metadata','incomplete','unpublished','limit','cancelled','integrity','open','access'].includes(e?.message)?e.message:'network'
}
function createUpdates({home,current,platform=process.platform,arch=process.arch,request,download,open,reveal,
  progress=()=>{},now=Date.now}){
  const stamp=path.join(home,'updates.json'),dir=path.join(home,'Updates')
  let pending=null,prepared=null,checking=null,job=null,opening=false,checkedThisRun=false
  const describe=(release,state)=>({state,version:release.version,size:release.size,hash:release.hash,notes:release.notes})
  const report=()=>pending?describe(pending,prepared?'ready':'available'):{state:'current'}
  // Remember only the randomly named local subdirectory. A restart
  // requires fresh release metadata and a new verification before use.
  const remember=value=>{
    const folder=prepared?path.basename(path.dirname(prepared)):undefined
    try{writeJSON(stamp,{...value,folder},1024,false)}catch{}
  }
  async function cached(release){
    const folder=readJSON(stamp,{})?.folder
    if(typeof folder!=='string'||!folder.startsWith(release.version+'-')||
        !/^[a-zA-Z0-9]{6}$/.test(folder.slice(release.version.length+1)))return null
    const location=path.join(dir,folder),file=path.join(location,release.name)
    try{
      if(!(await f.lstat(dir)).isDirectory()||!(await f.lstat(location)).isDirectory())return null
      await verify(file,release)
      return file
    }catch{return null}
  }
  function check(automatic=false){
    if(opening||job)return Promise.resolve({state:'busy'})
    if(checking)return checking
    // A previous process may have checked minutes before a release. One
    // startup request spans component setup, the wizard and the main window.
    const last=automatic?readJSON(stamp,{}):null
    const age=now()-last?.time
    const today=last?.current===current&&age>=0&&age<day
    if(automatic&&today&&(automatic!=='startup'||checkedThisRun)){
      const version=last.version
      if(!newer(version,current)||last.skipped===version)return Promise.resolve({state:'skip'})
      return Promise.resolve(pending?.version===version?report():{state:'remind',version})
    }
    checking=(async()=>{
      try{
        const release=await latest({current,platform,arch,request})
        prepared=release?await cached(release):null
        pending=release
        checkedThisRun=true
        // Do not extend an existing “Later” choice on every relaunch.
        if(automatic&&today&&release&&last.skipped===release.version)return {state:'skip'}
        remember({time:now(),current,version:release?.version||null})
        return report()
      }catch(e){return {state:'error',code:errorCode(e)}}
      finally{checking=null}
    })()
    return checking
  }
  function later(){
    if(!pending)return
    remember({time:now(),current,version:pending.version,skipped:pending.version})
  }
  async function fetchPackage(){
    if(!pending||job||opening||checking)return {state:'busy'}
    const release=pending
    const controller=new AbortController()
    job=controller
    let file,folder,keep=false
    try{
      if(prepared){
        try{await verify(prepared,release);return report()}catch{prepared=null}
      }
      await f.mkdir(dir,{recursive:true,mode:0o700})
      if(!(await f.lstat(dir)).isDirectory())throw Error('access')
      folder=await f.mkdtemp(path.join(dir,release.version+'-'))
      file=path.join(folder,release.name)
      controller.signal.throwIfAborted()
      await download(release,file,controller.signal,n=>progress({bytes:Math.min(release.size,Math.max(0,n)),size:release.size}))
      progress({bytes:release.size,size:release.size,verifying:true})
      await verify(file,release)
      controller.signal.throwIfAborted()
      prepared=file
      remember({time:now(),current,version:release.version})
      keep=true
      return report()
    }catch(e){
      return {state:'error',code:controller.signal.aborted?'cancelled':errorCode(e)}
    }finally{
      if(!keep&&file)await f.unlink(file).catch(()=>{})
      if(!keep&&folder)await f.rmdir(folder).catch(()=>{})
      job=null
    }
  }
  // An ordinary update is opened by the OS, with its normal security checks.
  // Never invoke a shell command, install silently or bypass a blocked package.
  async function handoff(showOnly=false){
    if(job||checking||opening||!prepared||!pending)throw Error('integrity')
    opening=true
    try{
      try{
        if(!(await f.lstat(dir)).isDirectory()||!(await f.lstat(path.dirname(prepared))).isDirectory())throw Error()
        await verify(prepared,pending)
      }catch{prepared=null;throw Error('integrity')}
      if(showOnly)await reveal(prepared)
      else if(await open(prepared))throw Error('open')
      return true
    }finally{opening=false}
  }
  return {check,later,fetchPackage,handoff,cancel:()=>job?.abort(),get busy(){return !!job||opening}}
}
module.exports={newer,parseRelease,latest,createUpdates,verify,errorCode}
