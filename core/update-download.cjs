'use strict'
// Use Chromium's platform download handling. Keep this session separate from
// all content, printer requests, credentials and the default session.
const {randomUUID}=require('node:crypto')
const assets=new Set(['release-assets.githubusercontent.com','objects.githubusercontent.com',
  'github-releases.githubusercontent.com','objects-origin.githubusercontent.com'])
function permitted(value,original){
  if(value===original)return true
  try{
    const url=new URL(value)
    return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&!url.hash&&assets.has(url.hostname)
  }catch{return false}
}
function downloader(session){
  const isolated=session.fromPartition('kite-updates-'+randomUUID(),{cache:false})
  let current=null
  isolated.setPermissionRequestHandler((wc,p,reply)=>reply(false))
  isolated.setPermissionCheckHandler(()=>false)
  isolated.webRequest.onBeforeRequest((details,reply)=>{
    reply({cancel:!current||details.method!=='GET'||!permitted(details.url,current.url)})
  })
  isolated.on('will-download',(event,item)=>{
    const task=current
    if(!task||task.item||task.abort.signal.aborted){event.preventDefault();return}
    const chain=item.getURLChain()
    if(!chain.length||chain.length>8||chain[0]!==task.url||!chain.every(value=>permitted(value,task.url))||
      (item.getTotalBytes()>0&&item.getTotalBytes()!==task.size)){
      event.preventDefault()
      task.finish(Error('integrity'))
      return
    }
    task.item=item
    try{item.setSavePath(task.file)}catch{
      event.preventDefault()
      task.finish(Error('access'))
      return
    }
    item.on('updated',(_ev,state)=>{
      if(current!==task)return
      const n=item.getReceivedBytes()
      if(n>task.size||state==='interrupted')return task.stop(n>task.size?'integrity':'network')
      if(n>task.bytes){
        task.bytes=n
        task.reset()
        if(Date.now()-task.last>120){task.last=Date.now();task.progress(n)}
      }
    })
    item.once('done',(_ev,state)=>{
      if(current!==task)return
      if(task.error||state!=='completed')task.finish(Error(task.error||'network'))
      else if(item.getSavePath()!==task.file||item.getReceivedBytes()!==task.size)task.finish(Error('integrity'))
      else task.finish()
    })
  })
  return (release,file,signal,progress)=>new Promise((resolve,reject)=>{
    if(signal.aborted||current)return reject(Error('cancelled'))
    let timer
    const abort=()=>task.stop('cancelled')
    const task={url:release.url,size:release.size,abort:{signal},file,progress,bytes:0,last:0,
      reset(){clearTimeout(timer);timer=setTimeout(()=>task.stop('network'),90000);timer.unref?.()},
      stop(reason){
        if(task.error||task!==current)return
        task.error=reason
        if(task.item){
          clearTimeout(timer)
          timer=setTimeout(()=>task.finish(Error(reason)),5000)
          try{task.item.cancel();return}catch{}
        }
        task.finish(Error(reason))
      },
      finish(err){
        if(task!==current)return
        clearTimeout(timer)
        signal.removeEventListener('abort',abort)
        current=null
        if(err)reject(err)
        else resolve()
      }}
    current=task
    signal.addEventListener('abort',abort,{once:true})
    task.reset()
    try{isolated.downloadURL(task.url,{headers:{'Accept-Encoding':'identity'}})}
    catch{task.finish(Error('network'))}
  })
}
module.exports={downloader,permitted}
