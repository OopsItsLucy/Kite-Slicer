// Regenerate the two checked-in backgrounds with @napi-rs/canvas 0.1.100.
// Finder supplies both draggable icons and their localised names at runtime.
'use strict'
const {createCanvas,GlobalFonts,loadImage}=require('@napi-rs/canvas')
const path=require('node:path')
const fs=require('node:fs')
const assets=path.join(__dirname,'..','assets')
GlobalFonts.registerFromPath(path.join(assets,'fonts','inter_semibold.ttf'),'Kite Medium')
GlobalFonts.registerFromPath(path.join(assets,'fonts','inter_regular.ttf'),'Kite Normal')
const W=680,H=414
async function render(scale,example){
 const canvas=createCanvas(W*scale,H*scale),g=canvas.getContext('2d')
 g.scale(scale,scale)
 function ramp(x,y,X,Y,...colors){
  const grad=g.createLinearGradient(x,y,X,Y)
  colors.forEach((c,i)=>grad.addColorStop(i/(colors.length-1),c))
  return grad
 }
 function label(text,x,y,size,fill,center=false,weight='Medium'){
  g.font=size+'px "Kite '+weight+'"'
  g.fillStyle=fill;g.textAlign=center?'center':'left';g.textBaseline='middle'
  g.fillText(text,x,y)
 }
 function rounded(x,y,w,h,r,fill){
  g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=fill;g.fill()
 }
 g.fillStyle=ramp(0,0,0,H,'#f9fcff','#f2f8f8','#f4f8fa')
 g.fillRect(0,0,W,H)
 g.save();g.beginPath();g.rect(0,0,W,112);g.clip()
 g.fillStyle=ramp(0,50,W,0,'#131d29','#10242f','#094447')
 g.fillRect(0,0,W,112)
 for(let row=0;row<10;row++)for(let col=0;col<30;col++){
  g.fillStyle='rgba(134,233,217,'+(col/140)+')'
  g.beginPath();g.arc(288+col*15,6+row*15,.8,0,Math.PI*2);g.fill()
 }
 for(let i=0;i<34;i++){
  const t=i/33
  g.beginPath();g.moveTo(298,128+t*9)
  g.bezierCurveTo(404+90*t,112-148*t,468-22*t,-36+146*t,565+14*t,28+52*t)
  g.bezierCurveTo(628+40*t,69+37*t,650+22*t,22+125*t,741,-56+170*t)
  g.lineWidth=i%8===0?1.45:.73
  g.strokeStyle=ramp(298,84,694,64,'#23baaa00','#1ddabcaa','#adfff1bb','#36bcdf77');g.stroke()
 }
 const mark=await loadImage(path.join(assets,'mark.svg'))
 g.drawImage(mark,33,24,64,64)
 label('Kite Slicer',112,43,29,'#f4fcff')
 label('macOS',113,75,15,'#96e8d9',false,'Normal')
 g.restore()
 // Finder's icon centres are stored separately in the .DS_Store.
 for(const x of [162,518]){
  const glow=g.createRadialGradient(x,211,0,x,211,97)
  glow.addColorStop(0,'#c7e5dfaf');glow.addColorStop(1,'#c7e5df00')
  g.fillStyle=glow;g.fillRect(x-100,115,200,200)
  rounded(x-78,140,156,158,28,'#ffffffcd')
  g.strokeStyle='#d9e7ea';g.lineWidth=1;g.stroke()
 }
 g.lineCap='round';g.lineJoin='round'
 g.strokeStyle=ramp(267,0,400,0,'#43cab7','#138c83')
 g.lineWidth=5
 g.beginPath();g.moveTo(288,205);g.lineTo(392,205);g.moveTo(372,185);g.lineTo(392,205);g.lineTo(372,225);g.stroke()
 for(const x of [267,277]){g.beginPath();g.arc(x,205,2.4,0,Math.PI*2);g.fillStyle='#67c8b9';g.fill()}
 label('Ziehe Kite Slicer in den Programme-Ordner.',340,340,19,'#182d39',true)
 label('Drag Kite Slicer into the Applications folder.',340,369,15,'#486172',true,'Normal')
 if(example){
  // Optional design proof. Never use as a Finder background.
  const icon=await loadImage(path.join(assets,'icon.png'))
  g.drawImage(icon,114,157,96,96)
  rounded(466,169,50,37,8,'#2da0e6')
  rounded(466,178,104,65,8,'#2583c9')
  rounded(468,182,100,51,6,'#ddf5ff')
  rounded(466,186,104,58,8,ramp(0,186,0,244,'#85d5ff','#37a6f2'))
  label('Kite Slicer',162,271,14,'#1d3340',true)
  label('Programme',518,271,14,'#1d3340',true)
 }
 const output=example||path.join(__dirname,'mac-background'+(scale===1?'':'@2x')+'.png')
 fs.writeFileSync(output,canvas.toBuffer('image/png'))
}
;(async()=>{
 if(process.argv[2])await render(1,process.argv[2])
 else for(const scale of [1,2])await render(scale)
})().catch(err=>{console.error(err);process.exitCode=1})
