// The page only controls rendering. Stocktake, labels and CSV consume the
// complete filtered set, including items outside the currently visible page.
const names=new Intl.Collator('de',{numeric:true,sensitivity:'base'})
export const stockSorts=[
 ['new','Zuletzt erfasst'],['edit','Zuletzt geändert'],['name','Name A – Z'],
 ['less','Wenig Bestand'],['more','Viel Bestand'],['price','Preis pro kg'],
 ['location','Lagerort'],['lot','Charge'],['code','Eigener Code']
]
const textSort=new Set(['name','location','lot','code'])
export const opened=s=>s.remaining>0&&(!!s.opened||s.remaining<s.total)
export function stockSelection(spools,options={},linked=()=>false){
 const {show='open',material='',query='',sort='new'}=options
 const words=query.toLowerCase().trim().split(/\s+/).filter(Boolean)
 const items=spools.filter(s=>{
  if((show==='archived')!==!!s.archived||material&&material!==s.type)return false
  if(show==='low'&&s.remaining>s.threshold||show==='linked'&&!linked(s)||show==='partial'&&!opened(s))return false
  if(!words.length)return true
  const source=[s.id,s.type,s.name,s.code,s.location,s.lot,s.brand,s.notes,s.color].join(' ').toLowerCase()
  return words.every(k=>source.includes(k))
 })
 if(textSort.has(sort)){
  items.sort((a,b)=>+!!b[sort]- +!!a[sort]||names.compare(a[sort]||'',b[sort]||'')||names.compare(a.name,b.name))
 }else{
  const cmp={
   less:(a,b)=>a.remaining-b.remaining,more:(a,b)=>b.remaining-a.remaining,
   price:(a,b)=>a.price-b.price,edit:(a,b)=>b.updated-a.updated
  }
  items.sort(Object.hasOwn(cmp,sort)?cmp[sort]:(a,b)=>b.created-a.created)
 }
 return items
}
export const pageSize=layout=>layout==='list'?80:48
export function stockPage(items,layout,page=0){
 const size=pageSize(layout),pages=Math.max(1,Math.ceil(items.length/size))
 const index=Number.isInteger(page)?Math.max(0,Math.min(pages-1,page)):0
 const start=index*size,end=Math.min(items.length,start+size)
 const balance=items.reduce((sum,s)=>sum+s.remaining,0)
 const value=items.reduce((sum,s)=>sum+s.remaining*s.price/1000,0)
 return {items:items.slice(start,end),start,end,index,pages,total:items.length,balance,value}
}
