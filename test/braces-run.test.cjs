const test=require('node:test')
const assert=require('node:assert/strict')
const {BraceRun}=require('../core/braces-run.mjs')

const deferred=()=>{
 let resolve,reject
 const promise=new Promise((yes,no)=>{resolve=yes;reject=no})
 return {promise,resolve,reject}
}
function fixture(opts={}){
 const events=[],workers=[]
 let cancelled=false,busy=false,current=true
 const lock=async(label,fn)=>{
  assert.equal(busy,false)
  busy=true;events.push('lock')
  try{return await fn(()=>{if(cancelled)throw Error('Abgebrochen')})}
  finally{busy=false;events.push('unlock')}
 }
 const worker=()=>{
  const w={
   terminate:()=>events.push('terminate'),
   postMessage:({op,id,code})=>{
    events.push('ask '+op)
    if(opts.waitWorker)return
    queueMicrotask(()=>w.onmessage({data:{id,error:opts.workerError,result:{op,code}}}))
   }
  }
  workers.push(w)
  return w
 }
 const api={
  async cancel(){events.push('cancel');if(opts.waitCancel)await opts.waitCancel.promise},
  async slice(job){
   assert.equal(job.compact,false)
   events.push('slice')
   return opts.late?opts.late.promise:{token:'one',code:opts.compact?'':'job'}
  },
  async plateCode(token){events.push('code '+token);return opts.read?opts.read.promise:'read'},
  async releasePlates(tokens){events.push('release '+tokens.join(','))}
 }
 const valid=()=>{if(!current)throw Error('Projekt geändert')}
 const run=new BraceRun({api,lock,worker,valid})
 const start=()=>run.execute('test',()=>run.slice({id:'model'},'prove'))
 return {run,start,events,workers,busy:()=>busy,abort:()=>{cancelled=true},invalidate:()=>{current=false}}
}

test('Stützenstudie · Vorschautoken nach Erfolg, Nachladen und Auswertungsfehler immer freigeben',async()=>{
 for(const compact of [false,true]){
  const h=fixture({compact})
  const result=await h.start()
  assert.equal(result.result.code,compact?'read':'job')
  assert.deepEqual(h.events,['lock','slice',...(compact?['code one']:[]),'ask prove','release one','unlock'])
  assert.equal(h.run.pending.size,0)
  assert.equal(h.run.active,null)
  h.run.close()
 }
 const h=fixture({workerError:'Bahn fehlt'})
 await assert.rejects(h.start(),/Bahn fehlt/)
 assert.deepEqual(h.events,['lock','slice','ask prove','release one','unlock'])
 h.run.close()
})

test('Stützenstudie · Escape während des nativen Schnitts verwirft auch ein verspätetes Ergebnis',async()=>{
 const late=deferred(),waitCancel=deferred()
 const h=fixture({late,waitCancel})
 const result=h.start()
 assert.equal(h.busy(),true)
 assert.equal(h.run.active.engine,true)
 h.run.close();h.run.close()
 late.resolve({token:'late',code:'never analysed'})
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(h.busy(),true)
 waitCancel.resolve()
 await assert.rejects(result,/Abgebrochen/)
 assert.deepEqual(h.events,['lock','slice','cancel','release late','unlock'])
 assert.equal(h.busy(),false)
 await assert.rejects(h.start(),/Abgebrochen/)
})

test('Stützenstudie · Abbruch während der Auswertung beendet nur den eigenen Worker',async()=>{
 const h=fixture({waitWorker:true})
 const result=h.start()
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(h.run.pending.size,1)
 h.run.cancel()
 await assert.rejects(result,/Abgebrochen/)
 assert.deepEqual(h.events,['lock','slice','ask prove','terminate','release one','unlock'])
 assert.equal(h.run.pending.size,0)
 assert.equal(h.run.ready,false)
 assert.doesNotThrow(()=>h.workers[0].onmessage({data:{id:1,result:{unused:true}}}))
 h.run.close()
})

test('Stützenstudie · Abbruch beim Nachladen eines Tokens startet keinen weiteren Schnitt',async()=>{
 const read=deferred()
 const h=fixture({compact:true,read})
 const result=h.start()
 await new Promise(resolve=>setImmediate(resolve))
 h.run.cancel();read.resolve('late')
 await assert.rejects(result,/Abgebrochen/)
 assert.deepEqual(h.events,['lock','slice','code one','release one','unlock'])
 const second=await h.start()
 assert.equal(second.result.code,'late')
 assert.equal(h.events.filter(k=>k==='release one').length,2)
 h.run.close()
})

test('Stützenstudie · globaler Abbruch, Projektwechsel und doppelte Ausführung blockieren veraltete Zustände',async()=>{
 for(const invalidate of [false,true]){
  const late=deferred(),h=fixture({late})
  const result=h.start()
  await assert.rejects(h.start(),/bereits/)
  if(invalidate)h.invalidate();else h.abort()
  late.resolve({token:'old',code:'stale'})
  await assert.rejects(result,invalidate?/Projekt geändert/:/Abgebrochen/)
  assert.deepEqual(h.events,['lock','slice','release old','unlock'])
  h.run.close()
 }
})
