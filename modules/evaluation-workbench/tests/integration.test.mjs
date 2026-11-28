import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorker,qwenEndpoint,parseStream} from '../worker/index.mjs';
const env={MODEL_OWNER_EMAIL:'owner@example.com',DEEPSEEK_API_KEY:'test-secret-deepseek',QWEN_API_KEY:'test-secret-qwen',QWEN_BASE_URL:'https://workspace-test.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1',GEMINI_API_KEY:'test-secret-gemini'};
const body={prompt:'Solve x² = 4',providers:['deepseek','qwen','gemini'],confirm_cost:true};
function request(data=body,headers={}){return new Request('https://example.test/api/solve',{method:'POST',headers:{origin:'https://example.test','content-type':'application/json','oai-authenticated-user-id':'test-owner','oai-authenticated-user-email':env.MODEL_OWNER_EMAIL,...headers},body:JSON.stringify(data)})}
const completion=()=>new Response(JSON.stringify({choices:[{message:{content:'x = ±2',reasoning_content:'private trace'},finish_reason:'stop'}],usage:{prompt_tokens:25,completion_tokens:12,total_tokens:37}}),{headers:{'content-type':'application/json'}});
test('public status contains no secrets or owner email; visitor cannot trigger calls',async()=>{let calls=0;const w=createWorker({upstreamFetch:async()=>{calls++;return completion()}});const status=await w.fetch(new Request('https://example.test/api/integrations'),env);const text=await status.text();assert(!text.includes('test-secret'));assert(!text.includes('owner@example.com'));assert.equal(JSON.parse(text).owner,false);assert.equal((await w.fetch(request(body,{'oai-authenticated-user-id':''}),env)).status,403);assert.equal(calls,0)});
test('CSRF, cost confirmation, duplicate model, prompt length fail before upstream',async()=>{let calls=0;const w=createWorker({upstreamFetch:async()=>{calls++;return completion()}});assert.equal((await w.fetch(request(body,{origin:'https://evil.test'}),env)).status,403);for(const data of [{...body,confirm_cost:false},{...body,providers:['deepseek','deepseek']},{...body,prompt:'x'.repeat(2001)},{...body,providers:['unknown']}])assert.equal((await w.fetch(request(data),env)).status,400);assert.equal(calls,0)});
test('no keys blocks execution without provider calls',async()=>{let calls=0;const w=createWorker({upstreamFetch:async()=>{calls++;return completion()}});assert.equal((await w.fetch(request(),{MODEL_OWNER_EMAIL:env.MODEL_OWNER_EMAIL})).status,503);assert.equal(calls,0)});
test('three independent adapters send fixed models and caps exactly once',async()=>{const calls=[];const w=createWorker({upstreamFetch:async(url,options)=>{calls.push({url,options,body:JSON.parse(options.body)});return completion()}});const r=await w.fetch(request(),env);const data=await r.json();assert.equal(r.status,200);assert.equal(calls.length,3);assert.deepEqual(calls.map(x=>x.body.model),['deepseek-flash','qwen3.5-plus','gemini-3.8-flash']);assert(calls.every(x=>x.body.max_tokens===1024&&x.options.redirect==='error'));assert.equal(calls[1].body.thinking_budget,256);assert.equal(calls[1].body.stream,true);assert(calls[2].url.startsWith('https://generativelanguage.googleapis.com/'));assert(data.results.every(x=>x.status==='succeeded'));assert.equal(data.calculation_status,'not_externally_verified');assert(!JSON.stringify(data).includes('private trace'));assert.equal(data.results[0].usage.total_tokens,37)});
test('SSE handles reasoning-only chunks and trailing usage without exposing reasoning',()=>{const p=parseStream('data: {"choices":[{"delta":{"reasoning_content":"secret reasoning"}}]}\n\ndata: {"choices":[{"delta":{"content":"42"},"finish_reason":"stop"}]}\n\ndata: {"choices":[],"usage":{"prompt_tokens":4,"completion_tokens":8,"total_tokens":12}}\n\ndata: [DONE]\n');assert.equal(p.text,'42');assert.equal(p.usage.total_tokens,12);assert(!JSON.stringify(p).includes('secret'))});
test('provider error is isolated, redacted and never retried',async()=>{let calls=0;const w=createWorker({upstreamFetch:async url=>{calls++;return url.includes('deepseek')?new Response('sensitive '+env.DEEPSEEK_API_KEY,{status:429}):completion()}});const data=await(await w.fetch(request(),env)).json();assert.equal(calls,3);assert.equal(data.results[0].status,'failed');assert.equal(data.results[1].status,'succeeded');assert(!JSON.stringify(data).includes(env.DEEPSEEK_API_KEY))});
test('workspace endpoint accepts only allowed HTTPS provider hosts',()=>{assert.equal(qwenEndpoint(env.QWEN_BASE_URL),env.QWEN_BASE_URL+'/chat/completions');for(const url of ['http://dashscope.aliyuncs.com/compatible-mode/v1','https://evil.test/compatible-mode/v1','https://dashscope.aliyuncs.com.evil.test/compatible-mode/v1','https://user:pass@dashscope.aliyuncs.com/compatible-mode/v1','https://dashscope.aliyuncs.com/compatible-mode/v1?key=secret'])assert.equal(qwenEndpoint(url),null)});
test('assets are served with CSP; private source is inaccessible',async()=>{const w=createWorker({assets:{'/index.html':{body:'<h1>Test</h1>',type:'text/html'}}});const r=await w.fetch(new Request('https://example.test/'));assert.equal(r.status,200);assert(r.headers.get('content-security-policy').includes("connect-src 'self'"));assert.equal((await w.fetch(new Request('https://example.test/worker/index.mjs'))).status,404)});

test('JSON null or an array is rejected without calling upstream',async()=>{
 let calls=0;const w=createWorker({upstreamFetch:async()=>{calls++;return completion()}});
 for(const data of [null,[],42])assert.equal((await w.fetch(request(data),env)).status,400);
 assert.equal(calls,0);
});
test('provider budget prevents repeated requests before upstream',async()=>{
 let calls=0;
 const w=createWorker({upstreamFetch:async()=>{calls++;return completion()}});
 for(let i=0;i<3;i++)assert.equal((await w.fetch(request(body),env)).status,200);
 assert.equal((await w.fetch(request(body),env)).status,429);
 assert.equal(calls,9);
});
test('concurrent evaluation is rejected before a second provider dispatch',async()=>{
 let release;const gate=new Promise(resolve=>{release=resolve});let began;const started=new Promise(resolve=>{began=resolve});
 let calls=0;const w=createWorker({upstreamFetch:async()=>{calls++;began();await gate;return completion()}});
 const first=w.fetch(request({...body,providers:['deepseek']}),env);
 await started;
 try{assert.equal((await w.fetch(request({...body,providers:['deepseek']}),env)).status,429);assert.equal(calls,1)}
 finally{release();await first}
});
