// Image preparation for a face-up printable relief. Coordinates in rasters
// start in the upper left. The mesh builder changes to build-plate Y exactly once.
import {rgb,toLab} from './image-palette.mjs'
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
function range(value,low,high,label){
 if(!Number.isFinite(value)||value<low||value>high)throw Error(label+' prüfen.')
}
export function reliefCrop(image,options){
 const {width:w,height:h,data}=image
 const {turn=0,zoom=1,panX=0,panY=0,aspect=0}=options
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>4000000||data?.length!==4*w*h)throw Error('Bildabmessungen prüfen.')
 if(![0,90,180,270].includes(turn))throw Error('Bilddrehung prüfen.')
 range(zoom,1,8,'Zoom');range(panX,-1,1,'Horizontalen Versatz');range(panY,-1,1,'Vertikalen Versatz')
 range(aspect,0,20,'Seitenverhältnis')
 const rotated=turn===90||turn===270
 const W=rotated?h:w,H=rotated?w:h
 const ratio=aspect||W/H
 const width=Math.min(W,H*ratio)/zoom,height=width/ratio
 const x=(W-width)*(panX+1)/2,y=(H-height)*(panY+1)/2
 return {x,y,width,height,ratio,W,H}
}
export function reliefSize(image,options){
 const crop=reliefCrop(image,options)
 const {width,margin=0,pitch}=options
 range(width,3,2000,'Gesamtbreite')
 range(margin,0,Math.min(100,(width-2)/2),'Rahmenbreite')
 if(margin>0&&margin<.1)throw Error('Rahmenbreite auf 0 oder mindestens 0,1 mm setzen.')
 range(pitch,.05,5,'Raster')
 const innerWidth=width-2*margin,innerDepth=innerWidth/crop.ratio,depth=innerDepth+2*margin
 if(innerDepth<1||depth>2000)throw Error('Das Seitenverhältnis ergibt eine ungeeignete Höhe. Einen anderen Zuschnitt wählen.')
 const scale=Math.min(1/pitch,420/Math.max(innerWidth,innerDepth))
 const cols=Math.max(2,Math.round(innerWidth*scale)),rows=Math.max(2,Math.round(innerDepth*scale))
 return {crop,width,margin,innerWidth,innerDepth,depth,cols,rows,dx:innerWidth/cols,dy:innerDepth/rows}
}
export function resampleRelief(image,options,size=reliefSize(image,options)){
 const {cols,rows,crop}=size,{turn=0,mirror=false}=options
 const {width:w,height:h,data}=image
 const out=new Uint8ClampedArray(cols*rows*4)
 // Area-weighted, premultiplied filtering prevents dark outlines at alpha edges.
 for(let y=0;y<rows;y++){
  const y0=crop.y+y*crop.height/rows,y1=crop.y+(y+1)*crop.height/rows
  for(let x=0;x<cols;x++){
   const k=mirror?cols-1-x:x
   const x0=crop.x+k*crop.width/cols,x1=crop.x+(k+1)*crop.width/cols
   let r=0,g=0,b=0,a=0
   for(let j=Math.floor(y0);j<Math.min(crop.H,Math.ceil(y1));j++){
    const dy=Math.min(j+1,y1)-Math.max(j,y0)
    for(let i=Math.floor(x0);i<Math.min(crop.W,Math.ceil(x1));i++){
     const pixel=turn===0?j*w+i:turn===90?(h-i-1)*w+j:turn===180?(h-j-1)*w+w-i-1:i*w+w-j-1
     const idx=pixel*4
     const weight=data[idx+3]*dy*(Math.min(i+1,x1)-Math.max(i,x0))
     r+=weight*data[idx];g+=weight*data[idx+1];b+=weight*data[idx+2];a+=weight
    }
   }
   const t=(y*cols+x)*4
   if(a>0){
    out[t]=r/a;out[t+1]=g/a;out[t+2]=b/a
    out[t+3]=a/((x1-x0)*(y1-y0))
   }
  }
 }
 return {width:cols,height:rows,data:out}
}
function smooth(values,width,height,passes){
 const tmp=new Float32Array(values.length)
 for(let pass=0;pass<passes;pass++){
  for(let i=0;i<values.length;i++){
   const x=i%width
   tmp[i]=(2*values[i]+values[i-(x>0?1:0)]+values[i+(x<width-1?1:0)])*.25
  }
  for(let i=0;i<values.length;i++){
   values[i]=(2*tmp[i]+tmp[i<width?i:i-width]+tmp[i+width<values.length?i+width:i])*.25
  }
 }
}
function nearestPalette(palette){
 const inks=palette.map(p=>toLab(...rgb(p.color))),cache=new Int16Array(32768).fill(-1)
 return (r,g,b)=>{
  const key=((r>>3)<<10)|((g>>3)<<5)|(b>>3)
  if(cache[key]>=0)return cache[key]
  const lab=toLab(r,g,b)
  let min=Infinity,chosen=0
  for(let j=0;j<inks.length;j++){
   const next=inks[j]
   const cost=(lab[0]-next[0])**2+(lab[1]-next[1])**2+(lab[2]-next[2])**2
   if(cost<min){min=cost;chosen=j}
  }
  cache[key]=chosen
  return chosen
 }
}
export function reliefTones(image,options){
 const {contrast=1,brightness=0,gamma=1,soften=0,darkHigh=true,stretch=false,palette,mode,baseSlot,perColor=false}=options
 range(contrast,.1,4,'Kontrast');range(brightness,-1,1,'Helligkeit')
 range(gamma,.1,5,'Gamma')
 if(!Number.isInteger(soften)||soften<0||soften>6)throw Error('Glättung prüfen.')
 const {width,height,data}=image,n=width*height
 const tone=new Float32Array(n),slots=new Uint8Array(n).fill(baseSlot)
 const byColor=mode==='palette',fixed=byColor&&perColor
 const match=byColor?nearestPalette(palette):null
 let min=1,max=0,used=0
 for(let i=0;i<n;i++){
  const k=4*i,a=data[k+3]
  if(!a)continue
  const luminance=(.2126*data[k]+.7152*data[k+1]+.0722*data[k+2])/255
  tone[i]=luminance
  min=Math.min(min,luminance);max=Math.max(max,luminance);used++
  if(match){
   const p=palette[match(data[k],data[k+1],data[k+2])]
   if(a>=128)slots[i]=p.slot
   if(fixed)tone[i]=p.height
  }
 }
 if(!used)throw Error('Im Bildausschnitt sind keine sichtbaren Pixel.')
 for(let i=0;i<n;i++){
  let v=tone[i]
  if(!fixed){
   if(stretch&&max-min>.005)v=(v-min)/(max-min)
   v=clamp((v-.5)*contrast+.5+brightness,0,1)**(1/gamma)
   if(darkHigh)v=1-v
  }
  tone[i]=v*data[4*i+3]/255
 }
 if(soften)smooth(tone,width,height,soften)
 return {tone,slots}
}

// Procedural source for exploring the controls before opening a local photo.
export function reliefExample(width=512,height=360){
 const data=new Uint8ClampedArray(width*height*4)
 const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*clamp(t,0,1))
 const sky=[43,64,116],horizon=[255,176,112],sun=[255,228,147],lake=[64,157,166],shadow=[31,53,78]
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const x=i/width,y=j/height
  let c=mix(sky,horizon,y*1.65)
  const d=Math.hypot((x-.65)*width/height,y-.34)
  if(d<.164)c=sun
  else if(d<.23)c=mix(c,sun,(.23-d)*3)
  const wave=.006*Math.sin(29*x)+.008*Math.cos(53*x)
  const far=.53-.2*Math.exp(-32*(x-.15)**2)-.13*Math.exp(-88*(x-.83)**2)+wave
  if(y>far)c=mix([114,102,146],[231,146,119],(y-far)*3.3)
  const ridge=.61-.23*Math.exp(-38*(x-.34)**2)-.14*Math.exp(-58*(x-.96)**2)+wave
  if(y>ridge)c=mix([50,80,113],[62,131,147],(y-ridge)*4)
  if(y>.615){
   const shine=.035*Math.sin(y*301)+.018*Math.cos(y*123)
   c=mix(lake,sky,(y-.615)*2.1)
   if(Math.abs(x-.65+shine*.45)<.12-(y-.615)*.18+shine&&Math.sin(y*330+x*31)>.08)c=mix(horizon,sun,.7-y*.25)
  }
  if(y>.75+x*.77+wave||y>1.18-x*.4+wave)c=shadow
  for(const [u,v,s] of [[.06,.87,.38],[.13,.91,.26],[.22,.96,.20],[.91,.86,.27],[.98,.93,.41],[.84,.93,.17]]){
   const z=(y-v)/s+1
   if(z>0&&z<1&&Math.abs(x-u)<s*(.035+z*.13-.03*Math.cos(z*25)))c=shadow
  }
  const k=(j*width+i)*4
  data[k]=c[0];data[k+1]=c[1];data[k+2]=c[2];data[k+3]=255
 }
 return {width,height,data,sourceWidth:width,sourceHeight:height,name:'Beispiel · Abend am See'}
}
