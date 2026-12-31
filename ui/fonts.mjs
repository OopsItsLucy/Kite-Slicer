import {readFont} from '../core/artwork.mjs'
export const fonts={inter_semibold:'Inter Halbfett',inter_regular:'Inter Normal',inter_extrabold:'Inter Extrafett',inter_italic:'Inter Kursiv',helvetiker_bold:'Helvetiker Fett',helvetiker_regular:'Helvetiker',gentilis_bold:'Gentilis Fett',optimer_regular:'Optimer'}
const loaded=new Map()
export async function typeface(name){
 if(!Object.hasOwn(fonts,name))throw Error('Schrift wählen.')
 if(!loaded.has(name)){
  const binary=name.startsWith('inter_')
  const response=await fetch('/assets/fonts/'+name+(binary?'.ttf':'.typeface.json'))
  if(!response.ok)throw Error('Schriftdatei ist nicht verfügbar.')
  loaded.set(name,binary?await readFont(new Uint8Array(await response.arrayBuffer())):await response.json())
 }
 return loaded.get(name)
}
