import {color,clamp,uid} from './base.mjs'
import {isEnglish} from './language.mjs'

// Shared by the inventory and the material picker. Winding depth tracks the
// proportion of filament remaining. Each SVG has its own paint identifiers.
export function swatchIcon(hex,w=129,ratio=100){
 const col=color(hex),u='sp'+uid().slice(0,8),depth=25+Math.sqrt(clamp(ratio,0,100)/100)*20
 const body=(top,bottom)=>'M44 '+top+'l56 -5q24 2 24 '+depth+'t-24 '+depth+'l-56 5Z'
 const dark='<linearGradient id="'+u+'b" x1="0" x2="0.7" y1="0" y2="1"><stop stop-color="#909ba7"/><stop offset=".18" stop-color="#48525e"/><stop offset=".62" stop-color="#333a45"/><stop offset="1" stop-color="#111720"/></linearGradient>'
 const gloss='<linearGradient id="'+u+'g" x1="0" x2=".12" y1="0" y2="1"><stop stop-color="#000" stop-opacity=".29"/><stop offset=".2" stop-color="#fff" stop-opacity=".23"/><stop offset=".36" stop-color="#fff" stop-opacity=".07"/><stop offset=".66" stop-color="#000" stop-opacity=".13"/><stop offset="1" stop-color="#000" stop-opacity=".63"/></linearGradient>'
 const winding=Array.from({length:28},(_,i)=>'<path d="M'+(44+2*i)+' '+(63-depth-.17857*i)+'c27 2 31 '+(depth*2-2)+' 0 '+(depth*2)+'" fill="none" stroke="'+(i%2===0?'#000':'#fff')+'" stroke-opacity=".14" stroke-width=".92"/>').join('')
 const spokes=Array.from({length:7},(_,i)=>'<path d="M-5 -23L-10 -38Q0 -41 10 -38L5 -23Q0 -25 -5 -23Z" fill="'+col+'" fill-opacity=".72" stroke="#131923" stroke-width="2.4" stroke-linejoin="round" transform="rotate('+(i*360/7)+')"/>').join('')
 return '<svg class="roll-svg" viewBox="0 0 157 133" width="'+w+'" role="img" aria-label="'+(isEnglish()?'Spool ':'Spule ')+col+'"><defs>'+dark+gloss+'</defs>'+
 '<ellipse cx="76" cy="118" rx="60" ry="7" fill="#05090e" opacity=".22"/><g transform="rotate(12 75 68)">'+
 '<ellipse cx="104" cy="58" rx="34" ry="52" fill="#171c24" stroke="#454e59" stroke-width="3"/><ellipse cx="101" cy="58" rx="34" ry="51" fill="url(#'+u+'b)"/>'+
 '<path d="'+body(63-depth)+'" fill="'+col+'"/>'+winding+'<path d="'+body(63-depth)+'" fill="url(#'+u+'g)"/>'+
 '<ellipse cx="47" cy="63" rx="35" ry="52" fill="#101620" stroke="#414c56" stroke-width="3.6"/>'+
 '<g transform="translate(43,63) scale(.67,1)"><circle r="52" fill="url(#'+u+'b)" stroke="#6b7480" stroke-width="1.5"/><circle r="44" stroke="#232a35" stroke-width="3" fill="#222934"/>'+spokes+
 '<circle r="21" fill="url(#'+u+'b)"/><circle r="13" fill="#090d13" stroke="#596776" stroke-width="2"/><path d="M-7 -9Q8 0 -7 9Q-14 3 -7 -9" fill="#303744"/></g></g></svg>'
}
