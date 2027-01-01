// Profile identities, also usable by the profile picker in the renderer.
// The Centauri Carbon 2, the Centauri 2 and the original non-Carbon model
// all use other equipment. A similarly named custom profile is not proof.
export const carbonModel='Elegoo Centauri Carbon'
const sizes=[.2,.4,.6,.8]
const profiles=new Map(sizes.map(nozzle=>{
 const machine=carbonModel+' '+nozzle+' nozzle'
 const id='Elegoo/'+machine
 return [id,Object.freeze({id,machine,nozzle,model:carbonModel})]
}))
export function carbonProfile(id){return profiles.get(id)}
export function allowsElegoo(e){
 const p=carbonProfile(e?.id)
 return !!p&&!e.block&&!e.personal&&!e.variant&&!e.custom&&!e.hardware&&
  e.v==='Elegoo'&&e.model===p.model&&e.machine===p.machine&&e.nozzle===p.nozzle&&
  e.source==='orca'&&e.firmware==='klipper'&&e.cap===4&&e.feeder?.kind==='canvas'&&
  e.W===256&&e.D===256&&e.H===256&&e.minX===0&&e.minY===0&&
  Array.isArray(e.nozzles)&&e.nozzles.length===1&&e.nozzles[0]===p.nozzle
}
