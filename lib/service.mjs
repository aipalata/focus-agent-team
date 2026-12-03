import { createHmac, timingSafeEqual } from 'node:crypto';
import { initialState, step } from './engine.mjs';
import { documents } from './documents.mjs';
import { apiReady } from './openai.mjs';
import { readFile } from 'node:fs/promises';
const secret=process.env.SESSION_SECRET || process.env.OPENAI_API_KEY || 'local-offline-learning-only';
export function seal(state) {
  const body=Buffer.from(JSON.stringify({state,expires:Date.now()+4*60*60*1000})).toString('base64url');
  return `${body}.${createHmac('sha256',secret).update(body).digest('base64url')}`;
}
export function unseal(token) {
  if(!token)return initialState();
  if(typeof token!=='string'||token.length>120000)throw new Error('Сессия повреждена. Начните новый диалог.');
  const [body,signature]=token.split('.');
  const expected=createHmac('sha256',secret).update(body).digest('base64url');
  if(!signature||signature.length!==expected.length||!timingSafeEqual(Buffer.from(signature),Buffer.from(expected)))throw new Error('Сессия недействительна. Начните новый диалог.');
  const data=JSON.parse(Buffer.from(body,'base64url').toString());
  if(data.expires<Date.now())throw new Error('Сессия истекла. Начните новый диалог.');
  return data.state;
}
const buckets=new Map();
export function takeRate(ip) {
  const now=Date.now(); let b=buckets.get(ip);
  if(!b||now-b.start>60000){b={start:now,count:0};buckets.set(ip,b);}
  if(buckets.size>5000) for(const [key,value] of buckets)if(now-value.start>60000)buckets.delete(key);
  return ++b.count<=20;
}
export async function dispatch(path,body) {
  if(path==='/api/bootstrap')return {state:initialState(),token:seal(initialState()),documents,canRun:apiReady(),model:process.env.OPENAI_MODEL||'gpt-6-luna'};
  if(path==='/api/chat') {
    const action=body.action;
    if(!action||!['message','configure','consent','confirm','reset'].includes(action.type))throw new Error('Неизвестное действие.');
    const state=action.type==='reset'?initialState():await step(unseal(body.token),action);
    // Bound signed memory size. Conclusions, consent, topic and unfinished task remain explicit.
    state.turns=state.turns.slice(-30);
    return {state,token:seal(state)};
  }
  if(path==='/api/report') {
    let benchmark=null,scenarios=[];
    try{benchmark=JSON.parse(await readFile(new URL('../output/context-comparison.json',import.meta.url)));}catch{}
    try{scenarios=JSON.parse(await readFile(new URL('../output/scenarios.json',import.meta.url)));}catch{}
    return {benchmark,scenarios};
  }
  throw new Error('Маршрут не найден.');
}
