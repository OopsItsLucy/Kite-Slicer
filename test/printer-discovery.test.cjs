'use strict'
const {test}=require('node:test')
const {EventEmitter}=require('node:events')
const assert=require('node:assert/strict')
const {printerFinder,discover,parseReply,localNetworks,packets,onLink}=require('../core/printer-discovery.cjs')
const {matchingProfiles,acceptsProfile,existingPrinter}=require('../core/printer-match.mjs')
const {rows}=require('../ui/verified-profiles.mjs').default

const local='192.168.77.10',ip='192.168.77.24'
const interfaces=()=>({home:[{address:local,netmask:'255.255.255.0'}]})
const nets=localNetworks(interfaces())
const uint=(value,width=2)=>{
 const b=Buffer.alloc(width);b.writeUIntBE(value,0,width);return b
}
const label=s=>Buffer.concat([...s.split('.').map(k=>Buffer.concat([uint(Buffer.byteLength(k),1),Buffer.from(k)])),uint(0,1)])
const service='_services._dns-sd._udp.local'
function mdns(what,name,port=0,ttl=40){
 const data=label(name),parts=port?[Buffer.concat([label(name),uint(33),uint(32769),uint(30,4),uint(7),
  uint(0),uint(0),uint(port),uint(0,1)])]:[]
 return Buffer.concat([uint(1),uint(0x8400),uint(1),uint(1),uint(0),uint(parts.length),
  label(what),uint(12),uint(1),uint(0xc00c),uint(12),uint(1),uint(ttl,4),uint(data.length),data,...parts])
}
function bambu(code='C12',loc=ip,serial='DEMO000000004'){
 return Buffer.from('HTTP/1.1 200 OK\r\nLocation: '+loc+'\r\nST: urn:bambulab-com:device:3dprinter:1\r\n'+
  'USN: '+serial+'\r\nDevModel.bambu.com: '+code+'\r\nDevName.bambu.com: demo\r\nDevAccessCode.bambu.com: not-for-renderer\r\n\r\n')
}
const parse=(type,data,port=5353,address=ip)=>parseReply(type,data,{address,port},nets)
const carbon=machine=>Buffer.from(JSON.stringify({Data:{MachineName:machine,MainboardIP:ip,Name:'Printer',MainboardID:'omitted'}}))
test('Use only local private IPv4 interfaces and peers in the same subnet',()=>{
 const selected=localNetworks({x:[
  {address:'127.0.0.1',netmask:'255.0.0.0',internal:true},{address:'fd00::7',netmask:'ffff::'},
  {address:'192.0.2.1',netmask:'255.255.255.0'},{address:'10.0.0.4',netmask:'255.0.255.0'},
  {address:'172.18.96.5',netmask:'255.255.255.255'},{address:'192.168.1.1',netmask:'255.255.255.254'},
  ...interfaces().home,...interfaces().home]})
 assert.equal(selected.length,1)
 assert.equal(selected[0].broadcast,'192.168.77.255')
 assert.ok(onLink(selected,ip))
 for(const value of [local,'192.168.77.0','192.168.77.255','192.168.76.10','192.168.077.2','10.0.0.4','::1',null,'foo.local'])
  assert.equal(onLink(selected,value),false)
})
test('Bounded service requests use only printer protocols and local group addresses',()=>{
 const out=packets(nets[0])
 assert.deepEqual(out.map(([type,group,port])=>[type,group,port]),[
  ['mdns','224.0.0.251',5353],['anycubic','239.255.255.250',1900],['bambu','239.255.255.250',2021],['elegoo','192.168.77.255',3000]])
 assert.match(String(out[1][3][0]),/ST: ac:3dprinter:/)
 assert.match(String(out[2][3][0]),/ST: urn:bambulab-com:device:3dprinter:1/)
 assert.equal(String(out[3][3][0]),'M99999')
})
test('Read Creality PTR service and print servers including custom ports and compressed names',()=>{
 const answer=mdns(service,'_creality123456._tcp.local')
 assert.deepEqual(parse('mdns',answer),[{ip,port:80,type:'creality',name:'_creality123456'}])
 for(const name of ['moonraker','prusalink','octoprint']){
  const q='_'+name+'._tcp.local'
  const reply=mdns(q,'Box.'+q,5544)
  assert.deepEqual(parse('mdns',reply),[{ip,port:5544,type:name,name:'Box'}])
 }
 assert.equal(parse('mdns',mdns('_http._tcp.local','OctoPrint._http._tcp.local',5000))[0].type,'octoprint')
 assert.deepEqual(parse('mdns',mdns('_http._tcp.local','TV._http._tcp.local')),[])
 assert.deepEqual(parse('mdns',mdns(service,'_creality123456._tcp.local',0,0)),[])
 assert.deepEqual(parse('mdns',answer,8150),[])
 assert.deepEqual(parse('mdns',answer,5353,local),[])
 assert.deepEqual(parse('mdns',answer,5353,'192.168.80.24'),[])
})
test('Malformed DNS compression, counts, truncated records and oversize packets are ignored',()=>{
 const answer=mdns(service,'_creality123456._tcp.local')
 for(let i=0;i<answer.length;i++)assert.deepEqual(parse('mdns',answer.subarray(0,i)),[])
 for(const [offset,v] of [[4,70],[6,140],[12,0xc00c],[12,0xc00e],[12,0xc001],[2,0]]){
  const copy=Buffer.from(answer);copy.writeUInt16BE(v,offset);assert.deepEqual(parse('mdns',copy),[])
 }
 for(const channel of ['mdns','anycubic','bambu','elegoo']){
  assert.deepEqual(parse(channel,Buffer.alloc(10000)),[])
  assert.deepEqual(parse(channel,Buffer.from('bad')),[])
 }
})
test('SSDP model tags use an allowlist and never expose passwords or external locations',()=>{
 for(const [code,model] of [['C12','P1S'],['C11','P1P'],['N1','A1 mini'],['N2S','A1'],['BL-P001','X1 Carbon']]){
  assert.deepEqual(parse('bambu',bambu(code)),[{type:'bambu',ip,port:8883,serial:'DEMO000000004',model:'Bambu Lab '+model,name:'demo'}])
 }
 assert.equal(parse('bambu',bambu('NEW'))[0].model,'')
 assert.equal(parse('bambu',bambu('N1',ip,'invalid&'))[0].serial,'')
 for(const loc of ['http://example.invalid','10.0.2.4','file:///printer','http://'+ip+':9000/other'])
  assert.deepEqual(parse('bambu',bambu('C11',loc)),[])
 assert.deepEqual(parse('bambu',Buffer.from(bambu().toString().replace('ST: ','ST: unknown\r\nST: '))),[])
 assert.deepEqual(parse('anycubic',bambu(),1900),[])
 assert.deepEqual(parse('anycubic',Buffer.alloc(0),1901),[])
 assert.equal(parse('anycubic',Buffer.alloc(0),1900)[0].type,'anycubic')
 assert.equal(parse('anycubic',Buffer.from('HTTP/1.1 200 OK\r\nST: ac:3dprinter:20025\r\n\r\n'),1900)[0].port,18910)
})
test('Centauri Carbon recognition excludes later models and unrelated LCD machines',()=>{
 for(const title of ['Centauri Carbon','ELEGOO Centauri Carbon'])
  assert.deepEqual(parse('elegoo',carbon(title)),[{type:'elegoo',ip,port:80,name:'Printer',model:'Elegoo Centauri Carbon'}])
 for(const title of ['Centauri Carbon 2','Centauri','Saturn 3'])assert.deepEqual(parse('elegoo',carbon(title)),[])
 assert.deepEqual(parse('elegoo',carbon('Centauri Carbon'),3000,'192.168.77.38'),[])
})
function probe(answer){
 const events={sockets:[],sent:[],calls:[],ttl:[]}
 const createSocket=()=>{
  const s=new EventEmitter()
  events.sockets.push(s)
  s.bind=(port,bind,ready)=>{events.bind=bind;ready()}
  s.setMulticastInterface=a=>{events.out=a}
  s.setMulticastTTL=t=>events.ttl.push(t)
  s.setMulticastLoopback=()=>{}
  s.setBroadcast=()=>{}
  s.close=()=>{s.closed=true}
  s.send=(msg,port,host)=>{
   events.sent.push({host,port})
   const announce=(data,address=ip,source=port)=>s.emit('message',data,{address,port:source})
   answer(port,announce)
  }
  return s
 }
 const inputs={interfaces,createSocket,duration:5,request:async(url,params)=>{
  events.calls.push({url,params})
  return Response.json(url.includes(':18910/')?{modelId:20025,name:'Kobra',ctrlType:'lan',deviceType:'fdm',ip:'192.168.77.25',cn:'private'}:
    {model:'K1',name:'Lab\u202e\u0000 1',token:'private'})
 }}
 return {events,inputs}
}
test('Only responding devices receive a bounded public identity request. No credentials, duplicate reads or remote URLs',async()=>{
 const {inputs,events}=probe((port,send)=>{
  if(port===5353){
   send(mdns('_http._tcp.local','TV._http._tcp.local'))
   send(mdns(service,'_creality123456._tcp.local'))
   send(mdns(service,'_creality123456._tcp.local'),'192.168.88.99')
  }
  if(port===1900)send(Buffer.alloc(0),'192.168.77.25')
  if(port===2021)send(bambu('N1','192.168.77.26'),'192.168.77.26')
 })
 const data=await discover(inputs)
 assert.equal(data.state,'ok')
 assert.deepEqual(data.printers,[
  {type:'creality',ip,port:80,model:'K1',name:'Lab 1'},
  {type:'anycubic',ip:'192.168.77.25',port:18910,name:'Kobra',model:'Anycubic Kobra S1',lanNeeded:false},
  {type:'bambu',ip:'192.168.77.26',port:8883,serial:'DEMO000000004',model:'Bambu Lab A1 mini',name:'demo'}])
 assert.equal(events.out,local)
 assert.deepEqual(events.ttl,[1,1,1])
 assert.deepEqual(events.calls.map(c=>c.url),['http://192.168.77.24/info','http://192.168.77.25:18910/info'])
 for(const {params:o} of events.calls){
  assert.equal(o.redirect,'error')
  assert.equal(o.credentials,'omit')
  assert.equal(o.body,undefined)
  assert.equal(o.headers,undefined)
  assert.ok(o.signal instanceof AbortSignal)
 }
 assert.ok(events.sockets.every(s=>s.closed))
})
test('No pairing on unknown or unsupported hardware, LAN mode is an explicit step',async()=>{
 const {inputs}=probe((port,send)=>{if(port===1900)send(Buffer.alloc(0))})
 for(const doc of [{},{modelId:20025,ip:'192.168.77.8'},{modelId:20025,deviceType:'other'},{modelId:0},{modelId:20025,extra:'x'.repeat(50000)}]){
  assert.deepEqual((await discover({...inputs,request:async()=>Response.json(doc)})).printers,[])
 }
 const usb=await discover({...inputs,request:async()=>Response.json({modelId:20021,ctrlType:'cloud',deviceType:'fdm'})})
 assert.deepEqual(usb.printers,[{type:'storage',ip,model:'Anycubic Kobra 2 Pro'}])
 assert.equal(matchingProfiles(usb.printers[0],catalog)[0].id,'Anycubic/Anycubic Kobra 2 Pro 0.4 nozzle')
 const {printers}=await discover({...inputs,request:async()=>Response.json({modelId:'20025',ctrlType:'cloud',deviceName:'Kobra S1'})})
 assert.deepEqual(printers,[{type:'anycubic',ip,port:18910,name:'Kobra S1',model:'Anycubic Kobra S1',lanNeeded:true}])
})
test('Offline and blocked networks finish cleanly and cancellation also stops identity requests',async()=>{
 const {inputs,events}=probe((port,send)=>{if(port===1900)send(Buffer.alloc(0))})
 assert.equal((await discover({...inputs,interfaces:()=>({})})).state,'offline')
 assert.equal((await discover({...inputs,createSocket:()=>{throw Error('disabled')}})).state,'blocked')
 const control=new AbortController()
 const lookup=discover({...inputs,signal:control.signal,duration:5000,request:(_,options)=>new Promise((resolve,reject)=>{
  options.signal.addEventListener('abort',()=>reject(Error('aborted')))
 })})
 control.abort()
 assert.deepEqual(await lookup,{state:'cancelled',printers:[]})
 assert.equal(events.sockets.length,4)
 assert.ok(events.sockets.every(s=>s.closed))
})
test('Discovery coalesces repeated requests and never restores cancelled results',async()=>{
 let time=0,count=0
 const f=printerFinder(async()=>({state:'ok',printers:[{name:String(++count)}]}),()=>time)
 const first=f.find()
 assert.equal(first,f.find())
 assert.deepEqual(await f.find(),await first)
 await f.find()
 assert.equal(count,1)
 time+=3500
 const old=f.find()
 f.cancel()
 assert.equal((await old).state,'cancelled')
 assert.deepEqual((await f.find()).printers,[])
 time+=1500
 assert.equal((await f.find()).state,'ok')
 assert.equal(count,3)
})
const catalog=rows.map(r=>({...r,block:r.reason,v:r.brand,nozzle:r.nozzles[0]}))
test('A K1 proposes stock 0.4 mm and allows CFS-C without mixing K1C, SE or Max profiles',()=>{
 const row={type:'creality',model:'K1'}
 const list=matchingProfiles(row,catalog)
 assert.equal(list[0].id,'Creality/Creality K1 0.4 nozzle')
 assert.ok(list.some(x=>x.model==='Creality K1_CFS-C'))
 assert.ok(list.every(x=>!/(?:K1C|SE|Max)/.test(x.model)))
 assert.ok(matchingProfiles({type:'creality',model:'F008'},catalog)[0].model.includes('K2 Plus'))
 assert.deepEqual(matchingProfiles(row,[{...list[0],personal:true},{...list[0],block:'locked'},{...list[0],variant:'test'}]),[])
})
test('Only exact Kobra and Bambu models are suggested, never an IP or friendly name alone',()=>{
 for(const [type,model] of [['anycubic','Anycubic Kobra S1'],['anycubic','Anycubic Kobra 3 Max'],['bambu','Bambu Lab P1S'],['bambu','Bambu Lab A1 mini']]){
  const list=matchingProfiles({type,model},catalog)
  assert.equal(list[0].model,model)
  assert.equal(list[0].nozzle,.4)
  assert.ok(list.every(x=>x.model===model))
  assert.ok(acceptsProfile({type,model},list[0]))
  assert.ok(!acceptsProfile({type,model},list[0],{id:'custom'}))
  assert.deepEqual(matchingProfiles({type,name:model},catalog),[])
 }
 for(const row of [{type:'anycubic',model:'Anycubic Kobra 2 Pro'},{type:'bambu',model:'A1'},{type:'moonraker',model:'K1'}])
  assert.deepEqual(matchingProfiles(row,catalog),[])
 const saved={ip,port:5000,type:'octoprint'}
 assert.equal(existingPrinter({...saved},[saved]),saved)
 assert.equal(existingPrinter({...saved,port:80},[saved]),undefined)
})
