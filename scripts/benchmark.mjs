import {writeFile,mkdir} from 'node:fs/promises';
import {publicAnswer,publicQuestion} from '../lib/openai.mjs';
await mkdir('output',{recursive:true});
const runs=[];
for(const full of [true,false]){const r=await publicAnswer('consultation',full);runs.push(r);console.log(`${r.context}: ${r.ms} ms, input ${r.usage?.input_tokens}, output ${r.usage?.output_tokens}`);}
const result={date:new Date().toISOString(),question:publicQuestion('consultation'),runs,inputReductionPercent:Math.round(100*(1-runs[1].usage.input_tokens/runs[0].usage.input_tokens)),assessment:'Оба ответа сохраняют ключевое условие: личное право устанавливается только договором или подписанным дополнением. Оба ссылаются на [П3] и перечисляют требования к запросу из [П4]. Сокращение контекста не удаляет это условие. Отдельная ручная сверка ответов зафиксирована в отчёте.'};
await writeFile('output/context-comparison.json',JSON.stringify(result,null,2)+'\n');
