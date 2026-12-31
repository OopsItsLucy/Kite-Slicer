// Purpose-drawn examples. Amber marks the visible defect, pale dashes the
// intended contour, and the blue-green areas the printed part. No remote assets.
const roof='#91e1d3',wall='#4db5aa',side='#2e797c',edge='#206368',alert='#f5b358',shine='#ffd491'
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
const path=(d,fill,stroke,w=1,o=1)=>'<path d="'+d+'" fill="'+(fill||'none')+'"'+(stroke?' stroke="'+stroke+'" stroke-width="'+w+'"':'')+(o===1?'':' opacity="'+o+'"')+'/>'
const line=(d,s,w=1,o=1)=>path(d,null,s,w,o)
const ellipse=(x,y,rx,ry,c)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+c+'"/>'
const group=(x,y,draw)=>'<g transform="translate('+x+' '+y+')">'+draw+'</g>'
const dashed=(d,c=shine)=>'<g stroke-dasharray="3 3">'+line(d,c,1.3)+'</g>'
const part=(x,y,w,h,top=roof,front=wall,shadow=side)=>group(x,y,
 path('M0 0h'+w+'v'+h+'H0Z',front)+path('M'+w+' 0l11 -7v'+h+'l-11 7Z',shadow)+
 path('M0 0l11 -7h'+w+'l-11 7Z',top)+repeat(Math.floor((h-1)/4),i=>line('M0 '+(4*i+3)+'h'+w+'l11 -7',edge,.7,.5)))
const pillar=x=>group(x,0,path('M-12 25V70a12 4 0 0 0 24 0V25Z',wall)+
 path('M7 25V73Q12 72 12 70V25Z',side)+ellipse(0,25,12,4,roof)+
 repeat(9,i=>line('M-12 '+(29+i*5)+'a12 4 0 0 0 24 0',edge,.8,.55)))
const images={
 stringing:()=>part(29,76,108,5)+pillar(54)+pillar(118)+
  repeat(6,i=>line(['M62 29Q88 36 109 26','M64 32Q97 55 111 33','M64 44Q98 25 109 43','M65 47Q78 69 108 52','M65 57Q83 51 108 60','M64 63Q74 73 107 61'][i],i%2?alert:shine,i%3?1.25:1.75)),
 overhang:()=>part(43,38,33,40)+part(43,23,71,16)+
  path('M80 39H114L125 32L121 40L114 46L111 43Q99 51 91 43Q86 46 80 39Z',alert)+
  line('M79 40Q87 50 91 44Q105 64 114 44Q120 44 122 39',shine,1.7)+
  line('M87 42C103 53 104 50 114 40M96 45Q108 62 116 43',alert,1.8),
 adhesion:()=>path('M19 67L58 29H153L114 67Z',side)+path('M19 67H114L153 29V34L114 72H19Z',edge)+
  repeat(9,i=>line('M'+(34+i*9)+' 61l25 -26',i<7?roof:wall,4.7))+
  line('M93 60L113 41C118 34 130 40 127 48C123 57 112 57 114 47C115 35 128 29 141 36',edge,5.5,.9)+
  line('M93 59L109 43C116 35 113 24 123 22C136 17 141 29 133 36Q124 41 123 29',alert,4.2)+
  line('M93 58L109 42C116 34 113 23 123 21C136 16 141 28 133 35',shine,1.35),
 fit:()=>path('M35 57L58 25H137L115 57Z',roof)+path('M35 57H115V73H35Z',wall)+
  path('M115 57L137 25V41L115 73Z',side)+repeat(3,i=>line('M35 '+(61+i*4)+'H115l22 -32',edge,.75,.5))+
  ellipse(86,41,20,10,alert)+ellipse(86,41,15,7,edge)+
  '<ellipse cx="86" cy="41" rx="25" ry="12.5" stroke="'+side+'" stroke-width="1.5" stroke-dasharray="3 3" fill="none"/>'+
  line('M49 41H66M61 38L66 41L61 44M123 41H106M111 38L106 41L111 44',edge,1.8),
 elephant:()=>part(51,25,59,43)+
  path('M51 67H110L121 60L128 64L117 72H44Z',shine)+path('M44 72H117L128 64V69L117 77H44Z',alert)+
  dashed('M51 58V82M110 58V82')+line('M29 79H137',side,1.8),
 extrusion:()=>path('M33 29L54 18H134L114 29Z',roof)+path('M114 29L134 18V63L114 74Z',side)+
  path('M33 29H114V74H33Z',edge)+
  repeat(9,i=>line('M35 '+(32+5*i)+(['H112','H86M97 37H112','H78M95 42H112','H57M68 47H112','H112','H51M72 57H112','H55M64 62H86M94 62H112','H112','H112'][i]),wall,4.4))+
  line('M84 42H90M90 37H93M62 47H64M57 57H67M58 62H61M89 62H91',alert,1.6)+
  repeat(8,i=>line('M116 '+(34+i*5)+'l16 -9',edge,.7,.5)),
 seam:()=>path('M48 26V67a38 12 0 0 0 76 0V26Z',wall)+path('M109 29V76Q124 72 124 67V26Z',side)+
  ellipse(86,26,38,12,roof)+ellipse(86,26,30,8,side)+
  repeat(9,i=>line('M48 '+(29+i*4.5)+'a38 12 0 0 0 76 0',edge,.85,.58))+
  repeat(10,i=>ellipse(93+[1,0,-1][i%3],37+4.4*i,2.7,2.5,i%2?alert:shine)),
 warp:()=>line('M18 72H148',side,2)+dashed('M32 68H132')+
  path('M30 46H87Q113 46 132 28V50Q114 67 87 67H30Z',wall)+
  path('M30 46L40 38H96Q122 38 142 20L132 28Q113 46 87 46Z',roof)+
  path('M132 28L142 20V42L132 50Z',side)+
  repeat(4,i=>line('M31 '+(50+i*4)+'H87q26 0 45 -18',edge,.75,.5))+
  line('M93 67Q114 65 132 50L142 42',alert,3)+line('M136 68V55M132 60L136 55L140 60',shine,1.8),
 color:()=>part(35,51,89,25,'#607aba','#4769af','#324c83')+
  part(35,25,89,26,'#fff0c1','#f6d794','#cba35e')+
  repeat(5,i=>line('M35 '+(49-i*4)+'H124L135 '+(42-i*4),'#625e91',3.6,.85-i*.17))+
  line('M25 51H30M25 51V32H30',alert,1.8)
}
export function diagnosisArt(key){
 const draw=Object.hasOwn(images,key)?images[key]:null
 if(!draw)return ''
 return '<svg class="dx-drawing" viewBox="0 0 172 96" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+
   '<ellipse cx="86" cy="78" rx="58" ry="7" fill="#11262d" opacity=".14"/>'+draw()+'</svg>'
}
