'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {closedMesh}=require('../core/indexed-mesh.mjs')
const {checkBraceBudget,maxBraceTriangles}=require('../core/braces-profile.mjs')
const {createBraceContext}=require('../core/braces-geometry.mjs')
const {bed}=require('./braces-fixtures.cjs')

test('English support errors retain part names and contact, stem and layer numbers',()=>{
 const {message,setLanguage}=require('../ui/language.mjs')
 const name='Meine Brücke 3.0'
 const text=name+' hat offene oder widersprüchliche Kanten. Zuerst das Netz reparieren.'
 setLanguage('en')
 try{
  assert.equal(message(text),name+' has open or inconsistent edges. Repair the mesh first.')
  assert.equal(message('Punkt 4 liegt neben dem Modell.'),'Point 4 is outside the model.')
  assert.equal(message('Schicht 11 · Stamm 8 hat keine tragende Druckbahn. Breiter anlegen.'),'Layer 11 · Stem 8 has no load-bearing path. Make it wider.')
  assert.equal(message('Punkt 2 · Der Luftspalt liegt außerhalb der Schichtfolge.'),'Point 2 · The air gap falls outside the layer sequence.')
  assert.throws(()=>checkBraceBudget(2_000_001),e=>/up to 2,000,000 triangles/.test(message(e.message)))
  assert.equal(message('Third-party response · Mein Drucker'),'Third-party response · Mein Drucker')
 }finally{setLanguage('de')}
 assert.equal(message(text),text)
})

// A closed box, with the same grid on all six faces. In particular every
// independently generated seam has to be identified correctly.
function grid(n){
 const points=new Float32Array(12*n*n*9)
 let k=0
 for(let axis=0;axis<3;axis++)for(let side=0;side<=1;side++){
  const u=(axis+1)%3,v=(axis+2)%3
  const corner=(a,b)=>{
   points[k+axis]=10+20*side
   points[k+u]=10+20*a/n
   points[k+v]=10+20*b/n
   k+=3
  }
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
   corner(i,j);corner(i+side,j+1-side);corner(i+1,j+1)
   corner(i,j);corner(i+1,j+1);corner(i+1-side,j+side)
  }
 }
 return points
}
test('Closed indexed mesh keeps original coordinates and rejects bad edges or numbers',()=>{
 const points=grid(4),{vertices,faces}=closedMesh(points,'Box')
 assert.equal(vertices.length/3,98)
 for(let i=0;i<points.length;i++)assert.equal(vertices[faces[Math.floor(i/3)]*3+i%3],points[i])
 assert.throws(()=>closedMesh(points.slice(18),'Open'),/Kanten/)
 const reversed=points.slice()
 reversed.set(points.subarray(3,6))
 reversed.set(points.subarray(0,3),3)
 assert.throws(()=>closedMesh(reversed,'Reverse'),/Kanten/)
 assert.throws(()=>closedMesh(new Float32Array([...points,...points]),'Non-manifold'),/Kanten/)
 reversed[2]=NaN
 assert.throws(()=>closedMesh(reversed,'Invalid'))
 assert.throws(()=>checkBraceBudget(maxBraceTriangles+1),/2\.000\.000/)
 assert.doesNotThrow(()=>checkBraceBudget(maxBraceTriangles))
})
test('Breakaway supports accept a closed 529,200 triangle part and locate its actual underside',async()=>{
 const context=await createBraceContext([{points:grid(210),id:'part'}],bed)
 try{
  const hit=context.underside(18.21,21.11)
  assert.equal(hit.model,'part')
  assert.ok(Math.abs(hit.position[2]-10)<1e-4)
  assert.equal(context.underside(5,5),null)
 }finally{context.close()}
})
