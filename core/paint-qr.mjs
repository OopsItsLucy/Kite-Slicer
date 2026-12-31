// A QR painting uses a discrete indexed image, preserving every module and
// the four-module quiet zone at any width. The payload is local and is not
// passed to the preview worker, stored as metadata or treated as a URL.
import qrcode from '../lib/qrcode.mjs'

export function codeGrid(message,level='M'){
 const bytes=new TextEncoder().encode(String(message??''))
 if(!bytes.length||bytes.length>580)throw Error('Für den Code 1 bis 580 UTF-8-Bytes eingeben.')
 if(!['L','M','Q','H'].includes(level))throw Error('Fehlerkorrektur prüfen.')
 const qr=qrcode(0,level)
 qr.addData(String.fromCharCode(...bytes),'Byte')
 qr.make()
 const count=qr.getModuleCount(),width=count+8
 const indices=new Uint8Array(width*width)
 for(let y=0;y<count;y++)for(let x=0;x<count;x++){
  if(qr.isDark(y,x))indices[(y+4)*width+x+4]=1
 }
 return {indices,width,height:width}
}

export function codeOptions(indexed,width,mark,background){
 if(mark===background)throw Error('Unterschiedliche Werte für QR-Code und Hintergrund wählen.')
 const pitch=width/indexed.width
 if(!Number.isFinite(pitch)||pitch<.05)throw Error('Mehr Breite wählen oder den Inhalt kürzen.')
 // At very large scale the raster already has fewer cells than requested.
 return {shape:'image',indexed,mapping:[background,mark],pitch:Math.min(10,pitch)}
}
