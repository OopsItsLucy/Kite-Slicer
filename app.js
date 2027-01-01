import {api,$,$$,S,events,err,h,run,call,use,emit,on,ic,saveSoon,toast,loadIcons} from './ui/base.mjs'
import {setLanguage,isEnglish} from './ui/language.mjs'
import {Stage} from './ui/viewport.mjs'
import {registerSidebar} from './ui/sidebar.mjs'
import {registerProfiles} from './ui/profiles.mjs'
import {registerPalette} from './ui/palette.mjs'
import {registerTasks} from './ui/tasks.mjs'
import {registerIO} from './ui/io.mjs'
import {registerLibrary} from './ui/library.mjs'
import {registerStamps} from './ui/stamp.mjs'
import {registerCad} from './ui/cad.mjs'
import {registerShapes} from './ui/shapes.mjs'
import {registerEditor} from './ui/editor.mjs'
import {registerRelief} from './ui/relief.mjs'
import {registerNest} from './ui/nest.mjs'
import {registerHeights} from './ui/heights.mjs'
import {registerPaint} from './ui/paint.mjs'
import {registerBores} from './ui/bores.mjs'
import {registerBridges} from './ui/bridges.mjs'
import {registerLedges} from './ui/ledges.mjs'
import {registerBraces} from './ui/braces.mjs'
import {registerLattice} from './ui/lattice.mjs'
import {registerEars} from './ui/ears.mjs'
import {registerPrecision} from './ui/precision.mjs'
import {registerOffline} from './ui/offline.mjs'
import {registerMedia} from './ui/media.mjs'
import {registerPreview} from './ui/preview.mjs'
import {registerCalculator} from './ui/calculator.mjs'
import {registerDevices} from './ui/devices.mjs'
import {registerMaterialBook} from './ui/material-book.mjs'
import {registerSpools} from './ui/spools.mjs'
import {registerHistory} from './ui/history.mjs'
import {registerWorkshop} from './ui/workshop.mjs'
import {registerDiagnosis} from './ui/diagnosis.mjs'
import {registerWorkspaces} from './ui/workspaces.mjs'
import {registerToolbox} from './ui/toolbox.mjs'
import {registerCommands} from './ui/commands.mjs'
import {registerLearning} from './ui/learning.mjs'
import {registerGuide} from './ui/guide.mjs'
import {registerStudy} from './ui/study.mjs'
import {registerProduction} from './ui/production.mjs'
import {registerHome} from './ui/home.mjs'
import {registerUpdates} from './ui/updates.mjs'
import {registerShell,theme,showShell,repaint,footer,header} from './ui/shell.mjs'
import {putSetup,defaultSetup,startDoc} from './ui/document.mjs'
async function startup(){
 events();registerShell();registerHome();registerUpdates();registerSidebar();registerProfiles();registerTasks();registerIO();registerLibrary()
 registerCad();registerShapes();registerStamps();registerEditor();registerRelief();registerNest();registerHeights();registerPaint();registerBores();registerLedges();registerBridges();registerBraces();registerEars();registerLattice();registerPrecision();registerPreview();registerMedia();registerOffline();registerCalculator();registerDevices();registerSpools();registerMaterialBook();registerHistory();registerWorkshop();registerDiagnosis()
 registerCommands();registerToolbox();registerWorkspaces();registerLearning();registerGuide();registerStudy();registerPalette();registerProduction()
 const [data]=await Promise.all([api.boot(),loadIcons()])
 S.boot=data
 S.devices=data.devices
 S.workspace=data.workspace
 for(const k of ['config','profiles','inventory','queue'])S[k]=S.workspace[k]
 const c=S.config
 setLanguage(c.language)
 c.theme||='dark';c.mode||='easy';c.overhangAngle??=48;c.device||=S.devices[0]?.id
 S.mode=c.mode
 theme()
 const id=data.catalog.find(x=>x.id===c.profile&&!x.block)?.id||data.def
 const e=await api.meta(id)
 try{putSetup(e,c.lastSetup?.id===id?c.lastSetup:{})}
 catch{putSetup(e);toast('Gespeichertes Profil nicht vollständig kompatibel. Vorlage geladen.','warn',7200)}
 startDoc()
 use({refreshSettings:theme,prepare:()=>{repaint('all');S.renderer?.mode()}})
 $('#frame').hidden=false
 S.renderer=new Stage($('#canvas-host'))
 api.onPrinter(({id,status})=>{
  const d=S.devices.find(x=>x.id===id)
  if(!d)return
  const was=d.status
  d.status=status
  if(!!was?.online!==!!status.online){header();call('online')}
  else if(was?.slot!==status.slot||was?.cfs!==status.cfs||was?.canvas!==status.canvas||was?.slots?.length!==status.slots?.length)call('materialsSection')
  footer();emit('printer',{d,status,was})
 })
 api.onClosing(()=>call('closeApp')??api.close())
 call('startMonitor')
 api.onCommand(key=>run('nativeCommand',key))
 api.onOpening(result=>run('fromFiles',result))
 if(c.startHome!==false)S.view='home'
 showShell()
 call(S.view)
 $('#splash').hidden=true
 document.body.dataset.ready='true'
 if(S.renderer.gl.isCpuRenderer){
  document.body.dataset.graphics='cpu'
  toast(isEnglish()?'Using software rendering. Large previews may show fewer lines in earlier layers.':'Softwaregrafik aktiv. In großen Vorschauen können ältere Schichten weniger Linien zeigen.','info',12000)
 }
 if(!c.introduced)call('welcome')
 else {run('afterWelcome');call('startupUpdates')}
}
startup().catch(e=>{console.error(e);$('#splash').hidden=false;$('#splash').innerHTML='<img src="/assets/mark.svg" height="48" alt=""><h2>Kite Slicer konnte nicht starten</h2><p>'+h(err(e))+'</p>'})
