import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/index.mjs';
const response=()=>({code:200,body:null,setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}});
test('Vercel rewrite query routes bootstrap and report correctly',async()=>{for(const route of ['bootstrap','report']){const res=response();await handler({url:`/api?route=${route}`,method:'GET',headers:{}},res);assert.equal(res.code,200);assert.ok(route==='bootstrap'?res.body.documents.length===4:res.body.scenarios.length===9);}});
test('rewritten chat still requires POST and rejects cross-origin writes',async()=>{const res=response();await handler({url:'/api?route=chat',method:'GET',headers:{}},res);assert.equal(res.code,405);const other=response();await handler({url:'/api?route=chat',method:'POST',headers:{origin:'https://other.invalid',host:'focus-agent-team.vercel.app','content-type':'application/json'},body:{action:{type:'reset'}}},other);assert.equal(other.code,403);});
