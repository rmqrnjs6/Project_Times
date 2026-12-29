const test = require('node:test');
const assert = require('node:assert/strict');
const {scoreQ6} = require('../public/scoring.cjs');
test('documented synthetic candidates reproduce 80 and 75 with exact integer numerators',()=>{
 const c=scoreQ6([85,85,74.375,74.375,74.375,25.625]);
 const a=scoreQ6([74.8,76.5,74.375,74.375,74.375,25.625]);
 assert.equal(c.total,80);assert.equal(a.total,75);assert.equal(c.total-a.total,5);
 assert.equal(BigInt(c.numerator)-BigInt(a.numerator),425000n);
});
test('risk is inverted once and all normalized boundaries remain bounded',()=>{
 assert.equal(scoreQ6([100,100,100,100,100,0]).total,100);
 assert.equal(scoreQ6([0,0,0,0,0,100]).total,0);
 assert.equal(scoreQ6([0,0,0,0,0,0]).total,1000/85);
});
test('missing and invalid raw scores cannot silently become a score',()=>{
 for(const value of [null,[],[80,80,80], [80,80,80,80,80,null],[101,0,0,0,0,0],[-1,0,0,0,0,0],[NaN,0,0,0,0,0],[Infinity,0,0,0,0,0],[.0001,0,0,0,0,0]])assert.throws(()=>scoreQ6(value),TypeError);
});

test('sparse arrays and noncanonical precision are rejected',()=>{
 for(const raw of [Array(6),[1,,3,4,5,6],[0.30000000000001,1,2,3,4,5]])assert.throws(()=>scoreQ6(raw),TypeError);
});
test('browser and CommonJS arithmetic remain identical over valid and invalid inputs',()=>{
 const fs=require('node:fs'), vm=require('node:vm'), path=require('node:path');
 const ctx=vm.createContext({module:{exports:{}}});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../public/scoring.js'),'utf8'),ctx);
 const browser=ctx.module.exports.scoreQ6;
 for(let i=0;i<=1000;i++){
   const raw=Array.from({length:6},(_,j)=>((i*71+j*1337)%100001)/1000);
   assert.equal(JSON.stringify(browser(raw)),JSON.stringify(scoreQ6(raw)));
 }
 assert.throws(()=>browser(Array(6)),{name:'TypeError'});
});
