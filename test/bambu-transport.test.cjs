'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {EventEmitter}=require('node:events')
const {createHash}=require('node:crypto')
const {probeBambu,bambuSerial,bambuCode,bambuPin,bambuModel,bambuHasCamera,bambuCamera}=require('../core/bambu-lan.cjs')

// No TCP listener or actual printer. A replacement TLS socket records every
// byte and lets the tests choose when (and whether) the handshake completes.
const ip='192.168.218.4',serial='TEST00000000001',code='MockCode1!'
const primary=Buffer.from('synthetic status leaf')
const secondary=Buffer.from('synthetic camera leaf')
const digest=raw=>createHash('sha256').update(raw).digest('hex').toUpperCase().match(/../g).join(':')
const target={type:'bambu',ip,serial,profile:'BBL/Bambu Lab P1P 0.4 nozzle',port:8883,fingerprint:digest(primary),
 cameraPort:6000,cameraFingerprint:digest(secondary)}
function transport(raw=secondary){
 const s=new EventEmitter()
 const writes=[],connections=[]
 s.getPeerCertificate=()=>({raw,valid_from:'2020-01-01',valid_to:'2099-12-31'})
 s.disableRenegotiation=()=>{s.locked=true}
 s.write=(b,finish)=>{writes.push(Buffer.from(b));finish?.();s.afterFlush=b}
 s.destroy=()=>{s.destroyed=true;s.emit('close')}
 return {s,writes,connections,connect:opts=>{connections.push(opts);return s},
  handshake:()=>s.emit('secureConnect'),feed:bytes=>s.emit('data',bytes)}
}
function header(size){
 const data=Buffer.alloc(16)
 data.writeUInt32LE(size)
 data.writeUInt32LE(1,8)
 return data
}
// Synthetic 8x8, one grey block, one-bit DC zero and AC end-of-block codes.
const image=Buffer.from('ffd8ffe000104a46494600010100000100010000ffdb004300'+'01'.repeat(64)+
 'ffc0000b080008000801011100ffc400140001'+'00'.repeat(16)+
 'ffc400141001'+'00'.repeat(16)+'ffda0008010100003f003fffd9','hex')
const frame=Buffer.concat([header(image.length),image])

test('Bambu · canonical device identity, pin and local code reject delimiters, truncation and controls',()=>{
 assert.equal(bambuSerial('  test00000000001 '),serial)
 assert.equal(bambuCode(' '+code+' '),code)
 assert.equal(bambuPin(digest(primary).replaceAll(':','').toLowerCase()),target.fingerprint)
 for(const wrong of [null,undefined,1234,{},[],true,'','\n'+serial,serial+'\x00','Teſt123456','x'.repeat(33),'1234567','foo bar baz']){
  assert.throws(()=>bambuSerial(wrong))
  assert.throws(()=>bambuCode(wrong))
 }
 for(const wrong of [serial+'#',serial+'+',serial+'/',serial+'.local','Ａ123456789'])assert.throws(()=>bambuSerial(wrong))
 for(const wrong of [null,'','f'.repeat(63),'g'.repeat(64),'a:'.repeat(63)+'a',digest(primary)+':','f'.repeat(65)])
  assert.throws(()=>bambuPin(wrong))
 for(const name of ['P1P','P1S','A1','A1 mini','X1','X1 Carbon','X1E','P2S','A2L','H2S','H2D','H2D Pro','H2C','X2D'])for(const nozzle of [2,4,6,8]){
  const profile='BBL/Bambu Lab '+name+' 0.'+nozzle+' nozzle'
  assert.equal(bambuModel(profile),name)
  assert.equal(bambuHasCamera(profile),/^(A1|P1)/.test(name))
 }
 for(const wrong of [null,'',{},target.profile+' custom',target.profile.replace('BBL','Other'),
  target.profile.replace('P1P','H20'),target.profile.replace('0.4','0.9')])assert.equal(bambuModel(wrong),'')
})
test('Bambu · explicit TLS probes contact only one selected LAN service and write no application bytes',async()=>{
 for(const port of [8883,6000]){
  const r=transport(primary)
  const probe=probeBambu({ip,serial,port,apiKey:code,secret:code,fingerprint:digest(secondary)},r)
  assert.deepEqual(r.connections,[{host:ip,port,family:4,minVersion:'TLSv1.2',rejectUnauthorized:false}])
  assert.equal(r.writes.length,0)
  r.handshake()
  assert.deepEqual(await probe,{ip,serial,port,fingerprint:digest(primary)})
  assert.ok(r.s.locked&&r.s.destroyed)
  assert.equal(r.writes.length,0)
 }
 for(const address of ['10.0.0.10','172.16.0.1','172.31.0.22']){
  const r=transport()
  const probe=probeBambu({ip:address,serial},r)
  r.handshake()
  assert.equal((await probe).ip,address)
 }
 for(const diff of [{port:80},{port:990},{port:8884},{port:'6000'},{serial:'demo/+/report'},
  ...['',null,'localhost','::1','127.0.0.1','10.00.0.1','192.169.1.1','172.15.0.1','172.32.0.1',
   '169.254.1.2','203.0.113.1','192.168.0.1:8883','10.0.0.1/path','https://10.2.3.4','10.0.0.1\n'].map(ip=>({ip}))]){
  const r=transport()
  await assert.rejects(probeBambu({ip,serial,...diff},r))
  assert.equal(r.connections.length,0)
 }
})
test('Bambu · missing, expired or future leaf certificates never return a trusted fingerprint',async()=>{
 for(const override of [{raw:null},{raw:Buffer.alloc(0)},{valid_from:'2099-01-01'},{valid_to:'2020-01-01'},{valid_to:'broken'}]){
  const r=transport()
  const cert=r.s.getPeerCertificate()
  r.s.getPeerCertificate=()=>({...cert,...override})
  const promise=probeBambu({ip,serial},r)
  r.handshake()
  await assert.rejects(promise,/Zertifikat/)
  assert.equal(r.writes.length,0)
  assert.equal(r.s.destroyed,true)
 }
})
test('Bambu · the P1/A1 snapshot uses its own pin and one 80-byte login after TLS only',async()=>{
 for(const profile of [target.profile,'BBL/Bambu Lab A1 mini 0.6 nozzle']){
  for(const split of [1,15,16,17,frame.length-1]){
   const r=transport()
   let reads=0
   const promise=bambuCamera({...target,profile},()=>{reads++;return code},undefined,r)
   assert.equal(reads,0)
   assert.equal(r.writes.length,0)
   assert.deepEqual(r.connections,[{host:ip,port:6000,family:4,minVersion:'TLSv1.2',rejectUnauthorized:false}])
   r.handshake()
   const expected=Buffer.alloc(80)
   expected[0]=64;expected[5]=48
   expected.write('bblp',16);expected.write(code,48)
   assert.equal(reads,1)
   assert.deepEqual(r.writes,[expected])
   assert.deepEqual(r.s.afterFlush,Buffer.alloc(80))
   r.feed(frame.subarray(0,split))
   r.feed(Buffer.concat([frame.subarray(split),frame]))
   assert.deepEqual(await promise,image)
   assert.equal(r.s.destroyed,true)
  }
 }
})
test('Bambu · refuse unpinned, unsupported, changed or aborted cameras before reading a code',async()=>{
 let keys=0
 const secret=()=>{keys++;return code}
 for(const diff of [{enabled:false},{type:'other'},{hardware:'{}'},{variant:'custom'},{ip:'127.0.0.1'},
  {profile:'BBL/Bambu Lab X1 Carbon 0.4 nozzle'},{port:6000},{cameraPort:8883},{cameraFingerprint:null},{fingerprint:null}]){
  const r=transport()
  await assert.rejects(bambuCamera({...target,...diff},secret,undefined,r))
  assert.equal(r.connections.length,0)
 }
 for(const reason of ['wrong pin','changed','pre-TLS data','abort','already aborted','socket error']){
  const config={...target},ctrl=new AbortController(),r=transport(reason==='wrong pin'?primary:secondary)
  if(reason==='already aborted')ctrl.abort()
  const promise=bambuCamera(config,secret,ctrl.signal,r)
  if(reason==='changed')config.serial='CHANGED00001'
  if(reason==='abort')ctrl.abort()
  if(reason==='pre-TLS data')r.feed(frame)
  if(reason==='socket error')r.s.emit('error',Error(code))
  r.handshake()
  await assert.rejects(promise,e=>!String(e).includes(code))
  assert.equal(r.writes.length,0)
  if(reason==='already aborted')assert.equal(r.connections.length,0)
  else assert.equal(r.s.destroyed,true)
 }
 assert.equal(keys,0)
})
test('Bambu · corrupt frames, early closure and key-store failures reveal no private data',async()=>{
 const wrongHeader=Buffer.from(frame)
 wrongHeader[8]=2
 const hugeDimensions=Buffer.from(frame)
 hugeDimensions.writeUInt16BE(65535,frame.indexOf(Buffer.from([0xff,0xc0]))+5)
 for(const input of [header(0),header(2*1024*1024+1),wrongHeader,hugeDimensions,Buffer.concat([header(24),Buffer.alloc(24)]),
  Buffer.concat([frame.subarray(0,-2),Buffer.alloc(2)]),frame.subarray(0,-1)]){
  const r=transport()
  const promise=bambuCamera({...target},()=>code,undefined,r)
  r.handshake()
  r.feed(input)
  r.s.emit('end')
  await assert.rejects(promise,e=>!String(e).includes(code))
  assert.equal(r.s.destroyed,true)
 }
 for(const key of [()=>{throw Error(code)},()=>'',()=>null,()=>code+'\n']){
  const r=transport()
  const promise=bambuCamera(target,key,undefined,r)
  r.handshake()
  await assert.rejects(promise,e=>!String(e).includes(code))
  assert.equal(r.writes.length,0)
 }
})
test('Bambu · a camera frame belongs only to its still-enabled configuration',async()=>{
 const config={...target},r=transport()
 const promise=bambuCamera(config,()=>code,undefined,r)
 r.handshake()
 config.enabled=false
 r.feed(frame)
 await assert.rejects(promise,/Verbindung/)
 assert.equal(r.s.destroyed,true)
})
test('Bambu · timeout closes a stalled probe and a partial image without retries',async t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 const a=transport(),b=transport()
 const probe=probeBambu({ip,serial},a)
 const snapshot=bambuCamera(target,()=>code,undefined,b)
 b.handshake()
 b.feed(frame.subarray(0,20))
 t.mock.timers.tick(9000)
 await assert.rejects(probe)
 await assert.rejects(snapshot)
 assert.equal(a.s.destroyed,true)
 assert.equal(b.s.destroyed,true)
 assert.equal(a.writes.length,0)
 assert.equal(b.writes.length,1)
})
