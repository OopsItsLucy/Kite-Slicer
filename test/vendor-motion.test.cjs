'use strict'
const test=require("node:test")
const assert=require("node:assert/strict")
const {parseMotion}=require("../core/motion.mjs")
test("Motion distinguishes Bambu user pauses from waits",()=>{
 const r=parseMotion("M83\n;LAYER_CHANGE\nG1 Z0.2\nG1 X8 E0.33\nM400 S5\nM400 P1\nM400\nM400 U10\nM400 U1.5\n; PAUSE_PRINTING\nM400 U1 ; wait for user\nG1 X3 E0.5")
 assert.equal(r.stats.events.length,1)
 assert.equal(r.stats.events[0].type,"pause")
 assert.equal(r.stats.events[0].layer,1)
})
test("Controller-specific heat arguments are reported without evaluating macros",()=>{
 const r=parseMotion("G9111 bedTemp=62 extruderTemp=231\nM83\n;LAYER_CHANGE\nG1 Z0.2\nG1 X3 E0.4\nM104 S221\nM140 S50")
 assert.equal(r.stats.maxTemp,231)
 assert.equal(r.stats.maxBed,62)
})
