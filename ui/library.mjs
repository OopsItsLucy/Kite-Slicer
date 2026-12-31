import {use} from './base.mjs'

const launch=async scope=>{
 const {openLibrary}=await import('./library-dialog.mjs')
 return openLibrary(scope)
}
export function registerLibrary(){
 use({
  library:()=>launch(),
  librarySave:scope=>launch(['selection','plate','project'].includes(scope)?scope:'auto')
 })
}
