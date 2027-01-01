'use strict'
// A native full-screen camera session owns only the window transition it
// requested. If the app was already full screen, leave it that way on exit.
function attachCameraWindow(win,exit) {
  let owned=false,entering=false,wanted=false
  const stop=()=>{
    wanted=false
    if(owned && !entering && !win.isDestroyed()){
      owned=false
      if(win.isFullScreen())win.setFullScreen(false)
    }
  }
  win.on('enter-full-screen',()=>{
    entering=false
    if(!wanted&&owned)stop()
  })
  win.on('leave-full-screen',()=>{
    const active=wanted
    owned=entering=wanted=false
    if(active)exit()
  })
  win.webContents.on('render-process-gone',stop)
  win.webContents.on('did-start-loading',stop)
  return on=>{
    if(!on){stop();return true}
    wanted=true
    if(!win.isFullScreen()&&!entering){
      owned=true
      entering=process.platform==='darwin'
      try{win.setFullScreen(true)}catch(e){owned=entering=wanted=false;throw e}
    }
    return true
  }
}
module.exports={attachCameraWindow}
