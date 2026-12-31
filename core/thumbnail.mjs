// Optional job previews. The encoder receives only RGBA from the render surface.
// https://qoiformat.org/qoi-specification.pdf
export function encodeQOI(rgba,w,h){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>1024*1024||rgba.length!==w*h*4)throw Error('Bildabmessungen prüfen.')
 const out=new Uint8Array(22+w*h*5),header=new DataView(out.buffer)
 out.set([113,111,105,102])
 header.setUint32(4,w);header.setUint32(8,h);out[12]=4
 const table=new Uint32Array(64)
 let prev=255,x=14,run=0
 const flush=()=>{if(run>0){out[x++]=192+run-1;run=0}}
 for(let i=0;i<rgba.length;i+=4){
  const r=rgba[i],g=rgba[i+1],b=rgba[i+2],a=rgba[i+3]
  const word=(r<<24|g<<16|b<<8|a)>>>0
  if(prev===word){run++;if(run===62)flush();continue}
  flush()
  const key=(3*r+5*g+7*b+11*a)&63
  if(table[key]===word)out[x++]=key
  else{
   table[key]=word
   if((prev&255)!==a){out[x++]=255;out[x++]=r;out[x++]=g;out[x++]=b;out[x++]=a}
   else{
    const dg=g-(prev>>>16&255),dr=r-(prev>>>24),db=b-(prev>>>8&255)
    const v=dr-dg,u=db-dg
    if(dr>=-2&&dr<=1&&dg>=-2&&dg<=1&&db>=-2&&db<=1)out[x++]=64|((dr+2)<<4)|((dg+2)<<2)|(db+2)
    else if(dg>=-32&&dg<=31&&v>=-8&&v<=7&&u>=-8&&u<=7){
     out[x++]=128|(dg+32);out[x++]=((v+8)<<4)|(u+8)
    }else{out[x++]=254;out[x++]=r;out[x++]=g;out[x++]=b}
   }
  }
  prev=word
 }
 flush()
 out[x+7]=1
 return out.slice(0,x+8)
}
export function imageSpecs(printer={}){
 const format=String(printer.thumbnails_format||'PNG').toUpperCase()
 const items=[]
 for(let word of String(printer.thumbnails||'').split(',')){
  const [dimensions,suffix]=word.trim().toUpperCase().split('/')
  const [w,h]=dimensions.split('X').map(Number),type=(suffix||format).replace('JPEG','JPG').replace('CR-PNG','CR_PNG')
  if(!['PNG','QOI','JPG','CR_PNG'].includes(type)||!Number.isInteger(w)||!Number.isInteger(h)||Math.min(w,h)<4||Math.max(w,h)>1024)continue
  if(items.length>=6)break
  if(!items.some(x=>x.type===type&&x.w===w&&x.h===h))items.push({w,h,type})
 }
 return items
}
export function validPreview(bytes,w,h,type='PNG'){
 if(!(bytes instanceof Uint8Array)||bytes.length<12||bytes.length>4*1024*1024)return false
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 switch(type){
  case 'PNG':case 'CR_PNG':return bytes.length>=32&&view.getUint32(0)===0x89504e47&&view.getUint32(4)===0x0d0a1a0a&&view.getUint32(16)===w&&view.getUint32(20)===h
  case 'QOI':return bytes.length>=22&&view.getUint32(0)===0x716f6966&&view.getUint32(4)===w&&view.getUint32(8)===h
  case 'JPG':return bytes[0]===255&&bytes[1]===216&&bytes.at(-1)===217&&bytes.at(-2)===255
  default:return false
 }
}
export function addImages(code,images,printer,layers){
 if(!Array.isArray(images)||!images.length||/^;\s*(?:thumbnail(?:_QOI|_JPG)?|png) begin /im.test(code))return code
 const specs=imageSpecs(printer)
 let body=''
 for(let {w,h,type} of specs){
  const found=images.find(item=>item.w===w&&item.h===h&&item.type===type)
  if(!found||!validPreview(found.bytes,w,h,type))continue
  const tag=type==='CR_PNG'?'png':type==='QOI'?'thumbnail_QOI':type==='JPG'?'thumbnail_JPG':'thumbnail'
  const encoded=typeof found.bytes.toBase64==='function'?found.bytes.toBase64():globalThis.Buffer.from(found.bytes).toString('base64')
  const min=Number.isInteger(found.lo)&&found.lo>=0&&found.lo<h?found.lo:0
  const max=Number.isInteger(found.hi)&&found.hi>=min&&found.hi<h?found.hi:h-1
  const label=type==='CR_PNG'?w+'*'+h+' '+encoded.length+' '+min+' '+max+' '+(Number.isInteger(layers)?layers:0):w+'x'+h+' '+encoded.length
  body+='; THUMBNAIL_BLOCK_START\n\n;\n; '+tag+' begin '+label+'\n'
  for(let i=0;i<encoded.length;i+=78)body+='; '+encoded.slice(i,i+78)+'\n'
  body+='; '+tag+' end\n; THUMBNAIL_BLOCK_END\n\n'
 }
 if(!body)return code
 const header=/^; HEADER_BLOCK_END[ \t]*\r?\n/m.exec(code)
 const start=header?header.index+header[0].length:code.startsWith(';')?Math.max(0,code.indexOf('\n')+1):0
 return code.slice(0,start)+'\n'+body+code.slice(start)
}
