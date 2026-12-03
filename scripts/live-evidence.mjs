import {initialState,step} from '../lib/engine.mjs';
import {publicAnswer} from '../lib/openai.mjs';
import {writeFile} from 'node:fs/promises';
const calls=[];
let s=await step(initialState(),{type:'configure',mode:'positive'});
const trace=[];
for(const action of [{type:'message',text:'Сколько стоит курс и включены ли у меня консультации? Если да, составь запрос.'},{type:'consent',allow:true}]){
  s=await step(s,action,async category=>{const r=await publicAnswer(category);calls.push(r);return r;});trace.push(...s.trace);
}
await writeFile('output/live-mixed-dialog.json',JSON.stringify({date:new Date().toISOString(),note:'Общий консультант: реальный вызов OpenAI. Специалист по договору: тестовый ответ заглушки. Помощник: локальный шаблон.',turns:s.turns,trace,calls,final:{conclusion:s.conclusion,draft:s.draft}},null,2)+'\n');
console.log(`Сохранён смешанный диалог: ${calls.length} реальный вызов OpenAI, ${calls[0].usage.input_tokens} входных токенов. Закрытая ветка — тестовая.`);
