import { getDocument, documentText } from './documents.mjs';
export const publicQuestion = category => ({ consultation: 'Как устроены индивидуальные консультации и как подать запрос?', equipment: 'Какое оборудование нужно для курса?', schedule: 'Какое расписание и формат курса?', price: 'Сколько стоит курс и как оплатить?', program: 'Расскажи о программе курса.' })[category] || 'Расскажи о программе курса.';
export function categoryOf(text) {
  if (/консультац|запрос|дополнени|договор/i.test(text)) return 'consultation';
  if (/камер|оборудован|свет|смартфон/i.test(text)) return 'equipment';
  if (/расписан|врем|сред|запис|формат/i.test(text)) return 'schedule';
  if (/цен|стоим|оплат|скид|рассроч/i.test(text)) return 'price';
  return 'program';
}
export function publicContext(category, full=false) {
  const doc = getDocument('public');
  if (full) return documentText(doc);
  const ids = {consultation:['П3','П4'],equipment:['П2'],schedule:['П1','П2'],price:['П1','П5'],program:['П1','П2','П3','П6']}[category];
  return documentText({...doc,sections:doc.sections.filter(([id])=>ids.includes(id))});
}
export function apiReady() {
  return !!process.env.OPENAI_API_KEY && (!process.env.OPENAI_RUNS_UNTIL || Date.now() < Date.parse(process.env.OPENAI_RUNS_UNTIL));
}
export async function publicAnswer(category, full=false) {
  if (!apiReady()) throw new Error('Вызовы OpenAI сейчас недоступны: проверьте серверный ключ и срок доступа.');
  // Deliberate privacy boundary: raw user text, history and private documents NEVER enter this request.
  const input = `Открытый вопрос: ${publicQuestion(category)}\n\n${publicContext(category,full)}`;
  const started = performance.now();
  let response;
  try {
    response = await fetch('https://api.openai.com/v1/responses', {
      method:'POST', headers:{'Content-Type':'application/json',Authorization:`Bearer ${process.env.OPENAI_API_KEY}`},
      body:JSON.stringify({model:process.env.OPENAI_MODEL || 'gpt-6-luna',store:false,
        instructions:'Ты общий консультант учебной школы «Фокус». Ответь по открытой карточке на русском, до 100 слов. Обязательно укажи ссылки на пункты в виде [П3]. Не делай вывод о личном договоре клиента. Не обещай бронирование и отправку. Не выдумывай факты.',
        input,reasoning:{effort:'low'},max_output_tokens:700,text:{verbosity:'low'}}),
      signal:AbortSignal.timeout(45000),
    });
  } catch { throw new Error('Не удалось получить ответ OpenAI. Попробуйте ещё раз. Личные документы не передавались.'); }
  const data = await response.json();
  if (!response.ok) throw new Error(`OpenAI недоступен (HTTP ${response.status}). Личные документы не передавались.`);
  const text = data.output?.flatMap(x=>x.content||[]).filter(x=>x.type==='output_text').map(x=>x.text).join('\n');
  if (!text || data.status !== 'completed') throw new Error('OpenAI не завершил ответ. Повторите запрос.');
  return {text,model:data.model || process.env.OPENAI_MODEL || 'gpt-6-luna',ms:Math.round(performance.now()-started),usage:data.usage || null,category,context:full?'full':'selected',input};
}
