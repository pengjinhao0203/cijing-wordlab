/* ============================================================
   词径 · 智能背词系统 — 应用逻辑
   状态持久化 / 分诊学习 / SRS调度 / 五级检测 / 看板 / 考场模拟
   ============================================================ */

(function(){
'use strict';

const { WORDS, READINGS, CATEGORY_META, INTERVALS } = window.WORD_DATA;
const FULL_WORDS = window.FULL_WORDS || [];
const DAY = 86400000;
const STORE_KEY = 'cijing_state_v1';

/* 词库合并：
   WORDS        = 38 个精编词（五类分诊，深度信息）
   FULL_WORDS   = 3848 个高考词（轻量：单词+音标+释义+词频等级）
   customWords  = 用户导入的词（存 localStorage）
   合并规则：精编词优先（保留深度），全量词补充，自定义词单独标记 */
let customWords = [];
try{ customWords = JSON.parse(localStorage.getItem('cijing_custom_words_v1')||'[]'); }catch(e){ customWords=[]; }

const ALL_WORDS = (function(){
  const map = new Map();
  FULL_WORDS.forEach(w=> map.set(w.id, Object.assign({}, w)));
  // 精编词用其原始id（n01等），并标记premium
  WORDS.forEach(w=> map.set(w.id, Object.assign({level:'core',premium:true}, w, {id:w.id})));
  // 自定义词
  customWords.forEach(w=> map.set(w.id, w));
  return Array.from(map.values());
})();

/* 按 id 取词（含全量与自定义） */
function getAnyWord(id){
  return ALL_WORDS.find(w=>w.id===id) || getWord(id);
}

/* ---------------- 工具 ---------------- */
const $  = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => Array.from(r.querySelectorAll(s));
const todayKey = () => new Date().toISOString().slice(0,10);
const fmtDate = ts => new Date(ts).toLocaleDateString('zh-CN',{month:'numeric',day:'numeric'});
function esc(s){ return String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function shuffle(a){ const b=a.slice(); for(let i=b.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [b[i],b[j]]=[b[j],b[i]]; } return b; }

/* ---------------- 发音（SpeechSynthesis） ---------------- */
let speechVoice = null;
let speechRate = 0.9;
function pickVoice(){
  if(!('speechSynthesis' in window)) return null;
  const voices = speechSynthesis.getVoices();
  // 优先美音，其次任何英语语音
  return voices.find(v=>/en-US/i.test(v.lang)) || voices.find(v=>/^en/i.test(v.lang)) || voices[0] || null;
}
if('speechSynthesis' in window){
  speechSynthesis.onvoiceschanged = ()=>{ speechVoice = pickVoice(); };
  speechVoice = pickVoice();
}
function speak(text, btn){
  if(!('speechSynthesis' in window)){ toast('当前浏览器不支持语音朗读'); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US';
  u.rate = speechRate;
  u.pitch = 1;
  if(speechVoice) u.voice = speechVoice;
  if(btn){
    btn.classList.add('playing');
    u.onend = ()=>btn.classList.remove('playing');
    u.onerror = ()=>btn.classList.remove('playing');
  }
  speechSynthesis.speak(u);
}
/* 生成发音按钮 HTML */
function speakBtnHTML(word, extra){
  return `<button class="speak-btn ${extra||''}" data-speak="${esc(word)}" title="朗读">🔊</button>`;
}

/* ---------------- 状态 ---------------- */
function defaultWordState(){
  return {
    seen:false, learned:false, streak:0, intervalIdx:0,
    due:Date.now(), lastReview:null, errorCount:0,
    mastery:{ formR:0, formP:0, meaningR:0, meaningP:0, useR:0, useP:0 }
  };
}
function loadState(){
  try{
    const raw = localStorage.getItem(STORE_KEY);
    if(raw){ const s = JSON.parse(raw); return normalize(s); }
  }catch(e){ console.warn('读取状态失败', e); }
  return normalize(freshState());
}
function freshState(){
  return { words:{}, daily:{}, errors:[], streak:0, lastActive:null, examHistory:[] };
}
function normalize(s){
  s.words = s.words || {};
  s.daily = s.daily || {};
  s.errors = s.errors || [];
  s.examHistory = s.examHistory || [];
  ALL_WORDS.forEach(w=>{
    if(!s.words[w.id]) s.words[w.id] = defaultWordState();
    else{
      const d = defaultWordState();
      s.words[w.id] = Object.assign(d, s.words[w.id]);
      s.words[w.id].mastery = Object.assign(d.mastery, s.words[w.id].mastery||{});
    }
  });
  return s;
}
let state = loadState();
function save(){ try{ localStorage.setItem(STORE_KEY, JSON.stringify(state)); }catch(e){ console.warn('保存失败',e); } }

function ws(id){ return state.words[id]; }
function getWord(id){ return WORDS.find(w=>w.id===id); }

/* 到期词：due <= now 且已见过（覆盖全量词库） */
function dueWords(){
  const now = Date.now();
  return ALL_WORDS.filter(w=>{ const s=ws(w.id); return s && s.seen && s.due<=now; });
}
/* 今日推荐新词：精编词 + 用户导入词（避免全量词让今日任务爆炸） */
function newWords(){
  return ALL_WORDS.filter(w=>(w.premium||w.custom) && !ws(w.id).seen);
}

/* 更新连续天数 */
function touchDay(){
  const t = todayKey();
  if(state.lastActive === t) return;
  const y = new Date(Date.now()-DAY).toISOString().slice(0,10);
  state.streak = (state.lastActive===y) ? state.streak+1 : 1;
  state.lastActive = t;
  if(!state.daily[t]) state.daily[t] = {reviews:0, newWords:0, correct:0, total:0};
  save();
}
function todayRec(){
  const t = todayKey();
  if(!state.daily[t]) state.daily[t] = {reviews:0, newWords:0, correct:0, total:0};
  return state.daily[t];
}

/* ---------------- Toast ---------------- */
let toastTimer;
function toast(msg){
  const el = $('#toast');
  el.textContent = msg; el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>el.hidden=true, 1800);
}

/* ---------------- 导航 ---------------- */
function switchView(view){
  $$('.view').forEach(v=>v.classList.remove('active'));
  $('#view-'+view).classList.add('active');
  $$('.tab').forEach(t=>t.classList.toggle('active', t.dataset.view===view));
  $('#main').scrollTop = 0;
  window.scrollTo(0,0);
  if(view==='today') renderToday();
  if(view==='triage') renderTriage();
  if(view==='library') renderLibrary();
  if(view==='review') renderReview();
  if(view==='dashboard') renderDashboard();
}

/* ---------------- Sheet ---------------- */
function openSheet(title){ $('#sheetTitle').textContent=title; $('#sheetMask').hidden=false; $('#sheet').hidden=false; document.body.style.overflow='hidden'; }
function closeSheet(){ $('#sheetMask').hidden=true; $('#sheet').hidden=true; document.body.style.overflow=''; }
function setSheetProgress(txt){ $('#sheetProgress').textContent=txt; }

/* ============================================================
   今日页
   ============================================================ */
function renderToday(){
  touchDay();
  const due = dueWords().length, fresh = newWords().length;
  const mastered = WORDS.filter(w=>ws(w.id).streak>=3).length;
  const rec = todayRec();
  const done = rec.reviews + rec.newWords;
  const total = due + fresh;
  const pct = total ? Math.min(1, done/(done+total)) : (done>0?1:0);

  $('#greetingTitle').textContent = done>0 ? '继续保持，漏洞在缩小' : '今天也来补漏洞';
  $('#todayDate').textContent = new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'short'});
  $('#streakNum').textContent = state.streak;
  $('#todayDone').textContent = done;
  $('#todayTotal').textContent = done+total;
  $('#dueCount').textContent = due;
  $('#newCount').textContent = fresh;
  $('#masteredCount').textContent = mastered;
  const ring = $('#todayRing');
  ring.style.strokeDashoffset = 327 - 327*pct;
  $('#todayHint').textContent = total===0
    ? '今日任务已完成，可以再做一次考场模拟巩固。'
    : `还有 ${due} 词待复习、${fresh} 新词待学，按流程走一遍。`;

  const flows = [
    {t:'早上', b:'新词学习 10–15 个', s:'读词 → 读例句 → 造句 → 入 SRS', d:'15 min', done: rec.newWords>=10},
    {t:'午休前', b:'新词快速检索', s:'看英文想中文，标记错的', d:'5 min', done: rec.reviews>0},
    {t:'晚上', b:'SRS 复测', s:'今日 + 过去几天的词', d:'15–20 min', done: rec.reviews>=10},
    {t:'睡前', b:'错题词回顾', s:'只看错词，关键词法重新编码', d:'5 min', done: false}
  ];
  $('#flowList').innerHTML = flows.map(f=>`
    <div class="flow-item ${f.done?'done':''}">
      <span class="flow-time">${f.t}</span>
      <div class="flow-body"><b>${f.b}</b><span>${f.s}</span></div>
      <span class="flow-dur">${f.d}</span>
    </div>`).join('');
}

/* ============================================================
   分诊学习
   ============================================================ */
function renderTriage(){
  const el = $('#triageList');
  el.innerHTML = Object.entries(CATEGORY_META).map(([key,m])=>{
    const list = WORDS.filter(w=>w.category===key);
    const learned = list.filter(w=>ws(w.id).learned).length;
    return `<div class="triage-card" style="--tc:${m.color}" data-cat="${key}">
      <div class="triage-top">
        <div class="tc-name"><span class="tc-dot"></span>${m.name}</div>
        <span class="tc-count">${learned}/${list.length} 已学</span>
      </div>
      <div class="triage-desc">${m.desc}</div>
      <div class="triage-path"><b>路径 ›</b> ${pathBrief(key)}</div>
      <div class="triage-go">进入学习 →</div>
    </div>`;
  }).join('');
  $$('.triage-card', el).forEach(c=> c.onclick = ()=>startCategory(c.dataset.cat));
}
function pathBrief(key){
  return {
    new:'关键词法 → 语境句 → 复测',
    morph:'词族聚类 → 词根词缀 → 检测',
    poly:'核心义画面 → 义项网络 → 检测',
    unfamiliar:'熟义/生义对比 → 搭配锁定 → 判定',
    confuse:'区分性特征 → 产出造句 → 间隔辨析'
  }[key];
}

/* ---------- 分类学习流程 ---------- */
let studyQueue=[], studyIdx=0, studyCat='';
function startCategory(cat){
  studyCat = cat;
  const list = WORDS.filter(w=>w.category===cat);
  const unlearned = list.filter(w=>!ws(w.id).learned);
  studyQueue = shuffle(unlearned.length?unlearned:list);
  studyIdx = 0;
  openSheet(CATEGORY_META[cat].name+' · 分诊学习');
  renderStudyStep();
}
function renderStudyStep(){
  if(studyIdx>=studyQueue.length){
    $('#sheetBody').innerHTML = `<div class="done-card">
      <div class="dc-icon">🎉</div>
      <h3>这一轮学完了</h3>
      <p>这些词已按"${CATEGORY_META[studyCat].name}"路径完成首次编码，并放入 SRS 间隔复测。</p>
      <button class="btn btn-primary btn-block" id="studyDone">完成</button>
    </div>`;
    $('#studyDone').onclick = closeSheet;
    setSheetProgress('完成');
    return;
  }
  const w = studyQueue[studyIdx];
  setSheetProgress(`${studyIdx+1} / ${studyQueue.length}`);
  const body = $('#sheetBody');
  body.innerHTML = `
    <div class="path-intro">
      <h3>${CATEGORY_META[studyCat].name} · 针对性路径</h3>
      <p>${pathBrief(studyCat)}</p>
    </div>
    <div class="study-word-card">${wordCardHTML(w)}</div>
    <div class="step-nav">
      <button class="btn btn-ghost" id="studySkip">跳过</button>
      <button class="btn btn-primary" id="studyNext">学会了，下一个</button>
    </div>`;
  $('#studyNext').onclick = ()=>{
    const s = ws(w.id);
    s.seen = true; s.learned = true; s.due = Date.now()+DAY; s.streak = 1; s.intervalIdx = 1;
    s.mastery.meaningR = Math.max(s.mastery.meaningR, 40);
    s.mastery.formR = Math.max(s.mastery.formR, 30);
    todayRec().newWords++;
    save(); studyIdx++; renderStudyStep(); renderToday();
  };
  $('#studySkip').onclick = ()=>{ const s=ws(w.id); s.seen=true; s.due=Date.now(); save(); studyIdx++; renderStudyStep(); };
}
function wordCardHTML(w){
  let html = `<div class="swc-word-row"><span class="swc-word">${esc(w.word)}</span>${speakBtnHTML(w.word)}</div><div class="swc-phon">${esc(w.phonetic)} ${esc(w.pos||'')}</div>`;
  html += `<div class="swc-label">核心</div><div class="swc-sense"><span class="s-mean">${esc(w.core)}</span></div>`;

  if(w.category==='new'){
    html += `<div class="swc-label">关键词法（首次编码加速器）</div><div class="swc-sense"><span class="s-mean">${esc(w.keyword||'—')}</span></div>`;
    html += `<div class="swc-label">语境句（至少在一个完整句子中见过）</div>`;
  }
  if(w.category==='morph' && w.roots){
    html += `<div class="swc-label">词根词缀拆解</div><div class="swc-root">`;
    w.roots.forEach(r=> html += `<span class="root-pill"><b>${esc(r.part)}</b> ${esc(r.meaning)}</span>`);
    html += `</div>`;
  }
  if(w.category==='poly' && w.rootImage){
    html += `<div class="swc-label">核心义画面 → 语义网络</div><div class="swc-sense"><span class="s-mean">${esc(w.rootImage)}</span></div>`;
  }

  html += `<div class="swc-label">${w.category==='confuse'?'对比辨析':'义项与例句'}</div>`;
  (w.senses||[]).forEach(s=>{
    html += `<div class="swc-sense">
      <span class="s-mean">${esc(s.meaning)}</span>
      ${s.example?`<div class="s-ex">${esc(s.example)}</div>`:''}
      ${s.exampleCn?`<div class="s-excn">${esc(s.exampleCn)}</div>`:''}
      ${s.link?`<div class="s-link">↳ ${esc(s.link)}</div>`:''}
    </div>`;
  });

  if(w.category==='morph' && w.family){
    html += `<div class="swc-label">词族聚类（大词族学习效果更好）</div><div class="family-grid">`;
    w.family.forEach(f=> html += `<div class="family-item"><b>${esc(f.word)}</b><span>${esc(f.meaning)}</span></div>`);
    html += `</div>`;
  }
  if(w.category==='confuse' && w.confuseWith){
    html += `<div class="swc-label">区分性特征（记忆锚点）</div>`;
    w.confuseWith.forEach(c=> html += `<div class="confuse-box"><div class="cb-word">${esc(c.word)}</div><div class="cb-mean">${esc(c.meaning)}</div><div class="cb-anchor">${esc(c.anchor)}</div></div>`);
  }
  if(w.examTip) html += `<div class="swc-label">高考判定提示</div><div class="swc-sense"><span class="s-mean">${esc(w.examTip)}</span></div>`;
  if(w.collocations){
    html += `<div class="swc-label">搭配</div><div>${w.collocations.map(c=>`<span class="swc-chip">${esc(c)}</span>`).join('')}</div>`;
  }
  if(w.tip) html += `<div class="swc-label">提示</div><div class="swc-sense" style="font-size:12px;color:var(--text-2)">${esc(w.tip)}</div>`;
  return html;
}

/* ============================================================
   词库（全量 3848 + 精编 38 + 自定义）
   ============================================================ */
let libFilter = 'all';       // 类别筛选（精编五类）
let libLevel = 'all';        // 词频等级筛选
let libPage = 0;
const LIB_PAGE_SIZE = 50;
const LEVEL_INFO = {
  core:    {name:'核心高频', cls:'level-core'},
  mid:     {name:'中频',     cls:'level-mid'},
  basic:   {name:'基础进阶', cls:'level-basic'},
  premium: {name:'精编',     cls:'level-premium'},
  custom:  {name:'我导入',   cls:'level-custom'}
};
function renderLibrary(){
  const learned = ALL_WORDS.filter(w=>ws(w.id).learned).length;
  $('#libCount').textContent = `共 ${ALL_WORDS.length} 词 · 已学 ${learned}`;
  // 类别筛选（仅精编词的五类）
  const filters = [['all','全部类别'],...Object.entries(CATEGORY_META).map(([k,m])=>[k,m.name])];
  const fc = $('#libFilters');
  fc.innerHTML = filters.map(([k,n])=>`<button class="chip ${libFilter===k?'active':''}" data-f="${k}">${n}</button>`).join('');
  $$('.chip',fc).forEach(c=>c.onclick=()=>{ libFilter=c.dataset.f; libPage=0; renderLibrary(); });
  // 词频等级筛选
  $$('#libLevelFilters .chip').forEach(c=>c.onclick=()=>{
    libLevel=c.dataset.lv; libPage=0;
    $$('#libLevelFilters .chip').forEach(x=>x.classList.toggle('active',x===c));
    drawWordList();
  });
  drawWordList();
}
function filteredWords(){
  const q = ($('#libSearch').value||'').trim().toLowerCase();
  return ALL_WORDS.filter(w=>{
    // 搜索时跨全部词库（忽略等级/类别筛选，避免搜不到）
    if(q){
      return w.word.toLowerCase().includes(q) || (w.core||'').includes(q) || (w.phonetic||'').includes(q);
    }
    // 词频等级筛选
    if(libLevel!=='all'){
      if(libLevel==='premium'){ if(!w.premium) return false; }
      else if(libLevel==='custom'){ if(!w.custom) return false; }
      else { if(w.level!==libLevel || w.premium || w.custom) return false; }
    }
    // 类别筛选（精编五类）
    if(libFilter!=='all' && w.category!==libFilter) return false;
    return true;
  });
}
function levelTagHTML(w){
  if(w.custom) return `<span class="level-tag level-custom">导入</span>`;
  if(w.premium) return `<span class="level-tag level-premium">精编</span>`;
  const lv = LEVEL_INFO[w.level];
  return lv ? `<span class="level-tag ${lv.cls}">${w.level==='core'?'高频':w.level==='mid'?'中频':'进阶'}</span>` : '';
}
function drawWordList(){
  const list = filteredWords();
  $('#libResultCount').textContent = `找到 ${list.length} 词`;
  const el = $('#libList');
  const shown = list.slice(0, (libPage+1)*LIB_PAGE_SIZE);
  if(!list.length){ el.innerHTML = `<div class="empty-state"><span class="es-icon">🔍</span>没有找到匹配的单词<br><small>试试导入自己的词表</small></div>`; $('#libLoadMore').hidden=true; return; }
  el.innerHTML = shown.map(w=>{
    return `<div class="word-item" data-id="${w.id}">
      <div class="wi-left">
        <div class="wi-word-row"><span class="wi-word">${esc(w.word)}</span>${speakBtnHTML(w.word)}</div>
        <div class="wi-mean">${esc(w.phonetic||'')} ${esc(w.core||'')}</div>
      </div>
      ${levelTagHTML(w)}
      <span class="wi-arrow">›</span>
    </div>`;
  }).join('');
  $$('.word-item',el).forEach(item=>item.onclick=(e)=>{
    if(e.target.closest('.speak-btn')) return;
    showWordDetail(item.dataset.id);
  });
  const more = $('#libLoadMore');
  more.hidden = shown.length>=list.length;
  more.textContent = `加载更多（已显示 ${shown.length}/${list.length}）`;
}
function showWordDetail(id){
  const w = getAnyWord(id); if(!w) return;
  openSheet('单词详情');
  setSheetProgress('');
  // 精编词用完整卡片，轻量词用精简卡片
  if(w.premium || w.senses){
    $('#sheetBody').innerHTML = `<div class="study-word-card">${wordCardHTML(w)}</div>
      <div class="step-nav"><button class="btn btn-ghost" id="wdSpeak">🔊 朗读单词</button>
      <button class="btn btn-primary" id="wdAdd">加入今日复习</button></div>`;
    $('#wdSpeak').onclick = ()=>speak(w.word);
  }else{
    // 轻量词详情
    $('#sheetBody').innerHTML = `<div class="study-word-card">
      <div class="swc-word-row"><span class="swc-word">${esc(w.word)}</span>${speakBtnHTML(w.word)}</div>
      <div class="swc-phon">${esc(w.phonetic||'')} ${esc(w.pos||'')}</div>
      <div class="swc-label">释义</div>
      <div class="swc-sense"><span class="s-mean">${esc(w.core||'')}</span></div>
      ${levelTagHTML(w)}
      <div class="swc-label" style="margin-top:16px">学习提示</div>
      <div class="swc-sense" style="font-size:12px;color:var(--text-2)">
        这个词来自高考 3500 全量词库。${w.level==='core'?'属核心高频词，建议优先深层加工（造句+语境）。':w.level==='mid'?'属中频词，纳入常规 SRS 复测即可。':'属基础/进阶词，可用关键词法快速编码。'}
      </div>
    </div>
    <div class="step-nav"><button class="btn btn-ghost" id="wdSpeak">🔊 朗读</button>
    <button class="btn btn-primary" id="wdAdd">加入今日复习</button></div>`;
    $('#wdSpeak').onclick = ()=>speak(w.word);
  }
  $('#wdAdd').onclick = ()=>{
    const s = ws(w.id); s.seen=true; s.learned=true; s.due=Date.now(); s.streak=0; s.intervalIdx=0;
    save(); closeSheet(); toast('已加入今日复习队列'); switchView('review');
  };
}

/* ---------------- 自定义词表导入 ---------------- */
function openImportPanel(){
  openSheet('导入词表');
  setSheetProgress('');
  const examCount = (window.EXAM_VOCAB||[]).length;
  const imported = localStorage.getItem('cijing_exam_imported_v1')==='1';
  $('#sheetBody').innerHTML = `
    <div class="import-source-card">
      <div class="isc-head"><span class="isc-ico">📥</span><div><b>从备考计划导入生词</b><span>EricLearning · 试卷生词统计</span></div></div>
      <p>一键导入备考计划里的 <b>${examCount} 个真题生词</b>（含释义、近义词、词形变化），自动写入错题本并加入复习队列。</p>
      <button class="btn btn-primary btn-block" id="importExamBtn">${imported?'✅ 已导入 · 再次同步':'导入 '+examCount+' 个生词到错题本'}</button>
    </div>
    <div class="import-divider"><span>或手动粘贴词表</span></div>
    <div class="import-tip">
      <b>支持格式：</b>每行一个词，可带释义。<br>
      • <b>abandon 抛弃</b>（空格分隔）<br>
      • <b>resilient,有韧性的</b>（逗号分隔）<br>
      • <b>ubiquitous</b>（纯单词也可）<br>
      导入后自动去重，并加入词库"我的导入"分类，可直接加入复习。
    </div>
    <textarea class="import-textarea" id="importText" placeholder="在此粘贴词表，每行一个词…&#10;例如：&#10;abandon 抛弃&#10;resilient 有韧性的&#10;meticulous 一丝不苟的"></textarea>
    <div class="step-nav" style="margin-top:14px">
      <button class="btn btn-ghost" id="importCancel">取消</button>
      <button class="btn btn-primary" id="importConfirm">解析并导入</button>
    </div>
    <div id="importResult"></div>`;
  $('#importCancel').onclick = closeSheet;
  $('#importConfirm').onclick = doImport;
  $('#importExamBtn').onclick = importExamVocab;
}

/* ---------------- 从备考计划导入生词到错题本 ---------------- */
function importExamVocab(){
  const list = window.EXAM_VOCAB || [];
  if(!list.length){ toast('未找到备考计划生词数据'); return; }
  const btn = $('#importExamBtn');
  if(btn){ btn.disabled=true; btn.textContent='导入中…'; }

  // 现有词索引（按小写单词）
  const byWord = new Map();
  ALL_WORDS.forEach(w=> byWord.set(w.word.toLowerCase(), w));

  let newToLib = 0, addedToErrors = 0, skipped = 0;
  const now = Date.now();
  const examIds = [];

  list.forEach(item=>{
    let w = byWord.get(item.word.toLowerCase());
    if(!w){
      // 词库中不存在 → 作为自定义词补充（保留备考计划的释义/近义词/词形）
      w = {
        id: item.id,
        word: item.word,
        phonetic: item.phonetic||'',
        pos: '',
        core: item.core||'',
        category: item.category||'unfamiliar',
        level: 'core',
        custom: true,
        premium: false,
        source: item.source||'备考计划·试卷生词',
        synonyms: item.synonyms||[],
        forms: item.forms||{}
      };
      customWords.push(w);
      byWord.set(item.word.toLowerCase(), w);
      newToLib++;
    }
    examIds.push(w.id);

    // 写入错题本（去重：同一词不重复加）
    const exists = state.errors.some(e=>e.wordId===w.id && e.type==='试卷生词');
    if(!exists){
      state.errors.unshift({
        wordId: w.id,
        time: now,
        type: '试卷生词',
        resolved: false,
        source: '备考计划'
      });
      addedToErrors++;
    } else skipped++;
  });

  // 持久化
  try{ localStorage.setItem('cijing_custom_words_v1', JSON.stringify(customWords)); }catch(e){}
  try{ localStorage.setItem('cijing_exam_imported_v1','1'); }catch(e){}
  try{ localStorage.setItem('cijing_exam_ids_v1', JSON.stringify(examIds)); }catch(e){}
  // 先重建词库并初始化状态，再标记进入复习队列（否则新词尚无 state）
  rebuildAllWords();
  normalize(state);
  examIds.forEach(id=>{
    const st = ws(id);
    if(st){ st.seen=true; st.learned=true; st.due=now; st.streak=0; st.intervalIdx=0; }
  });
  save();

  // 结果反馈
  $('#importResult').innerHTML = `<div class="result-banner ok" style="margin-top:14px">
      ✅ 导入完成：新增 ${newToLib} 个词入库，${addedToErrors} 个生词写入错题本${skipped?'，'+skipped+' 个已存在跳过':''}
    </div>
    <div class="step-nav" style="margin-top:12px">
      <button class="btn btn-ghost" id="examGoErrors">看错题本</button>
      <button class="btn btn-primary" id="examGoReview">开始复习</button>
    </div>`;
  if(btn){ btn.disabled=false; btn.textContent='✅ 已导入 · 再次同步'; }
  $('#examGoErrors').onclick = ()=>{ closeSheet(); switchView('dashboard'); };
  $('#examGoReview').onclick = ()=>{ closeSheet(); switchView('review'); };
  toast(`已导入 ${addedToErrors} 个生词到错题本`);
}
function doImport(){
  const text = ($('#importText').value||'').trim();
  if(!text){ toast('请先粘贴词表内容'); return; }
  const lines = text.split(/\n+/).map(l=>l.trim()).filter(Boolean);
  const existing = new Set(ALL_WORDS.map(w=>w.word.toLowerCase()));
  const added = [];
  lines.forEach(line=>{
    let word='', meaning='';
    // 支持逗号、tab、空格分隔
    const m = line.match(/^([A-Za-z][A-Za-z\-' ]*?)\s*[,，\t:：]\s*(.+)$/);
    if(m){ word=m[1].trim(); meaning=m[2].trim(); }
    else {
      // 空格分隔：第一段是英文，其余是释义
      const sp = line.match(/^([A-Za-z][A-Za-z\-']*)\s+(.+)$/);
      if(sp){ word=sp[1].trim(); meaning=sp[2].trim(); }
      else { word=line; meaning=''; }
    }
    word = word.replace(/\s+/g,' ').trim();
    if(!word || existing.has(word.toLowerCase())) return;
    existing.add(word.toLowerCase());
    added.push({
      id:'c'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),
      word:word,
      phonetic:'',
      pos:'',
      core:meaning,
      category:'custom',
      level:'mid',
      custom:true,
      premium:false
    });
  });
  if(!added.length){
    $('#importResult').innerHTML = `<div class="result-banner no" style="margin-top:14px">没有新增词——可能都已存在或格式无法识别</div>`;
    return;
  }
  customWords = customWords.concat(added);
  try{ localStorage.setItem('cijing_custom_words_v1', JSON.stringify(customWords)); }catch(e){}
  // 重建 ALL_WORDS
  rebuildAllWords();
  normalize(state);
  save();
  $('#importResult').innerHTML = `<div class="result-banner ok" style="margin-top:14px">✅ 成功导入 ${added.length} 个词</div>
    <button class="btn btn-primary btn-block" id="importGoLib" style="margin-top:12px">去词库查看</button>`;
  $('#importGoLib').onclick = ()=>{ closeSheet(); libLevel='custom'; libPage=0; $$('#libLevelFilters .chip').forEach(x=>x.classList.toggle('active',x.dataset.lv==='custom')); switchView('library'); };
  toast(`已导入 ${added.length} 个词`);
}
function rebuildAllWords(){
  const map = new Map();
  FULL_WORDS.forEach(w=> map.set(w.id, w));
  WORDS.forEach(w=> map.set(w.id, Object.assign({level:'core',premium:true}, w)));
  customWords.forEach(w=> map.set(w.id, w));
  ALL_WORDS.length = 0;
  map.forEach(w=>ALL_WORDS.push(w));
}

/* ============================================================
   复习：SRS + 五级检测
   ============================================================ */
let reviewMode = 'all';
let revQueue=[], revIdx=0, revPhase='ask', revResult=null;

function renderReview(){
  const due = dueWords();
  $('#reviewSummary').innerHTML = `
    <div><b>${due.length}</b><span>待复习</span></div>
    <div><b>${WORDS.filter(w=>ws(w.id).streak>=3).length}</b><span>已掌握</span></div>
    <div><b>${state.errors.filter(e=>!e.resolved).length}</b><span>错题待清</span></div>`;
  $$('.mode-tab').forEach(t=>t.classList.toggle('active', t.dataset.mode===reviewMode));
  drawReviewArea();
}
function buildQueue(){
  let list = dueWords();
  if(reviewMode==='middle'||reviewMode==='all') { /* 默认看英说中 */ }
  list = shuffle(list);
  return list;
}
function drawReviewArea(){
  const area = $('#reviewArea');
  if(revPhase==='done'){
    area.innerHTML = `<div class="done-card">
      <div class="dc-icon">✅</div>
      <h3>本轮复习完成</h3>
      <p>答对的词已按间隔拉长复测时间，答错的词明天再来。</p>
      <button class="btn btn-primary btn-block" id="revRestart">再练一轮</button>
    </div>`;
    $('#revRestart').onclick = ()=>{ revQueue=buildQueue(); revIdx=0; revPhase='ask'; revResult=null; drawReviewArea(); renderReview(); };
    return;
  }
  if(!revQueue.length){ revQueue=buildQueue(); revIdx=0; }
  if(revIdx>=revQueue.length){
    area.innerHTML = `<div class="done-card"><div class="dc-icon">✅</div><h3>本轮复习完成</h3><p>今天没有待复习的词了，保持节奏。</p><button class="btn btn-primary btn-block" id="revRestart">再练一轮</button></div>`;
    $('#revRestart').onclick = ()=>{ revQueue=buildQueue(); revIdx=0; revPhase='ask'; drawReviewArea(); };
    return;
  }
  const w = revQueue[revIdx];
  const mode = effectiveMode(w);
  renderQuestion(area, w, mode);
}
function effectiveMode(w){
  if(reviewMode==='all') return 'middle';
  return reviewMode;
}
function renderQuestion(area, w, mode){
  const s = ws(w.id);
  let html = `<div class="review-card">
    <div class="rc-kicker">${modeLabel(mode)} · 第 ${revIdx+1}/${revQueue.length} 题</div>`;
  const speak = speakBtnHTML(w.word);
  if(mode==='middle'){
    html += `<div class="rc-word-row">${speak}<span class="rc-word">${esc(w.word)}</span></div><div class="rc-phon">${esc(w.phonetic)}</div>
      <div class="rc-prompt">看英文，想中文含义 · 点🔊听发音</div>`;
  } else if(mode==='reverse'){
    html += `<div class="rc-word small">${esc(w.core)}</div><div class="rc-prompt">看中文，说出英文单词</div>`;
  } else if(mode==='spell'){
    html += `<div class="rc-word-row">${speak}<span class="rc-word small">${esc(w.word)}</span></div><div class="rc-phon">${esc(w.phonetic)}</div><div class="rc-prompt">拼写这个单词</div>
      <input class="rc-input" id="rcInput" placeholder="请输入英文" autocomplete="off" autocapitalize="off">`;
  } else if(mode==='sentence'){
    html += `<div class="rc-word-row">${speak}<span class="rc-word small">${esc(w.word)}</span></div><div class="rc-prompt">用这个词造一个句子（产出性检测）</div>
      <input class="rc-input" id="rcInput" placeholder="在心里造句，或写下关键词" autocomplete="off">`;
  }
  html += `<div id="answerSlot"></div></div><div id="actionSlot"></div>`;
  area.innerHTML = html;

  if(mode==='spell'||mode==='sentence'){
    $('#actionSlot').innerHTML = `<div class="review-actions">
      <button class="btn btn-ghost" id="revealBtn">显示答案</button>
      <button class="btn btn-primary" id="selfCheck">完成</button>
    </div>`;
    $('#revealBtn').onclick = revealAnswer;
    $('#selfCheck').onclick = ()=>{
      if(mode==='spell'){
        const v = ($('#rcInput').value||'').trim().toLowerCase();
        grade(v===w.word.toLowerCase());
      } else {
        revealAnswer();
        $('#actionSlot').innerHTML = selfGradeBtns();
        bindSelfGrade();
      }
    };
  } else {
    $('#actionSlot').innerHTML = `<div class="review-actions">
      <button class="btn btn-ghost" id="revealBtn">想不起来，看答案</button>
      <button class="btn btn-primary" id="gotItBtn">想起来了</button>
    </div>`;
    $('#revealBtn').onclick = revealAnswer;
    $('#gotItBtn').onclick = ()=>grade(true);
  }
}
function modeLabel(m){ return {middle:'看英说中',reverse:'看中说英',spell:'拼写',sentence:'造句'}[m]||'检索'; }
function revealAnswer(){
  const w = revQueue[revIdx];
  const slot = $('#answerSlot'); if(!slot) return;
  let html = `<div class="rc-answer"><div class="ans-mean">${esc(w.core)}</div>`;
  const s0 = (w.senses||[])[0];
  if(s0 && s0.example) html += `<div class="ans-ex">${esc(s0.example)}</div>`;
  if(s0 && s0.exampleCn) html += `<div class="ans-excn">${esc(s0.exampleCn)}</div>`;
  html += `</div>`;
  slot.innerHTML = html;
  $('#actionSlot').innerHTML = selfGradeBtns();
  bindSelfGrade();
}
function selfGradeBtns(){
  return `<div class="review-actions">
    <button class="btn btn-ghost" id="gradeNo">没想起 / 错</button>
    <button class="btn btn-green" id="gradeYes">想起来了 / 对</button>
  </div>`;
}
function bindSelfGrade(){
  const yes=$('#gradeYes'), no=$('#gradeNo');
  if(yes) yes.onclick=()=>grade(true);
  if(no) no.onclick=()=>grade(false);
}

function grade(ok){
  const w = revQueue[revIdx];
  const s = ws(w.id);
  const now = Date.now();
  s.lastReview = now;
  const rec = todayRec(); rec.reviews++; rec.total++; if(ok) rec.correct++;

  if(ok){
    s.streak = (s.streak||0)+1;
    s.intervalIdx = Math.min(s.streak, INTERVALS.length-1);
    s.due = now + INTERVALS[s.intervalIdx]*DAY;
    bumpMastery(w, 12);
    resolveErrors(w.id);
  }else{
    s.streak = 0; s.intervalIdx = 0;
    s.due = now + DAY;
    s.errorCount = (s.errorCount||0)+1;
    bumpMastery(w, -8);
    state.errors.unshift({wordId:w.id, time:now, type:'检索失败', resolved:false});
  }
  save();
  $('#reviewArea').insertAdjacentHTML('afterbegin',
    `<div class="result-banner ${ok?'ok':'no'}">${ok?'✅ 提取成功 · 下次间隔 '+INTERVALS[s.intervalIdx]+' 天':'❌ 已记录错题 · 明天复测'}</div>`);
  setTimeout(()=>{ revIdx++; revPhase='ask'; drawReviewArea(); renderReview(); }, 700);
}
function bumpMastery(w, delta){
  const m = ws(w.id).mastery;
  const cat = w.category;
  const keys = cat==='morph' ? ['formR','formP'] :
               cat==='poly' ? ['meaningR','meaningP'] :
               cat==='unfamiliar' ? ['meaningR','useR'] :
               cat==='confuse' ? ['meaningP','useP'] : ['meaningR','formR'];
  keys.forEach(k=> m[k] = Math.max(0, Math.min(100, (m[k]||0)+delta)));
}
function resolveErrors(id){
  state.errors.forEach(e=>{ if(e.wordId===id) e.resolved=true; });
}

/* ============================================================
   看板
   ============================================================ */
function renderDashboard(){
  const dims = [
    ['formR','形式-接受'],['formP','形式-产出'],
    ['meaningR','意义-接受'],['meaningP','意义-产出'],
    ['useR','用法-接受'],['useP','用法-产出']
  ];
  const avg = dims.map(([k])=>{
    const vals = WORDS.map(w=>ws(w.id).mastery[k]||0);
    return Math.round(vals.reduce((a,b)=>a+b,0)/vals.length);
  });
  drawRadar(avg, dims);

  const legendColors=['#00e6c0','#00d0ff','#b06cff','#ffb000','#ff4d4d','#00e6c0'];
  $('#radarLegend').innerHTML = dims.map(([k,n],i)=>
    `<div><i style="background:${legendColors[i%legendColors.length]}"></i>${n} <b>${avg[i]}</b></div>`).join('');

  // 五类卡点掌握率
  $('#categoryBars').innerHTML = Object.entries(CATEGORY_META).map(([k,m])=>{
    const list = WORDS.filter(w=>w.category===k);
    const pct = list.length ? Math.round(list.filter(w=>ws(w.id).learned).length/list.length*100) : 0;
    return `<div class="bar-row"><span class="bar-label">${m.name}</span><div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${m.color}"></div></div><span class="bar-val">${pct}%</span></div>`;
  }).join('');

  // 热力图：主题 × 平均掌握度
  const themes = {};
  WORDS.forEach(w=>{
    const m = ws(w.id).mastery;
    const score = Math.round((m.formR+m.formP+m.meaningR+m.meaningP+m.useR+m.useP)/6);
    themes[w.theme] = themes[w.theme]||[]; themes[w.theme].push(score);
  });
  $('#heatmap').innerHTML = Object.entries(themes).map(([t,arr])=>{
    const a = Math.round(arr.reduce((x,y)=>x+y,0)/arr.length);
    const bg = a>=50?'rgba(0,230,192,.12)':a>=25?'rgba(255,176,0,.12)':'rgba(255,77,77,.12)';
    const fg = a>=50?'#00e6c0':a>=25?'#ffb000':'#ff4d4d';
    return `<div class="heat-cell" style="background:${bg};color:${fg}">${t} ${a}</div>`;
  }).join('');

  // 趋势图
  const days=[], vals=[];
  for(let i=6;i>=0;i--){
    const k = new Date(Date.now()-i*DAY).toISOString().slice(0,10);
    days.push(k.slice(5).replace('-','/'));
    vals.push(state.daily[k] ? state.daily[k].reviews : 0);
  }
  drawTrend(days, vals);

  // 错题本
  const errs = state.errors.slice(0,50);
  $('#errorCount').textContent = state.errors.filter(e=>!e.resolved).length+' 条待清';
  $('#errorList').innerHTML = errs.length ? errs.map(e=>{
    const w = getAnyWord(e.wordId); if(!w) return '';
    const m = CATEGORY_META[w.category] || {name:'试卷生词',color:'#ff4d4d'};
    const typeLabel = e.type==='试卷生词' ? '试卷生词' : (e.resolved?'已清':'待清');
    const color = e.type==='试卷生词' ? '#ff4d4d' : m.color;
    return `<div class="error-item"><div><div class="ei-word">${esc(w.word)}</div><div class="ei-meta">${esc(w.core)} · ${fmtDate(e.time)}</div></div><span class="ei-type" style="background:${color}18;color:${color}">${e.resolved?'已清':typeLabel}</span></div>`;
  }).join('') : `<div class="empty-state" style="padding:24px">暂无错题，继续保持</div>`;
}

const HACK={
  grid:'rgba(0,230,192,.12)', axis:'rgba(0,230,192,.14)',
  line:'#00e6c0', fill:'rgba(0,230,192,.18)', label:'#66a99c',
  glow:'rgba(0,230,192,.7)', mono:'monospace'
};
function drawRadar(values, dims){
  const cv = $('#radarChart'); if(!cv) return;
  const ctx = cv.getContext('2d');
  const cx=130, cy=130, R=100, n=values.length;
  ctx.clearRect(0,0,260,260);
  const pt=(i,r)=>{ const a=-Math.PI/2 + i*2*Math.PI/n; return [cx+Math.cos(a)*r, cy+Math.sin(a)*r]; };
  // 网格
  ctx.shadowBlur=0;
  for(let ring=1;ring<=4;ring++){
    ctx.beginPath();
    for(let i=0;i<n;i++){ const [x,y]=pt(i,R*ring/4); i?ctx.lineTo(x,y):ctx.moveTo(x,y); }
    ctx.closePath(); ctx.strokeStyle=HACK.grid; ctx.lineWidth=1; ctx.stroke();
  }
  // 轴
  for(let i=0;i<n;i++){ const [x,y]=pt(i,R); ctx.beginPath(); ctx.moveTo(cx,cy); ctx.lineTo(x,y); ctx.strokeStyle=HACK.axis; ctx.stroke(); }
  // 数据
  ctx.beginPath();
  values.forEach((v,i)=>{ const [x,y]=pt(i,R*v/100); i?ctx.lineTo(x,y):ctx.moveTo(x,y); });
  ctx.closePath();
  ctx.fillStyle=HACK.fill; ctx.fill();
  ctx.strokeStyle=HACK.line; ctx.lineWidth=2; ctx.shadowColor=HACK.glow; ctx.shadowBlur=8; ctx.stroke();
  values.forEach((v,i)=>{ const [x,y]=pt(i,R*v/100); ctx.beginPath(); ctx.arc(x,y,3,0,7); ctx.fillStyle=HACK.line; ctx.fill(); });
  ctx.shadowBlur=0;
  // 标签
  ctx.font='10px '+HACK.mono; ctx.fillStyle=HACK.label; ctx.textAlign='center'; ctx.textBaseline='middle';
  dims.forEach(([k,name],i)=>{ const [x,y]=pt(i,R+16); ctx.fillText(name,x,y); });
}
function drawTrend(days, vals){
  const cv = $('#trendChart'); if(!cv) return;
  const ctx = cv.getContext('2d');
  const W=320,H=140,pad=24;
  ctx.clearRect(0,0,W,H);
  ctx.strokeStyle=HACK.grid; ctx.lineWidth=1; ctx.shadowBlur=0;
  for(let i=0;i<=3;i++){ const y=10+i*30; ctx.beginPath(); ctx.moveTo(pad,y); ctx.lineTo(W-6,y); ctx.stroke(); }
  const max = Math.max(10, ...vals);
  const pts = vals.map((v,i)=>[ pad + i*(W-pad-10)/(vals.length-1), 10+30*3 - v/max*90 ]);
  ctx.beginPath(); ctx.moveTo(pts[0][0], 10+30*3);
  pts.forEach(p=>ctx.lineTo(p[0],p[1]));
  ctx.lineTo(pts[pts.length-1][0], 10+30*3); ctx.closePath();
  ctx.fillStyle=HACK.fill; ctx.fill();
  ctx.beginPath(); pts.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));
  ctx.strokeStyle=HACK.line; ctx.lineWidth=2; ctx.shadowColor=HACK.glow; ctx.shadowBlur=6; ctx.stroke();
  ctx.shadowBlur=0;
  pts.forEach(p=>{ ctx.beginPath(); ctx.arc(p[0],p[1],3,0,7); ctx.fillStyle=HACK.line; ctx.fill(); });
  ctx.font='9px '+HACK.mono; ctx.fillStyle=HACK.label; ctx.textAlign='center';
  days.forEach((d,i)=>ctx.fillText(d, pts[i][0], H-6));
}

/* ============================================================
   考场模拟
   ============================================================ */
let examReading=null, examAnswers={}, examTimer=null, examLeft=0;
function startExam(){
  examReading = READINGS[Math.floor(Math.random()*READINGS.length)];
  examAnswers = {}; examLeft = 180;
  openSheet('考场模拟 · 限时阅读');
  setSheetProgress('03:00');
  renderExam();
  clearInterval(examTimer);
  examTimer = setInterval(()=>{
    examLeft--;
    const m=String(Math.floor(examLeft/60)).padStart(2,'0'), s=String(examLeft%60).padStart(2,'0');
    const t=$('#examTimerText'); if(t) t.textContent=m+':'+s;
    setSheetProgress(m+':'+s);
    if(examLeft<=0){ clearInterval(examTimer); submitExam(); }
  },1000);
}
function renderExam(){
  const r = examReading;
  $('#sheetBody').innerHTML = `
    <div class="exam-timer">⏱️ <span id="examTimerText">03:00</span></div>
    <div class="exam-passage"><h4>${esc(r.title)}</h4>${esc(r.text)}</div>
    <p style="font-size:11px;color:var(--text-3);margin-bottom:10px">提示：遇到想不起来的词，先按语境推断，别在一个词上超过 30 秒。</p>
    ${r.questions.map((q,i)=>`
      <div class="exam-q"><div class="eq-title">${i+1}. ${esc(q.q)}</div>
        ${q.options.map((o,j)=>`<div class="eq-opt" data-q="${i}" data-o="${j}"><span class="eq-key">${'ABCD'[j]}</span>${esc(o)}</div>`).join('')}
      </div>`).join('')}
    <button class="btn btn-primary btn-block" id="submitExam">提交答案</button>`;
  $$('.eq-opt').forEach(opt=>opt.onclick=()=>{
    const q=opt.dataset.q,o=+opt.dataset.o;
    examAnswers[q]=o;
    $$('.eq-opt[data-q="'+q+'"]').forEach(x=>x.classList.remove('selected'));
    opt.classList.add('selected');
  });
  $('#submitExam').onclick=submitExam;
}
function submitExam(){
  clearInterval(examTimer);
  const r=examReading; let correct=0;
  r.questions.forEach((q,i)=>{
    $$('.eq-opt[data-q="'+i+'"]').forEach(opt=>{
      const o=+opt.dataset.o;
      if(o===q.answer) opt.classList.add('correct');
      else if(examAnswers[i]===o) opt.classList.add('wrong');
    });
    if(examAnswers[i]===q.answer) correct++;
  });
  state.examHistory.push({time:Date.now(), correct, total:r.questions.length});
  r.targetWords.forEach(tw=>{
    // 优先精确匹配主词，其次匹配词族成员 / 易混词组，让阅读生词能关联到词条
    let w = WORDS.find(x=>x.word.toLowerCase()===tw.toLowerCase());
    if(!w) w = WORDS.find(x=>
      (x.family && x.family.some(f=>f.word.toLowerCase()===tw.toLowerCase())) ||
      (x.confuseWith && x.confuseWith.some(c=>c.word.toLowerCase().split(/[\/\s]+/).includes(tw.toLowerCase())))
    );
    if(w){ const st=ws(w.id); st.seen=true; st.due=Date.now(); }
  });
  save();
  $('#submitExam').outerHTML = `<div class="result-banner ${correct===r.questions.length?'ok':'no'}" style="margin-top:14px">得分 ${correct}/${r.questions.length} · 卡壳词已加入复习队列</div><button class="btn btn-primary btn-block" id="examBack" style="margin-top:10px">完成</button>`;
  $('#examBack').onclick=closeSheet;
}

/* ============================================================
   事件绑定 & 启动
   ============================================================ */
function bindEvents(){
  $$('.tab').forEach(t=>t.onclick=()=>switchView(t.dataset.view));
  $$('[data-goto]').forEach(b=>b.onclick=()=>switchView(b.dataset.goto));
  $('#quickExam').onclick=startExam;
  $('#examBtn').onclick=startExam;
  $('#importBtn').onclick=openImportPanel;
  $('#libLoadMore').onclick=()=>{ libPage++; drawWordList(); };
  $('#sheetClose').onclick=closeSheet;
  $('#sheetMask').onclick=closeSheet;
  $('#libSearch').oninput=drawWordList;
  $$('.mode-tab').forEach(t=>t.onclick=()=>{
    reviewMode=t.dataset.mode; revQueue=[]; revIdx=0; revPhase='ask'; renderReview();
  });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape' && !$('#sheet').hidden) closeSheet(); });
  // 发音按钮事件委托（全局，覆盖所有动态渲染的内容）
  document.addEventListener('click',e=>{
    const btn = e.target.closest('[data-speak]');
    if(btn){ e.stopPropagation(); speak(btn.dataset.speak, btn); }
  });
}

function init(){ bindEvents(); switchView('today'); }

if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init);
else init();

})();
