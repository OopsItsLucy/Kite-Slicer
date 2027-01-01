import {S, $, h, ic, opt, field, toggle, toast, err} from './base.mjs'
import {grouped} from './document.mjs'
import {working, task, progress} from './tasks.mjs'
import {limits, tags} from '../core/library-model.mjs'
import {request, titleFor, iconFor, count, formDialog, notice} from './library-common.mjs'

const eligible=models=>models.some(m=>m.role==='part')
export const canCapture=()=>S.plates.some(p=>eligible(p.models))
function choices(){
 const chosen=new Set(S.chosen)
 const expanded=new Set(grouped(S.models).filter(group=>group.some(m=>chosen.has(m))).flat())
 const models=S.models.filter(m=>expanded.has(m))
 const all=[]
 if (eligible(models)) {
  const name=S.picked?.name||models[0].name
  all.push({kind:'selection',name,plates:[{name,models,events:[],tower:null,processProfile:S.plate.processProfile,...(models.length===S.plate.models.length&&S.plate.braces?{braces:S.plate.braces}:{})}],current:0})
 }
 if (eligible(S.models)) all.push({kind:'plate',name:S.plate.name,plates:[S.plate],current:0})
 if (canCapture()) all.push({kind:'project',name:S.name,plates:S.plates,current:S.current})
 return all
}
function editFields(item={}){
 return field('Name','<input name="title" maxlength="'+limits.title+'" required autocomplete="off" value="'+h(item.title)+'" placeholder="z. B. Halter für die Werkbank">')+
  field('Schlagwörter','<input name="tags" maxlength="560" autocomplete="off" value="'+h(item.tags?.join(', '))+'" placeholder="Werkstatt, M4, Ersatzteil">','Mit Kommas trennen. So findest du zusammengehörige Teile wieder.')+
  field('Notizen','<textarea name="notes" rows="3" maxlength="'+limits.notes+'" placeholder="Passungen, benötigte Schrauben oder Erfahrungen beim Druck">'+h(item.notes)+'</textarea>')+
  toggle('star',!!item.star,'Als Favorit markieren')
}
function values(data){
 const title=String(data.get('title')||'').trim()
 if(!title)throw Error('Bitte einen Namen eingeben.')
 return {title,notes:String(data.get('notes')||''),tags:tags(data.get('tags')),star:data.has('star')}
}
export function editEntry(item){
 return formDialog({title:'Eintrag bearbeiten',subtitle:item.title,icon:'pencil',body:'<div class="lib-stack">'+editFields(item)+'</div>',
  submit:data=>request('edit',{id:item.id,expected:item.serial,changes:values(data)})})
}

function technicalSetup(s){
 return {
  id:s.id,process:s.process,bed:s.bed,settings:s.settings,intent:s.intent,matrix:s.matrix,
  tools:s.tools.map(({color,material,overrides})=>({color,material,overrides})),machine:{},
 }
}
export async function captureDialog(items,scope='auto',target=null){
 if(S.working)throw Error('Eine andere Berechnung läuft.')
 const list=choices()
 if(!list.length)throw Error('Öffne zuerst ein Projekt oder lege ein Bauteil auf die Platte.')
 const wanted=target?.kind || scope
 const initial=list.find(row=>row.kind===wanted)||list[0]
 if(target&&initial.kind!==wanted)throw Error(wanted==='selection'?'Wähle die zu aktualisierenden Bauteile im Arbeitsbereich aus.':'Für diesen Stand fehlt eine passende Druckplatte.')
 const serial=S.serial
 const candidates=items.filter(item=>!item.trashed)
 const selected=target||{title:initial.name}
 const body='<div class="lib-stack">'+
  '<div class="lib-scope">'+list.map(row=>'<label class="lib-scope-option"><input type="radio" name="kind" value="'+row.kind+'"'+(row===initial?' checked':'')+'>'+ic(iconFor[row.kind],19)+'<b>'+h(row.kind==='selection'?'Auswahl':titleFor[row.kind])+'</b></label>').join('')+'</div>'+
  '<div class="lib-capture-info"></div>'+
  '<div class="lib-capture-target">'+field('Speichern als','<select name="existing"></select>')+'</div>'+
  '<div class="lib-entry-values">'+editFields(selected)+'</div>'+
  field('Versionshinweis','<input type="text" name="label" maxlength="'+limits.label+'" placeholder="z. B. Bohrung auf 4,2 mm erweitert">')+
  notice('Gespeichert werden nur die gewählten Modelle, Farben und Einstellungen. Lokale Geräteverbindungen und Spulen bleiben außen vor.','shield-check')+
  '</div>'
 let current=initial
 const out=await formDialog({title:target?'Neue Version aufnehmen':'In Bibliothek aufnehmen',icon:'library-big',subtitle:S.name,width:598,
  label:'Aufnehmen',action:'archive',body,
  init:d=>{
   const fieldset=$('.lib-entry-values',d),existing=$('select[name=existing]',d),info=$('.lib-capture-info',d)
   const drafts=new Map()
   let draftKey=null
   function populate(id){
    const same=candidates.filter(item=>item.kind===current.kind).sort((a,b)=>b.updated-a.updated)
    existing.innerHTML=opt('','Neuer Eintrag','')+same.map(item=>opt(item.id,item.title+' · Version '+item.latest.number,id)).join('')
    existing.value=id||''
    $('.lib-capture-target',d).hidden=!same.length
    const parts=current.plates.reduce((n,p)=>n+p.models.filter(m=>m.role==='part').length,0)
    const detail=current.kind==='selection'?'Zugehörige Teile und Modifikatoren bleiben zusammen.':current.kind==='plate'?'Mit Plattenprofil und Schichtaktionen.':'Enthält auch leere Platten und ausgeblendete Teile.'
    info.innerHTML='<b>'+count(parts,'Bauteil','Bauteile')+' · '+count(current.plates.length,'Platte','Platten')+'</b><small>'+detail+'</small>'
    update()
   }
   function update(){
    const row=candidates.find(item=>item.id===existing.value)
    if(draftKey){
     const fields=$('form',d).elements
     drafts.set(draftKey,{title:fields.title.value,tags:fields.tags.value,notes:fields.notes.value,star:fields.star.checked,label:fields.label.value})
    }
    draftKey=row?.id||current.kind
    fieldset.innerHTML=editFields(row||{title:current.name})
    const restored=drafts.get(draftKey),fields=$('form',d).elements
    fields.label.value=restored?.label||''
    if(restored){
     for(const name of ['title','tags','notes'])fields[name].value=restored[name]
     fields.star.checked=restored.star
    }
    $('button[type=submit]',d).innerHTML=ic('archive',16)+(row?'Version '+(row.latest.number+1)+' aufnehmen':'Aufnehmen')
   }
   d.querySelectorAll('input[name=kind]').forEach(node=>node.onchange=()=>{
    current=list.find(row=>row.kind===node.value)
    populate('')
   })
   existing.onchange=update
   populate(target?.id)
   if(!target){const title=$('input[name=title]',d);title.focus();title.select()}
  },
  submit:async(data,d)=>{
   if(S.serial!==serial)throw Error('Das Projekt hat sich geändert. Bitte den Dialog erneut öffnen.')
   const selected=list.find(row=>row.kind===data.get('kind'))
   const previous=candidates.find(item=>item.id===data.get('existing'))
   const meta=values(data)
   if(!selected||previous&&previous.kind!==selected.kind)throw Error('Bitte den Inhalt und den Zielstand überprüfen.')
   const project=selected.kind==='project'
   // A part or single plate becomes its own document with the active materials.
   // Whole projects retain both the shared defaults and per-plate overrides.
   const setup=technicalSetup(project?S.setup:{...S.setup,tools:S.tools,matrix:S.supply.matrix})
   const plates=project?selected.plates:selected.plates.map(p=>({...p,materialProfile:null}))
   const doc={name:project?S.name:selected.name,setup,plates,current:selected.current}
   const types=tools=>tools.map(t=>S.meta.materials.find(m=>m.name===t.material)?.type||'')
   const source={personal:!!S.meta.personal,nozzle:S.meta.nozzle,materials:types(setup.tools)}
   if(project&&plates.some(p=>p.materialProfile))source.plateMaterials=plates.map(p=>p.materialProfile?types(p.materialProfile.tools):[])
   const submit=$('button[type=submit]',d),prior=submit.innerHTML
   submit.textContent='Wird gespeichert …'
   try {
    return await working('Bibliotheksstand vorbereiten',async check=>{
     const bytes=await task('pack',{doc,level:1})
     check()
     if(S.serial!==serial)throw Error('Das Projekt wurde während der Aufnahme geändert.')
     progress('Modell und Vorschaubild speichern')
     return request('capture',{...meta,kind:selected.kind,id:previous?.id,expected:previous?.serial,source,data:bytes,label:data.get('label')})
    })
   }catch(error){throw Error(err(error))}
   finally{submit.innerHTML=prior}
  }})
 if(out)toast(out.unchanged?'Inhalt bereits vorhanden · Eintrag aktualisiert':out.item.title+' · Version '+out.item.latest.number+' gespeichert')
 return out?.item||null
}
