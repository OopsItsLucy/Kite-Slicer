// Slicer headers sometimes describe model time while the layer markers
// include the preparation phase. Use only a complete, monotonic series.
const maxSeconds=90*86400
const positive=n=>Number.isFinite(n)&&n>0&&n<=maxSeconds?n:0
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v))
const median=values=>{
  const a=values.filter(positive).sort((a,b)=>a-b),mid=a.length>>1
  return a.length?(a[mid]+a[(a.length-1)>>1])/2:0
}
export function layerClock(code,count,summary=0) {
  if(!Number.isInteger(count)||count<=0||count>250000||!code.includes('TIME_ELAPSED'))return null
  const times=[]
  let previous=0
  for(const match of code.matchAll(/^;[ \t]*TIME_ELAPSED:[ \t]*(\d+(?:\.\d+)?)[ \t]*\r?$/gm)){
    const value=Number(match[1])
    if(times.length>count||!positive(value)||value<previous)return null
    previous=value;times.push(value)
  }
  if(times.length===count+1&&previous-times.at(-2)<1)times.pop()
  if(times.length!==count||times[0]<=0||count>2&&times.at(-1)<=times[0])return null
  const seconds=Math.round(previous)
  if(!positive(seconds)||positive(summary)&&(seconds<summary*.83||seconds>Math.max(summary*1.6,summary+900)))return null
  // At most 96 samples per job are retained. The final index is the end
  // of the last layer. No G-code or model geometry goes into the receipt.
  const n=Math.min(count,96)
  const ticks=Array.from({length:n},(_,i)=>{
    const x=(i+1)*count/n,part=x-Math.floor(x)
    const v=times[Math.floor(x)-1]
    return Math.round(v+part*((times[Math.floor(x)]??v)-v))
  })
  return {seconds,ticks,header:summary}
}
function validTable(ticks,layers){
  return Array.isArray(ticks)&&ticks.length<=96&&ticks.length>1&&ticks.length<=layers&&
    ticks.every((v,i)=>Number.isInteger(v)&&positive(v)&&(!i||v>=ticks[i-1]))
}
function fraction(record,s) {
  const count=record?.layers
  const ticks=record?.timing?.ticks
  if(!Number.isInteger(count)||s.layers!==count||!Number.isInteger(s.layer)||s.layer<1||
      s.layer>count||!validTable(ticks,count))return null
  const pos=(s.layer-.5)*ticks.length/count
  const i=Math.floor(pos),prev=i?ticks[i-1]:0
  return (prev+(ticks[i]-prev)*(pos-i))/ticks.at(-1)
}
const key=name=>String(name||'').trim().split(/[\\/]/).at(-1).toLowerCase()
const jobKey=s=>String(s.jobId||s.start||'')+'|'+key(s.file)
function recentRate(points,now) {
  const last=points.at(-1)
  if(!last||now-last.at>90000)return 0
  // Seconds per percentage point over several useful baselines. Short
  // intervals are too sensitive to rounding of the integer progress field.
  const rates=[]
  for(const row of points) {
    const delta=last.p-row.p,dt=(last.at-row.at)/1000
    if(delta>=3&&dt>=24&&dt<=900)rates.push(dt/delta)
  }
  return median(rates)
}
// A clock never changes the printer's state or a filament debit. It can
// disagree with the printer and degrades to a range when sources conflict.
export class PrintClock {
  constructor(){this.entries=new Map();this.plans=new Map();this.calibration=new Map()}
  configure(inv={}) {
    this.plans.clear()
    this.calibration.clear()
    const ids=new Map()
    for(const p of (Array.isArray(inv?.plans)?inv.plans:[]).slice(-2000)){
      if(!p?.device||!p.filename||!positive(p.seconds))continue
      const k=p.device+'|'+key(p.filename)
      this.plans.set(k,this.plans.has(k)?null:p)
      ids.set(p.id,p)
    }
    const ratios=new Map()
    for(const job of (Array.isArray(inv?.jobs)?inv.jobs:[])){
      if(!job?.plan||job.state!=='finished'||job.wasPaused||!positive(job.seconds))continue
      const p=ids.get(job.plan)
      if(!p||job.device!==p.device||p.seconds<90)continue
      const ratio=job.seconds/p.seconds
      if(ratio<.5||ratio>2)continue
      const k=[p.device,p.profile,p.hardware||'',!!p.timing].join('|')
      if(!ratios.has(k))ratios.set(k,[])
      ratios.get(k).push({at:job.start||0,ratio})
    }
    for(const [k,a] of ratios)if(a.length>=3){
      this.calibration.set(k,median(a.sort((x,y)=>y.at-x.at).slice(0,24).map(v=>v.ratio)))
    }
  }
  current(id,s){
    const row=this.entries.get(id)
    return row?.key===jobKey(s)&&s.online&&s.active ? row.result : null
  }
  update(device,s,now=Date.now()){
    const id=device.id
    if(!s.online||!s.active){this.entries.delete(id);return null}
    const k=jobKey(s)
    const p=clamp(Number(s.percent)||0,0,100),elapsed=positive(s.elapsed)
    let row=this.entries.get(id)
    if(!row||row.key!==k||p+3<row.percent||elapsed>0&&elapsed+15<row.elapsed||now<row.at||now-row.at>120000) {
      row={key:k,points:[],percent:p,elapsed,at:now,started:now,paused:0,stall:now}
      this.entries.set(id,row)
    }
    const finish=result=>{row.at=now;row.percent=p;row.elapsed=elapsed;row.result=result;return result}
    if(s.state==='paused'||(s.blocked&&!s.readOnly)||s.attention||s.error){
      row.pauseAt??=now;row.points.length=0;row.eta=0
      return finish({phase:s.state==='paused'?'paused':'attention'})
    }
    if(row.pauseAt!=null){
      row.paused+=(now-row.pauseAt)/1000;delete row.pauseAt
      row.stall=now
    }
    if(p>=100)return finish({phase:'finishing'})
    if(p>row.percent||s.layer!==row.layer){row.stall=now;row.layer=s.layer}
    if(!row.points.length||p>=row.points.at(-1).p+.25){
      row.points.push({at:now,p})
      row.points=row.points.filter(x=>now-x.at<=900000).slice(-70)
    }
    const plan=this.plans.get(id+'|'+key(s.file))
    const record=plan&&(!device.profile||plan.profile===device.profile)&&
      (plan.hardware||'')===(device.hardware||'')&&(!s.layers||!plan.layers||s.layers===plan.layers)?plan:null
    const factor=record?this.calibration.get([id,record.profile,record.hardware||'',!!record.timing].join('|')):null
    const total=record?record.seconds*(factor||1):0
    const timeUsed=Math.max(0,elapsed-row.paused)
    const raw=positive(s.left)
    const layerProgress=fraction(record,s)
    const aligned=layerProgress!==null&&(p===0||Math.abs(p-layerProgress*100)<=12)
    const linear=p>=4&&timeUsed>=30 ? positive(timeUsed*(100-p)/p):0
    const pace=recentRate(row.points,now)
    const trend=positive(pace*(100-p))
    const remaining=positive(total-timeUsed)
    const layer=aligned?positive(total*(1-layerProgress)):0
    const projected=p>0?positive(total*(1-p/100)):0
    const basis=median([trend,linear,remaining,layer,projected])
    const conflict=!!(raw&&basis&&Math.abs(raw-basis)>Math.max(28,basis*.42))
    const stale=now-row.stall>Math.max(150000,(pace||linear/Math.max(1,100-p)||20)*5000)
    if(stale&&p>0)return finish({phase:'updating',raw})
    if(!basis&&!raw)return finish({phase:p>=99?'finishing':'updating'})
    const votes=[]
    const add=(n,w)=>{if(positive(n))votes.push([n,w])}
    add(trend,4)
    add(linear,trend?1:2)
    add(remaining,record?.timing?3:1.6)
    add(projected,linear||trend ? 0.65 : 1.4)
    add(layer,3)
    if(!conflict)add(raw,3)
    if(!votes.length)return finish({phase:'updating',raw})
    let mass=0,sum=0
    const center=basis||raw
    for(const [n,w] of votes) {
      const weight=w*clamp((center*.45+10)/Math.max(1,Math.abs(n-center)),.05,1)
      mass+=weight;sum+=weight*n
    }
    let estimate=sum/mass
    const prior=(row.eta-now)/1000
    if(prior>0&&Math.abs(estimate-prior)<Math.max(45,estimate*.65)&&!!row.conflict===conflict){
      estimate=prior+(estimate-prior)*clamp((now-row.at)/12000,.025,.75)
    }
    row.conflict=conflict
    row.eta=now+1000*estimate
    if(estimate<12&&p>=98)return finish({phase:'finishing',raw})
    if(estimate<24&&p<96&&!basis)return finish({phase:'updating',raw})
    const dispersion=median(votes.map(([n])=>Math.abs(n-estimate)))
    const spread=clamp(Math.max(estimate*(conflict ? .21 : .07),dispersion),5,Math.max(5,estimate*.39))
    const range=conflict||dispersion>Math.max(35,estimate*.23)
    return finish({phase:'printing',seconds:Math.max(1,Math.round(estimate)),range,
      low:Math.max(1,Math.round(estimate-spread)),high:Math.round(estimate+spread),
      raw,conflict,plan:!!record,curve:!!layer,learned:!!factor,pace:!!trend})
  }
}
