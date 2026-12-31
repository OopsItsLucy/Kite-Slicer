import {$, $$, h, ic, opt, field, toggle, ask, toast} from './base.mjs'
import {button, titleFor, iconFor, count, size, request, formDialog, notice} from './library-common.mjs'

const plural=n=>count(n,'Eintrag','Einträge')
const marked=d=>$$('input[name=pick]:checked',d)
export async function exportCollection(items,visible,current){
 const active=items.filter(i=>!i.trashed)
 if(!active.length)throw Error('Die Bibliothek hat noch keine aktiven Einträge.')
 const choices=[['all','Alle aktiven Einträge',active]]
 const subset=visible.filter(i=>!i.trashed)
 if(subset.length&&subset.length!==active.length)choices.push(['visible','Gefilterte Einträge',subset])
 if(current&&!current.trashed&&active.length>1)choices.push(['one',current.title,[current]])
 const body='<div class="lib-stack">'+field('Umfang','<select name="scope">'+choices.map(([id,label,rows])=>opt(id,label+' · '+plural(rows.length),'all')).join('')+'</select>')+
  '<div class="lib-option">'+toggle('history',true,'Alle Versionen sichern')+'<small>Ausgeschaltet wird nur der neueste Stand jedes Eintrags gespeichert.</small></div>'+
  '<div class="lib-option">'+toggle('notes',false,'Notizen und Versionshinweise mitnehmen')+'<small>Diese Option schließt auch Notizen auf Druckplatten ein.</small></div>'+
  notice('Die Datei enthält Geometrie, Namen, Schlagwörter und technische Profilbezüge. Beschriftungen und QR-Inhalte im Modell bleiben sichtbar. Die Vorschaubilder entstehen beim Laden neu.','shield-check')+'</div>'
 const result=await formDialog({title:'Sammlung sichern',subtitle:'Portable Datei · .slicerlib',icon:'archive',body,label:'Speicherort wählen',action:'download',
  submit:async data=>{
   const rows=choices.find(([id])=>id===data.get('scope'))?.[2]
   const saved=await request('export',{ids:rows.map(i=>i.id),history:data.has('history'),includeNotes:data.has('notes')})
   return saved||false
  }})
 if(result)toast('Sammlung gesichert · '+plural(result.count)+' · '+size(result.bytes))
}
export async function importCollection(){
 const file=await request('inspect')
 if(!file)return null
 const duplicate=file.items.filter(item=>item.duplicate).length
 const entries=file.items.map(item=>'<label class="lib-import-row"><input type="checkbox" name="pick" value="'+item.index+'"'+(item.duplicate?'':' checked')+'>'+ic(iconFor[item.kind],18)+
  '<div><b>'+h(item.title)+'</b><small>'+h(titleFor[item.kind])+' · '+count(item.count,'Version','Versionen')+' · '+h(item.printer)+'</small></div>'+
  (item.duplicate?'<small class="warn">Schon vorhanden</small>':'')+'</label>').join('')
 const body='<div class="lib-stack">'+notice('Jeder ausgewählte Eintrag wird als eigene Kopie hinzugefügt. Die bisherige Bibliothek und das offene Projekt bleiben erhalten.','copy')+
  '<div class="lib-picks">'+button('pick-new','Neue auswählen','list-checks','ghost')+button('pick-all','Alle','check-check','ghost')+button('pick-none','Keine','x','ghost')+
  '<span class="grow"></span><small id="lib-pick-count"></small></div><div class="lib-import-list">'+entries+'</div></div>'
 let saved=false
 try{
  const result=await formDialog({title:'Sammlung hinzufügen',subtitle:plural(file.items.length)+' · '+duplicate+' bereits vorhanden · '+size(file.bytes),icon:'folder-open',body,width:670,label:'Als Kopien hinzufügen',action:'import',
   init:d=>{
    const sync=()=>{
     const n=marked(d).length
     $('#lib-pick-count',d).textContent=n+' ausgewählt'
     $('button[type=submit]',d).disabled=!n
    }
    for(const mode of ['new','all','none'])$('[data-lib=pick-'+mode+']',d).onclick=()=>{
     for(const node of $$('input[name=pick]',d))node.checked=mode==='all'||mode==='new'&&!file.items[+node.value].duplicate
     sync()
    }
    $('.lib-import-list',d).onchange=sync
    sync()
   },
   submit:async(data,d)=>{
    const indices=data.getAll('pick').map(Number)
    if(!indices.length)return false
    const button=$('button[type=submit]',d)
    const previous=button.innerHTML;button.textContent='Wird geladen …'
    try {
     const out=await request('import',{ticket:file.ticket,indices})
     saved=true
     return out
    }finally{button.innerHTML=previous}
   }})
  if(result)toast(plural(result.count)+' hinzugefügt')
  return result
 }finally{if(!saved)await request('cancelImport',{ticket:file.ticket}).catch(()=>{})}
}
export async function purge(data,rows){
 if(!rows.length)return false
 const title=rows.length===1?'„'+rows[0].title+'“ endgültig löschen?':'Papierkorb leeren?'
 if(!await ask(title,plural(rows.length)+' und alle zugehörigen Versionen werden endgültig entfernt. Andere Einträge bleiben erhalten.','Endgültig löschen',true))return false
 const out=await request('purge',{ids:rows.map(item=>item.id),generation:data.generation})
 toast(out.pending?'Einzelne Dateien konnten noch nicht freigegeben werden.':plural(out.removed)+' entfernt',out.pending?'warn':'done')
 return true
}
export async function pruneVersions(item,chosen){
 const old=item.versions.slice(1)
 if(!old.length)return false
 const body='<div class="lib-stack">'+notice('Die aktuelle Version bleibt erhalten. Gemeinsam verwendete Geometrie wird erst freigegeben, wenn kein anderer Stand sie mehr nutzt.','hard-drive')+
  '<div class="lib-import-list">'+old.map(v=>'<label class="lib-import-row"><input name="pick" type="checkbox" value="'+v.id+'"'+(chosen===v.id?' checked':'')+'>'+ic('history',17)+
  '<div><b>Version '+v.number+'</b><small>'+h(v.label||v.summary.name)+'</small></div><small>'+size(v.bytes)+'</small></label>').join('')+'</div></div>'
 return formDialog({title:'Alte Versionen entfernen',subtitle:item.title,icon:'history',body,label:'Versionen löschen',action:'trash-2',danger:true,
  init:d=>{
   const sync=()=>{$('button[type=submit]',d).disabled=!marked(d).length}
   $('.lib-import-list',d).onchange=sync;sync()
  },
  submit:async data=>{
   const versions=data.getAll('pick')
   if(!versions.length)return false
   if(!await ask('Ausgewählte Versionen endgültig löschen?',count(versions.length,'Stand wird','Stände werden')+' aus „'+item.title+'“ entfernt. Dies lässt sich nur aus einer Sicherung wiederherstellen.','Endgültig löschen',true))return false
   return request('prune',{id:item.id,expected:item.serial,versions})
  }})
}
export async function storageDialog(data){
 const usage=data.usage,b=usage.bytes,trash=data.items.filter(i=>i.trashed)
 const metric=(label,value)=>'<div><span>'+h(label)+'</span><b>'+h(value)+'</b></div>'
 const percent=n=>Math.max(0,Math.min(100,100*n/Math.max(1,b.total)))
 const body='<div class="lib-stack"><div class="lib-use"><b>'+size(b.total)+'</b><span>'+plural(usage.items)+' · '+count(usage.versions,'Version','Versionen')+'</span></div>'+
  '<div class="lib-use-bars"><i style="width:'+percent(b.snapshots)+'%"></i><i style="width:'+percent(b.images)+'%"></i></div>'+
  '<div class="lib-use-values">'+metric('Projektdateien',size(b.snapshots))+metric('Vorschaubilder',size(b.images))+metric('Katalog',size(b.index))+
  metric('Durch gemeinsame Dateien eingespart',size(b.shared))+metric('Nur durch ältere Versionen belegt',size(b.older))+
  metric('Durch Leeren des Papierkorbs frei',size(b.trash))+'</div>'+
  notice('Wähle einen Eintrag und dann „Alte Versionen entfernen“, um einzelne Stände zu löschen. Mit „Sammlung sichern“ kannst du deine Modelle vorher in einer Datei speichern.','hard-drive')+
  '<div class="lib-storage-buttons">'+button('verify','Dateien prüfen','shield-check')+button('empty','Papierkorb leeren','trash-2','red ghost',trash.length?'':'disabled')+'</div>'+
  '<div class="lib-verify" role="status" hidden></div></div>'
 let modified=false
 await formDialog({title:'Lokaler Speicher',subtitle:'Nur ausdrücklich aufgenommene Inhalte',body,icon:'hard-drive',label:'Fertig',submit:()=>true,
  init:d=>{
   const verify=$('[data-lib=verify]',d),status=$('.lib-verify',d)
   verify.onclick=async()=>{
    verify.disabled=true;status.hidden=false;status.textContent='Dateien prüfen …'
    try {
     const result=await request('verify')
     status.innerHTML=result.issues.length?
      notice(result.issues.slice(0,24).map(i=>h(i.title)+' · Version '+i.number+' · '+(i.model?'Stand beschädigt':'Vorschau beschädigt')).join('<br>'),'triangle-alert','warn'):
      notice(count(result.checked,'Datei geprüft','Dateien geprüft')+' · Keine Schäden gefunden.','circle-check')
    }catch(e){status.textContent=e.message}
    finally{verify.disabled=false}
   }
   $('[data-lib=empty]',d).onclick=async()=>{
    try{if(await purge(data,trash)){modified=true;d.close()}}
    catch(e){toast(e.message,'error')}
   }
  }})
 return modified
}
