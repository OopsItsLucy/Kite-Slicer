// IDEX Copy and Mirror synchronize two physical carriages from one path.
// Only enable dual-head accounting if both the preset name and the *actual*
// startup macro agree. A comment mentioning IDEX must never change a quote.
export function tandemMode(machine,code){
 const mode=String(machine||'').match(/\b(COPY|MIRROR) MODE\b/i)?.[1].toUpperCase()
 if(!mode)return null
 if(/^RatRig V-Core 4 IDEX /i.test(machine)&&new RegExp('^IDEX_'+mode+'[ \\t]*(?:;.*)?$','im').test(code))return mode.toLowerCase()
 if(/^(?:EXO42|EXO65|SH65) IDRE /i.test(machine)&&new RegExp('^START_PRINT[ \\t]+[^;\\r\\n]*\\b'+mode+'=1(?=[ \\t;\\r\\n]|$)','im').test(code))return mode.toLowerCase()
 return null
}
export function tandemNotice(mode){
 return (mode==='copy'?'Kopiermodus':'Spiegelmodus')+' · Zwei Druckköpfe folgen derselben Bahn. Die Vorschau zeigt eine Seite. Die Materialplanung rechnet mit zwei Spulen und identischen Druckwerten.'
}
export function tandemStats(s,mode){
 if(!mode||s.tandem||s.grams?.length!==1)return s
 const result={...s,tandem:mode,total:+(s.total*2).toFixed(4)}
 for(const k of ['grams','lengths','density','diameter','colors','types','slots']){
  const v=s[k]
  if(v?.length===1)result[k]=[v[0],v[0]]
 }
 return result
}
export function tandemTools(tools,mode,spools=[]){
 if(!mode||tools.length!==1)return tools
 const t=tools[0],link=t.twinSpool
 const mate=spools.find(s=>link&&s.id===link&&s.id!==t.spool&&!s.archived)
 return [t,{...t,spool:mate?.id||null,twinSpool:null,color:mate?.color||t.color,mirrorOf:1}]
}
export function mateIssue(tool,material,spools,feed){
 if(!tool.twinSpool)return ''
 if(tool.spool===tool.twinSpool)return 'Für den zweiten Druckkopf eine andere Spule auswählen.'
 const second=spools.find(s=>s.id===tool.twinSpool&&!s.archived)
 if(!second)return 'Die Spule für den zweiten Kopf fehlt im Lager.'
 if(!material||String(second.type).toUpperCase()!==String(material.type).toUpperCase()||Math.abs((feed||material.diameter||1.75)-second.diameter)>=.05)
  return 'Beide Spulen müssen zum selben Materialprofil und Filamentdurchmesser passen.'
 return ''
}
