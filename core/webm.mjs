// WebM restricted to one VP8 video track with a constant playback rate.
// No audio, camera identifiers, file paths or wall-clock times are embedded.
// https://www.webmproject.org/docs/container/ · https://www.matroska.org/technical/elements.html
const bytes=(...args)=>new Uint8Array(args)
const string=str=>new TextEncoder().encode(str)
const double=value=>{const b=new ArrayBuffer(8);new DataView(b).setFloat64(0,value);return new Uint8Array(b)}
function unsigned(n,count=0){
 if(!Number.isSafeInteger(n)||n<0||count>6)throw RangeError('Ungültiger Wert für den Videocontainer.')
 const b=[]
 do{b.unshift(n%256);n=Math.floor(n/256)}while(n>0||b.length<count)
 return bytes(...b)
}
function length(n){
 let i=1
 while(n>=2**(7*i)-1)i++
 if(i>5)throw RangeError('Videoblock ist zu groß.')
 return unsigned(n+2**(7*i),i)
}
// Build a tree with known sizes. The final file is allocated exactly once.
function element(id,...parts){
 const count=parts.reduce((s,p)=>s+p.length,0)
 const header=[unsigned(id),length(count)]
 return {parts:[...header,...parts],length:count+header[0].length+header[1].length}
}
const uint=(id,n,width)=>element(id,unsigned(n,width))
function flatten(...elements){
 const result=new Uint8Array(elements.reduce((s,e)=>s+e.length,0))
 let offset=0
 function put(e){
  if(e.parts){e.parts.forEach(put);return}
  result.set(e,offset);offset+=e.length
 }
 elements.forEach(put)
 return result
}
const ids={info:0x1549a966,tracks:0x1654ae6b,cues:0x1c53bb6b}
function seekHead(info,tracks,cues){
 const seek=(id,offset)=>element(0x4dbb,element(0x53ab,unsigned(id)),uint(0x53ac,offset,4))
 return element(0x114d9b74,seek(ids.info,info),seek(ids.tracks,tracks),seek(ids.cues,cues))
}
export function webm(frames,width,height,fps){
 if(![width,height,fps].every(Number.isInteger)||width<2||height<2||width>1920||height>1920||fps<1||fps>60||!frames?.[0]?.key||frames.length>3600)throw Error('Einstellungen oder Videobilder prüfen.')
 const header=element(0x1a45dfa3,uint(0x4286,1),uint(0x42f7,1),uint(0x42f2,4),uint(0x42f3,8),element(0x4282,string('webm')),uint(0x4287,2),uint(0x4285,2))
 const name=string('Kite Slicer')
 const info=element(ids.info,uint(0x2ad7b1,1000000),element(0x4489,double(frames.length*1000/fps)),element(0x4d80,name),element(0x5741,name))
 const tracks=element(ids.tracks,element(0xae,uint(0xd7,1),uint(0x73c5,1),uint(0x83,1),uint(0x9c,0),uint(0x23e383,Math.round(1e9/fps)),element(0x86,string('V_VP8')),element(0xe0,uint(0xb0,width),uint(0xba,height))))
 const groups=[]
 let group
 for(let i=0;i<frames.length;i++){
  const {data,key}=frames[i],at=Math.round(i*1000/fps)
  if(!(data instanceof Uint8Array)||!data.length)throw Error('Ungültiges Videobild.')
  if(key){group={at,blocks:[]};groups.push(group)}
  const dt=at-group.at
  if(dt>32767)throw Error('Zu langer Abschnitt ohne Schlüsselbild.')
  group.blocks.push(element(0xa3,bytes(0x81,dt>>8,dt&255,key?0x80:0x00),data))
 }
 const clusters=groups.map(g=>element(0x1f43b675,uint(0xe7,g.at),...g.blocks))
 const cues=position=>element(ids.cues,...groups.map((g,i)=>{
  const cue=element(0xbb,uint(0xb3,g.at),element(0xb7,uint(0xf7,1),uint(0xf1,position,4)))
  position+=clusters[i].length
  return cue
 }))
 const start=seekHead(0,0,0).length
 const seek=seekHead(start,start+info.length,start+info.length+tracks.length)
 const cuePoints=cues(start+info.length+tracks.length+cues(0).length)
 return flatten(header,element(0x18538067,seek,info,tracks,cuePoints,...clusters))
}
