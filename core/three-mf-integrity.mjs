// OPC packages use ZIP. The lightweight inflater deliberately leaves CRC
// verification to callers. Check the directory before allocating meshes and
// verify exactly the parts we requested, leaving unused G-code compressed.
import {unpack} from './archive.mjs'

const table=Uint32Array.from({length:256},(_,i)=>{
 for(let j=0;j<8;j++)i=i&1?0xedb88320^(i>>>1):i>>>1
 return i
})
function crc32(bytes){
 let c=0xffffffff
 for(let i=0;i<bytes.length;i++)c=table[(c^bytes[i])&255]^(c>>>8)
 return (c^0xffffffff)>>>0
}
function damage(){throw Error('Das 3MF-Archiv ist beschädigt oder unvollständig.')}
function index(data){
 if(!(data instanceof Uint8Array)||data.length<22)damage()
 const view=new DataView(data.buffer,data.byteOffset,data.byteLength)
 const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true)
 const u64=i=>{
  const n=Number(view.getBigUint64(i,true))
  if(!Number.isSafeInteger(n))damage()
  return n
 }
 let end=data.length-22
 const min=Math.max(0,end-65535)
 while(end>=min&&(u32(end)!==0x06054b50||end+22+u16(end+20)!==data.length))end--
 if(end<min||u16(end+4)||u16(end+6))damage()
 let count=u16(end+10),offset=u32(end+16),length=u32(end+12)
 if(count===65535||offset===0xffffffff||length===0xffffffff){
  if(end<20||u32(end-20)!==0x07064b50)damage()
  const z=u64(end-12)
  if(z+56>end-20||u32(z)!==0x06064b50)damage()
  count=u64(z+32);length=u64(z+40);offset=u64(z+48)
 }
 if(count>15000)throw Error('Zu viele Einträge im 3MF-Archiv.')
 if(offset+length>end)damage()
 const entries=[],ranges=[]
 let pos=offset
 for(let i=0;i<count;i++){
  if(pos+46>offset+length||u32(pos)!==0x02014b50)damage()
  const flags=u16(pos+8),method=u16(pos+10),crc=u32(pos+16)
  const nameLength=u16(pos+28),extraLength=u16(pos+30),extra=pos+46+nameLength
  const next=extra+extraLength+u16(pos+32)
  if(next>offset+length||!nameLength)damage()
  if(flags&1)throw Error('Verschlüsselte 3MF-Dateien werden nicht unterstützt.')
  let size=u32(pos+20),original=u32(pos+24),local=u32(pos+42)
  if([size,original,local].includes(0xffffffff)){
   let p=extra
   while(p+4<=extra+extraLength&&u16(p)!==1)p+=4+u16(p+2)
   if(p+4>extra+extraLength)damage()
   const stop=p+4+u16(p+2)
   p+=4
   if(original===0xffffffff){original=u64(p);p+=8}
   if(size===0xffffffff){size=u64(p);p+=8}
   if(local===0xffffffff){local=u64(p);p+=8}
   if(p>stop||stop>extra+extraLength)damage()
  }
  if(local+30>offset||u32(local)!==0x04034b50||u16(local+8)!==method||u16(local+26)!==nameLength)damage()
  const start=local+30+nameLength+u16(local+28)
  if(start+size>offset||!method&&original!==size)damage()
  for(let j=0;j<nameLength;j++)if(data[pos+46+j]!==data[local+30+j])damage()
  entries.push({crc,original})
  ranges.push([local,start+size])
  pos=next
 }
 ranges.sort(([a],[b])=>a-b)
 for(let i=1;i<ranges.length;i++)if(ranges[i][0]<ranges[i-1][1])damage()
 return entries
}
export function unpack3MF(data,select){
 let entries
 try{entries=index(data)}catch(error){if(error instanceof RangeError)damage();throw error}
 const chosen=new Map()
 let i=0
 const files=unpack(data,(name,length)=>{
  const item=entries[i++]
  if(!item||item.original!==length)damage()
  if(!select(name,length))return false
  chosen.set(name,item)
  return true
 })
 if(entries.length!==i)damage()
 for(let [name,{crc,original}] of chosen){
  const bytes=files[name]
  if(!bytes||bytes.length!==original||crc32(bytes)!==crc)damage()
 }
 return files
}

const core='http://schemas.microsoft.com/3dmanufacturing/core/2015/02'
const production='http://schemas.microsoft.com/3dmanufacturing/production/2015/06'
const materials='http://schemas.microsoft.com/3dmanufacturing/material/2015/02'
const unsupportedMaterials=/<(?:[\w.-]+:)?(?:multiproperties|texture2d|texture2dgroup|compositematerials|displayproperties)\b/i
// Core 1.4 §3.1 requires failure for unsupported required extensions. Optional
// metadata is ignored. Let the user decide about recommended extensions.
export function modelExtensions(text,attrs,recommended){
 const root=text.match(/<(?:([A-Za-z_][\w.-]*):)?model\b([^>]*)>/i)
 if(!root)throw Error('Der 3MF-Modellkopf fehlt.')
 const namespaces=new Map()
 for(const m of root[2].matchAll(/\bxmlns(?::([A-Za-z_][\w.-]*))?\s*=\s*(?:"([^"]*)"|'([^']*)')/g))namespaces.set(m[1]||'',m[2]??m[3])
 const source=attrs(root[2])
 const list=value=>value?value.trim().split(/\s+/).filter(Boolean):[]
 const supported=prefix=>{
  const uri=namespaces.get(prefix)
  return uri===core||uri===production||uri===materials&&!unsupportedMaterials.test(text)
 }
 const required=list(source.requiredextensions)
 for(let prefix of required)if(!supported(prefix))throw Error('Erforderliche 3MF-Erweiterung wird nicht unterstützt · '+prefix.slice(0,40))
 for(let prefix of list(source.recommendedextensions))if(!supported(prefix)&&recommended.size<12)recommended.add(prefix.slice(0,40))
 if(root[1]&&namespaces.get(root[1])!==core)throw Error('Unbekannter 3MF-Modelltyp.')
 for(const [prefix,uri] of namespaces)if(prefix&&uri===core){
  const pattern=new RegExp('<(/?)'+prefix.replace(/\./g,'\\.')+':','g')
  text=text.replace(pattern,'<$1')
 }
 return {text,requiredColors:required.some(prefix=>namespaces.get(prefix)===materials)}
}
