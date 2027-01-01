import {api,$,h,ic,field,opt,modal,hint,confirmFoot,toast,err} from './base.mjs'
import {isEnglish,lx} from './language.mjs'
const t=(de,en)=>isEnglish()?en:de

export function connectHome({parent,prior,done,onlyProfile}){
 let account=null,success=false,pending=false
 const auth=t('Bei Home Assistant anmelden','Sign in to Home Assistant')
 const label=t('Anycubic über Home Assistant','Anycubic via Home Assistant')
 const body='<div data-ha-first>'+hint(t('Du brauchst einen eigenen Home-Assistant-Server, auf dem die Integration „Anycubic Cloud“ bereits deinen Drucker anzeigt. Für die normale Cloud-Dateiablage wähle „Anycubic Cloud · WLAN“.','You need an existing Home Assistant server with the Anycubic Cloud integration showing your printer. For cloud file storage, choose Anycubic Cloud · Wi-Fi.'),'info')+
  '<div class="mt20">'+field(t('Adresse deines Home-Assistant-Servers','Your Home Assistant server address'),
   '<input type="url" required name="server" maxlength="270" autocomplete="off" placeholder="https://home.example.org" value="'+h(prior?.host||'')+'" '+(prior?'readonly':'autofocus')+'>',
   t('HTTPS oder eine private IPv4-Adresse mit Port, z. B. http://192.168.1.20:8123','HTTPS or a private IPv4 address with port, e.g. http://192.168.1.20:8123'))+'</div>'+
  '<label class="row mt20"><input type="checkbox" name="consent" required><span>'+t('Ich vertraue diesem Server. Kite darf die Geräteliste, Funktionen und Druckerwerte abrufen und die Anmeldung auf diesem Gerät speichern.','I trust this server. Kite may read device lists, available services and printer data and save the sign-in on this device.')+'</span></label>'+
  '<div class="mt" data-ha-insecure hidden>'+hint(t('HTTP ist unverschlüsselt. Anmeldedaten und Druckdaten können im Netzwerk mitgelesen werden. Verwende nach Möglichkeit HTTPS.','HTTP is unencrypted. Login and print data may be visible on the network. Use HTTPS whenever possible.'),'triangle-alert','warn')+
  '<label class="row mt"><input type="checkbox" name="local"><span>'+t('Ich verwende mein vertrauenswürdiges Heimnetz.','I am using my trusted home network.')+'</span></label></div>'+
  '<p class="copy mt20">'+t('Du meldest dich auf deiner Server-Seite an. Prüfe die Adresse in der Titelleiste. Die Freigabe kann die Rechte deines Home-Assistant-Kontos umfassen.','You sign in on your server page. Verify the address in the title bar. The authorisation may include all permissions of your Home Assistant account.')+'</p></div>'+
  '<div data-ha-list hidden></div><div class="mt small" data-ha-progress role="status"></div>'
 const d=modal({title:label,subtitle:t('Optional · Experimentell','Optional · Experimental'),body,icon:'cloud',width:605,foot:confirmFoot(auth,'arrow-right'),
  onClose:()=>{
   if(!success&&(account||pending))api.bridgeCancel(account?.ticket).catch(()=>{})
  },
  submit:async data=>{
   if(!account){
    pending=true;button.disabled=true
    status.textContent=t('Warte auf Anmeldung und Druckerliste …','Waiting for sign-in and printer list…')
    try{
     const options=await api.bridgeList({url:data.get('server'),consent:data.has('consent'),lanConfirmed:data.has('local'),replace:prior?.id})
     if(!d.open){await api.bridgeCancel(options.ticket);return false}
     if(onlyProfile){
      options.printers=options.printers.filter(x=>x.profiles.some(p=>p.id===onlyProfile))
      for(const row of options.printers)row.profiles=row.profiles.filter(p=>p.id===onlyProfile)
      if(!options.printers.length){
       await api.bridgeCancel(options.ticket)
       throw Error(t('Kein passender Drucker für das gewählte Profil.','No printer matches the selected profile.'))
      }
     }
     account=options
     first.hidden=true;progress('')
     showPrinters()
    }catch(error){progress(err(error))}
    finally{pending=false;button.disabled=false}
    return false
   }
   button.disabled=true
   try{
    const attached=await api.bridgeAttach({ticket:account.ticket,key:data.get('printer'),profile:data.get('profile'),
     camera:data.get('camera'),name:data.get('name')})
    success=true
    parent?.close('ok')
    await done(attached)
    toast(t('Drucker verknüpft. Status wird abgerufen.','Printer linked. Checking status.'))
    return true
   }catch(error){progress(err(error));return false}
   finally{button.disabled=false}
  }})
 function progress(value){status.textContent=value}
 const form=$('form',d).elements,button=$('[type=submit]',d)
 const first=$('[data-ha-first]',d),bank=$('[data-ha-list]',d),status=$('[data-ha-progress]',d)
 form.server.oninput=()=>{
  const warn=/^http:\/\//i.test(form.server.value.trim())
  $('[data-ha-insecure]',d).hidden=!warn
  form.local.required=warn;form.local.checked=false;form.consent.checked=false
 }
 form.server.oninput()
 function showPrinters(){
  bank.hidden=false
  bank.innerHTML=field(lx('Drucker'),'<select name="printer" required>'+account.printers.map(x=>opt(x.key,x.name+' · '+x.model)).join('')+'</select>')+
   '<div class="mt">'+field('Name','<input required name="name" maxlength="60">')+'</div>'+
   '<div class="mt">'+field(lx('Druckerprofil'),'<select name="profile" required></select>')+'</div>'+
   '<div class="mt">'+field(t('Kamera · optional','Camera · optional'),'<select name="camera"></select>',
   t('Bei Auswahl ruft Kite im Druckmonitor alle fünf Sekunden ein Bild ab.','When selected, Kite requests a snapshot every five seconds in the printer monitor.'))+'</div>'+
   '<div class="mt20" data-ha-route></div>'
  button.innerHTML=ic('check',16)+t('Drucker verbinden','Connect printer')
  form.printer.onchange=()=>{
   const p=account.printers.find(x=>x.key===form.printer.value)
   form.namedItem('name').value=prior?.name||p.name
   const preferred=p.profiles.find(x=>x.nozzle===.4)||p.profiles[0]
   form.profile.innerHTML=p.profiles.map(x=>opt(x.id,x.name,preferred.id)).join('')
   form.camera.innerHTML=opt('',t('Keine Kamera','No camera'))+p.cameras.map(x=>opt(x.key,x.name+(x.same?' · '+p.model:''))).join('')
   form.camera.value=p.cameras.find(x=>x.selected)?.key||''
   $('[data-ha-route]',d).innerHTML=hint(p.start?
    t('Einfarbige Drucke lassen sich nach der Prüfung in der Vorschau starten. Die Datei läuft über Home Assistant und die Anycubic Cloud.','Start single-material jobs from Preview after confirmation. The file goes through Home Assistant and Anycubic Cloud.'):
    t('Für dieses Gerät ist kein Direktstart verfügbar. Kite kann den Druckstatus anzeigen.','Direct start is unavailable for this device. Kite can show the printer status.'))
  }
  form.printer.onchange()
 }
 return d
}
