// Convert letters, vector paths and QR modules into consistently wound planar
// loops. Positive loops add ink, negative loops cut out counters.
import qrcode from '../lib/qrcode.mjs'
const finite=Number.isFinite
const same=(a,b)=>a[0]===b[0]&&a[1]===b[1]
export function area(poly){
 let value=0
 for(let i=0,j=poly.length-1;i<poly.length;j=i++)value+=poly[j][0]*poly[i][1]-poly[i][0]*poly[j][1]
 return value*.5
}
export function planarBounds(loops){
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity,n=0
 for(const ring of loops)for(const [x,y] of ring){
  x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1)
  if(++n>135000)throw Error('Motiv hat zu viele Konturen. Bitte vereinfachen.')
 }
 const w=x1-x0,h=y1-y0
 if(!finite(w+h)||!(w>1e-8&&h>1e-8)||n<3)throw Error('Keine gefüllten Konturen im Motiv.')
 return {x0,y0,x1,y1,w,h,x:(x0+x1)/2,y:(y0+y1)/2,n}
}
export function cleanLoop(points,outer=true){
 const p=[]
 for(const v of points)if(!p.length||!same(p.at(-1),v))p.push(v)
 if(p.length>1&&same(p[0],p.at(-1)))p.pop()
 return (area(p)>0)===outer?p:p.reverse()
}
function lines(commands){
 let poly=[],out=[],last=[0,0]
 const finish=()=>{
  if(poly.length>1&&same(poly[0],poly.at(-1)))poly.pop()
  if(poly.length>2&&Math.abs(area(poly))>1e-11)out.push(poly)
  poly=[]
 }
 const add=(x,y)=>{if(!poly.length||!same(last,[x,y]))poly.push([x,y]);last=[x,y]}
 for(const cmd of commands){
  const [op,x,y,a,b,c,d]=cmd
  if(op==='M'){finish();add(x,y);continue}
  if(op==='Z'){finish();continue}
  if(op==='L'){add(x,y);continue}
  if(op!=='Q'&&op!=='C')continue
  const [sx,sy]=last
  const length=Math.hypot(sx-a,sy-b)+(op==='Q'?Math.hypot(x-a,y-b):Math.hypot(a-c,b-d)+Math.hypot(x-c,y-d))
  const n=Math.max(3,Math.min(24,Math.ceil(Math.sqrt(length)*14)))
  for(let i=1;i<=n;i++){
   const t=i/n,s=1-t
   if(op==='Q')add(s*s*sx+2*t*s*a+t*t*x,s*s*sy+2*t*s*b+t*t*y)
   else add(s**3*sx+3*s*s*t*a+3*s*t*t*c+t**3*x,s**3*sy+3*s*s*t*b+3*s*t*t*d+t**3*y)
  }
 }
 finish()
 const main=out.map(area).reduce((a,b)=>Math.abs(a)>Math.abs(b)?a:b,0)
 if(main<0)for(const r of out)r.reverse()
 return out
}
function builtin(font,text,track){
 const loops=[]
 let dx=0
 for(const c of text){
  const fallback=!font.glyphs[c]&&'ÄÖÜäöü'.includes(c)
  const g=font.glyphs[fallback?c.normalize('NFD')[0]:c]
  if(!g)throw Error('In dieser Schrift fehlt „'+c+'“.')
  if(g.o){
   const path=g.o.trim().split(/\s+/),commands=[]
   let i=0
   const x=()=>+path[i++]/font.resolution+dx,y=()=>+path[i++]/font.resolution
   while(i<path.length){
    const type=path[i++]
    if(type==='m'||type==='l')commands.push([type.toUpperCase(),x(),y()])
    else if(type==='q')commands.push(['Q',x(),y(),x(),y()])
    else if(type==='b')commands.push(['C',x(),y(),x(),y(),x(),y()])
    else if(type==='z')commands.push(['Z'])
    else throw Error('Schriftkontur ist unvollständig.')
   }
   const letter=lines(commands)
   if(fallback){
    const b=planarBounds(letter),r=Math.min(.09,b.w*.105)
    for(const dir of [-1,1])letter.push(Array.from({length:16},(_,i)=>[b.x+dir*b.w*.19+r*Math.cos(i*Math.PI/8),b.y1+r*(2.15+Math.sin(i*Math.PI/8))]))
   }
   loops.push(...letter)
  }
  dx+=g.ha/font.resolution+track
 }
 return loops
}
function customFont(font,text,track){
 const loops=[]
 for(const c of text)if(!font.charToGlyphIndex(c)&&c!==' ')throw Error('In dieser Schrift fehlt „'+c+'“.')
 const paths=font.getPaths(text,0,0,1000,{letterSpacing:track,kerning:true})
 for(const p of paths){
  if(p.commands.length>14000)throw Error('Schrift ist zu komplex.')
  const commands=p.commands.map(({type,x,y,x1,y1,x2,y2})=>[type,x/1000,-y/1000,x1/1000,-y1/1000,x2/1000,-y2/1000])
  loops.push(...lines(commands))
 }
 return loops
}
export async function readFont(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<12||bytes.length>12*1024**2)throw Error('Schriftdatei ist zu groß oder ungültig.')
 try{
  const {parse}=await import('../lib/opentype.mjs')
  const font=parse(bytes.slice().buffer,{lowMemory:true})
  if(!(font.unitsPerEm>0))throw Error()
  return font
 }catch{throw Error('Die Schrift ließ sich nicht öffnen. TTF oder OTF mit Vektorkonturen wählen.')}
}
export function textArtwork(font,message,{track=0,spacing=1.46,slant=0,align='center'}={}){
 const text=String(message||'').replace(/\r/g,'').replace(/\t/g,'    ').normalize('NFC')
 if(!text.trim()||text.length>180||text.split('\n').length>6)throw Error('Bitte Text mit bis zu 180 Zeichen in maximal sechs Zeilen eingeben.')
 if(!(track>=-.12&&track<=1&&spacing>=.3&&spacing<=4&&Math.abs(slant)<=40))throw Error('Zeichen- oder Zeilenabstand prüfen.')
 const rows=[]
 for(const [i,s] of text.split('\n').entries()){
  if(!s.trim())continue
  const flat=font.resolution?builtin(font,s,track):customFont(font,s,track)
  const bounds=planarBounds(flat),tilt=Math.tan(slant*Math.PI/180)
  const anchor=align==='left'?bounds.x0:align==='right'?bounds.x1:bounds.x
  rows.push(...flat.map(r=>r.map(([x,y])=>[x-anchor+tilt*y,y-i*spacing])))
 }
 const box=planarBounds(rows)
 return {kind:'text',loops:rows,box}
}
export function serialLabels(template,start,count,digits){
 if(![start,count,digits].every(Number.isInteger)||count<1||count>48||digits<1||digits>8||start<0||start+count>1e8)throw Error('Startnummer, Anzahl und Stellen prüfen.')
 const source=String(template||'').trim()
 if(source.includes('\n'))throw Error('Für die Nummerierung nur eine Vorlagezeile angeben.')
 const pattern=source.includes('{Nr}')?source:source?source+' {Nr}':'{Nr}'
 return Array.from({length:count},(_,i)=>pattern.replaceAll('{Nr}',String(start+i).padStart(digits,'0')))
}
export function withCaption(qr,face,caption){
 const message=String(caption||'').trim()
 if(!message)return qr
 if(!qr?.count||qr.kind!=='qr'||message.includes('\n')||message.length>48)throw Error('Pro QR-Code eine Bildunterschrift mit bis zu 48 Zeichen wählen.')
 const text=textArtwork(face,message)
 const b=qr.box,line=text.box
 const k=Math.min(b.w*.94/line.w,b.w*.135/line.h)
 const x=b.x,y=b.y-b.h/2-b.w*.024
 const letters=text.loops.map(loop=>loop.map(([u,v])=>[x+(u-line.x)*k,y+(v-line.y1)*k]))
 const h=b.h+b.w*.024+line.h*k
 return {...qr,caption:message,loops:[...qr.loops,...letters],box:{...b,y:b.y-(h-b.h)/2,h},quiet:{x:b.x,y:b.y,size:b.w}}
}
export function qrArtwork(message,level='M'){
 const encoded=new TextEncoder().encode(String(message||''))
 if(!encoded.length||encoded.length>580)throw Error('Bitte zwischen 1 und 580 UTF-8-Bytes eingeben.')
 if(!['L','M','Q','H'].includes(level))throw Error('Fehlerkorrektur prüfen.')
 const qr=qrcode(0,level)
 // The vendored byte-mode encoder accepts one byte per character.
 qr.addData(String.fromCharCode(...encoded),'Byte')
 qr.make()
 const count=qr.getModuleCount()
 const dark=(x,y)=>x>=0&&y>=0&&x<count&&y<count&&qr.isDark(y,x)
 const loops=[]
 // Two dark modules touching only at a corner would create a non-manifold
 // vertical edge. Chamfer only those corners, retaining full shared edges.
 for(let y=0;y<count;y++)for(let x=0;x<count;x++)if(dark(x,y)){
  const poly=[]
  for(const [dx,dy] of [[-1,1],[1,1],[1,-1],[-1,-1]]){
   const X=x+(dx===1?1:0),Y=-y-(dy===1?1:0)
   if(!dark(x+dx,y)&&!dark(x,y+dy)&&dark(x+dx,y+dy)){
    const a=[X-dx*.055,Y],b=[X,Y+dy*.055]
    poly.push(...(dx*dy<0?[b,a]:[a,b]))
   }else poly.push([X,Y])
  }
  loops.push(poly)
 }
 const box=planarBounds(loops)
 return {kind:'qr',loops,box:{...box,w:count+8,h:count+8},count}
}
export function sizedArtwork(art,width,stretch=1,mirror=false){
 if(!art?.loops?.length||!(width>=.8&&width<=640&&stretch>=.15&&stretch<=5))throw Error('Maße des Motivs prüfen.')
 const b=art.box||planarBounds(art.loops)
 const k=width/b.w,ky=k*(art.kind==='qr'?1:stretch)
 if(!(ky*b.h>=.2&&ky*b.h<=720))throw Error('Das Motiv wäre zu flach oder zu hoch.')
 const sx=mirror?-k:k
 const loops=art.loops.map(loop=>{
  const result=loop.map(([x,y])=>[(x-b.x)*sx,(y-b.y)*ky])
  return mirror?result.reverse():result
 })
 const quiet=art.quiet?{x:(art.quiet.x-b.x)*sx,y:(art.quiet.y-b.y)*ky,size:art.quiet.size*k}:null
 return {loops,width,height:b.h*ky,pitch:art.kind==='qr'?k:null,quiet}
}
