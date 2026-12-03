const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state,token,documents=[],report,busy=false,draftEdit=null;
const statusNames={positive:'Включены 2 × 30 минут',negative:'Не включены',insufficient:'Недостаточно данных',unavailable:'Qwen не подключена',timeout:'Обработчик не ответил'};
function error(text){$('#error').textContent=text;$('#error').hidden=!text;}
async function request(path,data){const r=await fetch(path,{method:data?'POST':'GET',headers:data?{'Content-Type':'application/json'}:{},body:data?JSON.stringify(data):undefined});const d=await r.json();if(!r.ok)throw new Error(d.error||'Ошибка сервера');return d;}
function setBusy(value){busy=value;document.querySelectorAll('#view-chat button,#view-chat select,#view-chat input').forEach(e=>e.disabled=value);$('#busy-note').textContent=value?'Помощники обрабатывают поручение…':'Договор проверяется только после вашего согласия.';$('#send').textContent=value?'Обработка…':'Отправить';if(!value&&state)$('#addendum').disabled=state.profile!=='plus';}
async function act(action){if(busy)return;setBusy(true);error('');try{const d=await request('/api/chat',{token,action});state=d.state;token=d.token;render();}catch(e){error(e.message);}finally{setBusy(false);}}
function turnHtml(t){const client=t.role==='Клиент';return `<article class="turn ${client?'client':''}"><p class="turn-meta">${esc(t.role)}</p><div class="bubble">${esc(t.text)}</div></article>`;}
function traceHtml(trace){return trace.map(t=>`<div class="trace-item"><strong>${esc(t.role)}</strong><p>${esc(t.handler)}</p><p>Источники: ${esc(t.sources.join(', ')||'не требуются')}</p><p>Поля: ${esc(t.fields.join(', '))}</p><p>${esc(t.note)}</p></div>`).join('');}
function render(){
 $('#dialog').innerHTML=state.turns.length?state.turns.map(turnHtml).join(''):'<div class="welcome"><span class="welcome-mark" aria-hidden="true">✦</span><h3>Здравствуйте! Чем помочь?</h3><p>Расскажу о курсе, помогу проверить учебный договор и подготовить обращение. Весь путь — в одном диалоге.</p><p class="welcome-note">Начните с готового вопроса ниже или напишите свой.</p></div>';
 $('#dialog').scrollTop=$('#dialog').scrollHeight;
 $('#profile').value=state.profile;$('#addendum').checked=state.profile==='plus'&&state.addendum;$('#mode').value=state.mode;
 $('#addendum').disabled=state.profile!=='plus';
 $('#mode-note').textContent=state.mode==='normal'?'Qwen не подключена. Проверка личного договора остановится. Общие вопросы работают через OpenAI.':'Это тестовый ответ заглушки, а не вывод локальной модели. Комплект документов должен соответствовать выбранному исходу.';
 $('#consent').hidden=state.awaiting!=='consent';
 $('#consent-scope').textContent='Выбранные документы: '+(state.scope.map(id=>documents.find(d=>d.id===id)?.title||id).join(', ')||'нет документов')+'.';
 $('#draft-panel').hidden=!state.draft;
 if(draftEdit&&draftEdit.base!==state.draft)draftEdit=null;
 if(state.draft){$('#draft').value=draftEdit?.text??state.draft;$('#draft-status').textContent=draftEdit?'Изменён · подтвердите заново':state.confirmed?'Подтверждён клиентом':'Проверьте перед подтверждением';}
 $('#memory').innerHTML=[['Тема',state.topic],['Документы',state.scope.map(id=>documents.find(d=>d.id===id)?.title||id).join(', ')||'Не выбраны'],['Согласие',state.consent?'Получено':state.awaiting==='consent'?'Ожидается':'Не получено'],['Вывод',statusNames[state.conclusion?.status]||'Ещё не проверен'],['Поручение',state.pending?'Подготовить запрос после проверки':state.draft?(state.confirmed?'Текст подтверждён':'Проверить черновик'):'Не задано']].map(([a,b])=>`<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('');
 $('#trace').innerHTML=traceHtml(state.trace)||'<p class="muted">Маршрут появится после сообщения.</p>';
 $('#copy-status').textContent='';
}
function changeTab(tab){document.querySelectorAll('[data-tab]').forEach(b=>b.toggleAttribute('aria-current',b.dataset.tab===tab));document.querySelectorAll('.view').forEach(v=>v.hidden=v.id!==`view-${tab}`);if(tab==='scenarios'||tab==='context')loadReport();}
async function loadReport(){try{report ||= await request('/api/report');renderReport();}catch(e){error(e.message);}}
function renderReport(){
 $('#scenario-cards').innerHTML=report.scenarios.map((s,i)=>`<article class="panel scenario-card"><span class="tag">${esc(s.badge)}</span><h3>${esc(s.title)}</h3><p>${esc(s.description)}</p><button class="secondary" data-scenario="${i}">Посмотреть диалог</button></article>`).join('');
 const b=report.benchmark;
 if(!b){$('#benchmark').innerHTML='<div class="panel prose"><h3>Замер ещё не выполнен</h3><p>Здесь появятся фактические ответы, время и токены OpenAI.</p></div>';return;}
 const [full,selected]=b.runs;
 $('#benchmark').innerHTML=`<div class="benchmark-question">${esc(b.question)}</div><div class="benchmark-grid">${b.runs.map(r=>`<article class="panel benchmark-card"><span class="tag">Реальный вызов OpenAI</span><h3>${r.context==='full'?'Полная открытая карточка':'Только нужные пункты'}</h3><p class="muted">${esc(r.model)} · ${esc(b.date)}</p><div class="metrics"><div class="metric"><strong>${r.usage?.input_tokens??'—'}</strong><span>входных токенов</span></div><div class="metric"><strong>${(r.ms/1000).toFixed(2)} с</strong><span>время запроса</span></div><div class="metric"><strong>${r.usage?.output_tokens??'—'}</strong><span>выходных токенов</span></div></div><div class="benchmark-answer">${esc(r.text)}</div><details><summary>Переданный открытый контекст</summary><pre>${esc(r.input)}</pre></details></article>`).join('')}</div><div class="panel prose"><h3>${b.inputReductionPercent}% меньше входных токенов</h3><p>${esc(b.assessment)}</p><p>Это два одиночных замера; время зависит от нагрузки и не доказывает устойчивого ускорения. Оба ответа сохранены полностью. Время включает сетевой запрос, токены возвращены сервисом.</p></div>`;
}
function renderDocuments(){$('#documents').innerHTML=documents.map(d=>`<article class="panel document"><span class="tag ${d.kind==='private'?'purple':''}">${d.kind==='public'?'Открытый источник':'Вымышленный личный документ'}</span><h3>${esc(d.title)}</h3><p class="doc-meta">Версия от ${esc(d.version)}</p>${d.sections.map(([id,text])=>`<div class="doc-section" id="doc-${esc(id)}"><strong>${esc(id)}</strong><p>${esc(text)}</p></div>`).join('')}</article>`).join('');}
document.addEventListener('click',e=>{
 const tab=e.target.closest('[data-tab]');if(tab)changeTab(tab.dataset.tab);
 const suggestion=e.target.closest('[data-message]');if(suggestion)act({type:'message',text:suggestion.dataset.message});
 const scenario=e.target.closest('[data-scenario]');if(scenario){const s=report.scenarios[Number(scenario.dataset.scenario)];$('#scenario-detail').hidden=false;$('#scenario-detail').innerHTML=`<span class="tag">Сохранённая проверка · ${esc(s.badge)}</span><h2>${esc(s.title)}</h2><p class="muted">${esc(s.note)}</p><div class="dialog">${s.turns.map(turnHtml).join('')}</div><h3>Последовательность ролей и вызовов</h3>${traceHtml(s.trace)}<button class="primary" id="try-scenario">Попробовать в диалоге</button>`;$('#try-scenario').onclick=async()=>{await act({type:'reset'});await act({type:'configure',...s.config});changeTab('chat');await act({type:'message',text:s.prompt});};$('#scenario-detail').scrollIntoView({behavior:'instant',block:'start'});}
});
$('#composer').onsubmit=async e=>{e.preventDefault();const text=$('#message').value.trim();if(!text||busy)return;await act({type:'message',text});if(!$('#error').textContent)$('#message').value='';};
$('#reset').onclick=()=>act({type:'reset'});
for(const id of ['profile','addendum','mode'])$('#'+id).onchange=()=>act({type:'configure',profile:$('#profile').value,addendum:$('#addendum').checked,mode:$('#mode').value});
$('#allow').onclick=()=>act({type:'consent',allow:true});$('#deny').onclick=()=>act({type:'consent',allow:false});
$('#confirm').onclick=()=>act({type:'confirm',text:$('#draft').value});
$('#copy').onclick=async()=>{try{await navigator.clipboard.writeText($('#draft').value);$('#copy-status').textContent='Текст скопирован.';}catch{$('#draft').focus();$('#draft').select();$('#copy-status').textContent='Выделенный текст можно скопировать вручную.';}};
try{const d=await request('/api/bootstrap');state=d.state;token=d.token;documents=d.documents;$('#connection').textContent=d.canRun?'OpenAI подключён':'OpenAI недоступен';$('#connection').classList.toggle('off',!d.canRun);render();renderDocuments();}catch(e){error('Не удалось загрузить приложение: '+e.message);}

$('#draft').oninput=()=>{draftEdit={base:state.draft,text:$('#draft').value};$('#draft-status').textContent='Изменён · подтвердите заново';};
