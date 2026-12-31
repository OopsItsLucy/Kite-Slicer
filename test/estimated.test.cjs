'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {describeJob,aggregate}=require('../core/stats.mjs')
test('history · only active estimates count in a mixed print',()=>{
 const entries=[
  {job:'a',mm:100,grams:1.75,method:'manual'},
  {job:'a',mm:75,grams:.89,method:'plan'},
  {job:'a',mm:44,grams:.52,method:'plan',void:true},
  {job:'b',mm:77,grams:.77,method:'auto'}
 ]
 const a=describeJob({id:'a',offline:'o',mm:175,seconds:100,state:'finished'},{entries})
 assert.equal(a.estimatedGrams,.89)
 assert.equal(a.total,2.64)
 const b=describeJob({id:'b',mm:77,seconds:80,state:'finished'},{entries})
 assert.equal(b.estimatedGrams,0)
 const c=describeJob({id:'c',mm:50,seconds:120,state:'finished'},{entries})
 assert.ok(c.estimatedGrams>0)
 const all=aggregate([a,b,c])
 assert.equal(all.estimatedGrams,a.estimatedGrams+c.total)
 const old=describeJob({id:'a',estimatedMM:true,mm:188,seconds:80,state:'finished'},{entries})
 assert.equal(old.estimatedGrams,old.total)
})
