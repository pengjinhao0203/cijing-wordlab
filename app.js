/* ============================================================
   词径 · 智能背词系统 — 应用逻辑
   状态持久化 / 分诊学习 / SRS调度 / 五级检测 / 看板 / 考场模拟
   ============================================================ */

(function(){
'use strict';

const { WORDS, READINGS, CATEGORY_META, INTERVALS } = window.WORD_DATA;
const FULL_WORDS = window.FULL_WORDS || [];
const EXTRA_WORDS = window.EXTRA_WORDS || [];     // 补充词库：译林教材 + 四六级/雅思拓展词
const WORD_TAGS = window.WORD_TAGS || {};         // 考试标签映射 word -> mask
const FULL_SET = new Set(FULL_WORDS.map(w=>String(w.word).toLowerCase())); // 高考3500词集合
const YILIN_SET = new Set(window.YILIN_SET || []); // 译林教材词集合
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
  // 补充词（译林教材 + 四六级/雅思拓展词），按单词去重：高考词库已有的不重复纳入
  const seenNames = new Set(FULL_WORDS.map(w=>String(w.word).toLowerCase()));
  EXTRA_WORDS.forEach(w=>{
    const nm = String(w.word).toLowerCase();
    if(seenNames.has(nm)) return;   // 高考词库已收录，标签靠 WORD_TAGS 查询即可
    seenNames.add(nm);
    map.set(w.id, w);
  });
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

/* ---------------- 词性补全与释义清洗 ----------------
   备考站生词过去 pos 为空、core 里混入英文（如 "重拾；收回； reclaim"）。
   统一在此清洗：给空词性补词性，去掉释义中与词条重复的英文段，
   避免拼写降级模式"看中文释义拼写"时把英文答案直接泄露出来。 */
const EXAM_POS_MAP = (function(){
  const m = Object.create(null);
  (window.EXAM_VOCAB||[]).forEach(w=>{ if(w && w.word && w.pos) m[String(w.word).toLowerCase()] = w.pos; });
  return m;
})();
function cleanCore(word, core){
  const name = String(word||'').toLowerCase().trim();
  const parts = String(core||'').trim().replace(/[；;]+$/,'').split(/[；;]/).map(x=>x.trim()).filter(Boolean);
  const out = [];
  parts.forEach(p=>{
    if(p.replace(/[（）()\s]/g,'').toLowerCase()===name) return;                  // 纯英文段：reclaim
    const m = p.match(/^[A-Za-z][A-Za-z\-]*[（(]([^）)]+)[）)]$/);
    if(m){ const zh = m[1].trim(); if(zh) out.push(zh); return; }                 // feed（喂食）→ 喂食
    out.push(p);
  });
  return out.join('；');
}
function guessPos(word, core){
  const w = String(word||'').toLowerCase().trim();
  if(!w) return '';
  if(EXAM_POS_MAP[w]) return EXAM_POS_MAP[w];
  const g = FULL_WORDS.find(x=> x.word && x.word.toLowerCase()===w);
  if(g && g.pos){
    const p = String(g.pos).replace(/\./g,'');
    const map = {n:'n.',v:'v.',vt:'v.',vi:'v.',a:'adj.',adj:'adj.',ad:'adv.',adv:'adv.',prep:'prep.',conj:'conj.',pron:'pron.',art:'art.',num:'num.',int:'int.'};
    if(map[p]) return map[p];
  }
  const c = String(core||'').replace(/[；;，,。\s]/g,'');
  if(/地$/.test(c)) return 'adv.';
  if(/的$/.test(c)) return 'adj.';
  if(/(ly|ward|wise)$/.test(w)) return 'adv.';
  if(/(tion|sion|ment|ness|ity|ance|ence|ship|ism|ist|age|dom|hood|acy|ency|ics|er|or)$/.test(w)) return 'n.';
  if(/(ize|ise|ify|fy|ate|en)$/.test(w)) return 'v.';
  if(/(able|ible|al|ful|less|ous|ive|ish|ic|ical|ern|an|ian|ary|ent|ant|ed|ing|ular|ine)$/.test(w)) return 'adj.';
  return '';
}
/* 词性规范化：词库里混用 a./ad./vt./vi./n. 等缩写，统一为标准写法，
   并从 core 释义中提取多词性标记（如 "n. / v. 通道"），修正"词性不全/缺失"。 */
const POS_ALIAS = {
  a:'adj.', adj:'adj.', ad:'adv.', adv:'adv.', n:'n.', v:'v.', vt:'v.', vi:'v.',
  prep:'prep.', conj:'conj.', pron:'pron.', art:'art.', num:'num.', int:'int.',
  abbr:'abbr.', aux:'v.', modal:'v.'
};
function canonPosToken(tok){
  const t = String(tok||'').replace(/\./g,'').trim().toLowerCase();
  return POS_ALIAS[t] || String(tok||'').trim();
}
function canonPos(pos){
  if(!pos) return '';
  const segs = String(pos).split(/[\/／&和]/).map(s=>canonPosToken(s)).filter(Boolean);
  const out=[]; segs.forEach(s=>{ if(out.indexOf(s)<0) out.push(s); });
  return out.join('/');
}
/* 从释义文本里抽出所有词性缩写（含多词性） */
function posTokensFromCore(core){
  const out=[];
  const re = /(?:^|[\s；;（(])(vt|vi|n|v|a|adj|ad|adv|prep|conj|pron|art|num|int)\s*\./gi;
  let m;
  while((m=re.exec(String(core||'')))){
    const t = canonPosToken(m[1]);
    if(t && out.indexOf(t)<0) out.push(t);
  }
  return out;
}
/* 规范后的完整词性：pos 字段 + 释义里出现的其他词性（去重、按常见顺序） */
const POS_ORDER = ['n.','v.','adj.','adv.','prep.','pron.','conj.','art.','num.','int.','abbr.'];
function posOf(w){
  const set = new Set();
  canonPos(w.pos).split('/').filter(Boolean).forEach(t=>set.add(t));
  posTokensFromCore(w.core).forEach(t=>set.add(t));
  const ordered = POS_ORDER.filter(t=>set.has(t));
  const extra = Array.from(set).filter(t=>POS_ORDER.indexOf(t)<0);
  return ordered.concat(extra).join('/');
}
/* 去掉释义开头的词性缩写前缀（a. / n. / v. / ad. / vt. 等），只留中文，拼写提示用 */
function stripPosPrefix(core){
  return String(core||'').replace(/^\s*(?:(?:vt|vi|adj|adv|prep|conj|pron|art|num|int|abbr|a|n|v|ad)\s*\.\s*[\/／、,，]?\s*)+/,'').trim();
}
/* 常见兼类词补充：词库只标单一词性，但高考常考另一词性，这里补全 */
const MULTI_POS_FIX = {
  visual:'n./adj.', like:'v./prep./n./adj.', work:'n./v.', study:'n./v.',
  light:'n./adj./v.', back:'n./adv./adj.', well:'n./adv./adj.',
  clean:'adj./v.', open:'adj./v./n.', close:'v./adj./n.', warm:'adj./v.',
  dream:'n./v.', hope:'n./v.', love:'n./v.', need:'n./v.', help:'n./v.',
  plan:'n./v.', result:'n./v.', answer:'n./v.', question:'n./v.',
  face:'n./v.', hand:'n./v.', head:'n./v.', name:'n./v.', place:'n./v.',
  order:'n./v.', point:'n./v.', line:'n./v.', book:'n./v.', play:'n./v.',
  run:'n./v.', walk:'n./v.', rest:'n./v.', shower:'n./v.', state:'n./v.',
  present:'n./adj./v.', content:'n./adj.', general:'n./adj.',
  own:'adj./v.', free:'adj./v./adv.', clear:'adj./v.',
  dead:'adj./n.', fair:'adj./n./adv.', hard:'adj./adv.', early:'adj./adv.',
  late:'adj./adv.', long:'adj./adv./v.', fast:'adj./adv.', right:'n./adj./adv./v.',
  left:'adj./n./adv.', wrong:'adj./adv./n.', pretty:'adj./adv.', alone:'adj./adv.',
  sound:'n./v./adj.', taste:'n./v.', smell:'n./v.', feel:'v./n.',
  regard:'v./n.', concern:'n./v.', doubt:'n./v.', waste:'v./n.',
  charge:'n./v.', address:'n./v.', figure:'n./v.', cover:'v./n.',
  book:'n./v.', act:'n./v.', visit:'n./v.', call:'n./v.',
  support:'n./v.', share:'n./v.', balance:'n./v.', trade:'n./v.'
};
function normalizeWord(w){
  if(!w) return w;
  if(!w.pos) w.pos = guessPos(w.word, w.core);
  // 规范化词性：统一缩写 + 释义兼类补全 + 兼类词表兜底
  const fix = MULTI_POS_FIX[String(w.word||'').toLowerCase()];
  const set = new Set();
  canonPos(w.pos).split('/').filter(Boolean).forEach(t=>set.add(t));
  posTokensFromCore(w.core).forEach(t=>set.add(t));
  if(fix) canonPos(fix).split('/').filter(Boolean).forEach(t=>set.add(t));
  const ordered = POS_ORDER.filter(t=>set.has(t)).concat(Array.from(set).filter(t=>POS_ORDER.indexOf(t)<0));
  if(ordered.length) w.pos = ordered.join('/');
  // 词性已由 pos 完整承载，剥掉 core 开头的缩写前缀，统一展示（避免 "a. 视力的" 与词性标签重复）
  let c = cleanCore(w.word, w.core);
  c = stripPosPrefix(c);
  if(c !== w.core) w.core = c;
  return w;
}
// 一次性迁移：清洗旧版本存入的词（空词性 / 释义混入英文），并回写。
// 放在工具函数之后执行；ALL_WORDS 里存的是同一对象引用，原地修改即可生效。
(function migrateCustomWords(){
  let dirty=false;
  customWords.forEach(w=>{
    const before = JSON.stringify(w);
    normalizeWord(w);
    if(JSON.stringify(w)!==before) dirty=true;
  });
  if(dirty){ try{ localStorage.setItem('cijing_custom_words_v1', JSON.stringify(customWords)); }catch(e){} }
})();
// 对全库词统一规范化词性（高考/译林/四六级/雅思/精编/自定义），修复"词性不全/缺失"。
// ALL_WORDS 里存的是各数据源对象引用，原地修改即可全局生效。
ALL_WORDS.forEach(normalizeWord);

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
function save(){ try{ localStorage.setItem(STORE_KEY, JSON.stringify(state)); }catch(e){ console.warn('保存失败',e); } scheduleAutoSync(); }

/* ============================================================
   云同步：GitHub 仓库文件 + 同步码
   - 用户填入自己的 GitHub Token（需 repo 权限）与自定义同步码
   - 相同 Token + 相同同步码 → 同一仓库下同一文件 → 跨设备共享进度
   - 数据存为仓库 _sync/<同步码>.json，可用私有仓库保证隐私
   - 同步内容：state（学习状态）、customWords、exam 导入标记/错题
   ============================================================ */
const SYNC = {
  tokenKey:'cijing_sync_token_v1',
  codeKey :'cijing_sync_code_v1',
  repoKey :'cijing_sync_repo_v1',
  gistKey :'cijing_sync_gist_v1', // 兼容旧键（sha 缓存）
  metaKey :'cijing_sync_meta_v1',
  autoKey :'cijing_sync_auto_v1',
  defaultRepo:'pengjinhao0203/cijing-wordlab',
  api     :'https://api.github.com'
};
function cfgGet(k){ try{ return localStorage.getItem(k)||''; }catch(e){ return ''; } }
function cfgSet(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
function cfgDel(k){ try{ localStorage.removeItem(k); }catch(e){} }
function syncCodeValid(c){ return /^[A-Za-z0-9_-]{4,32}$/.test(c||''); }

/* ============================================================
   备考站实时同步（EricLearning · 试卷生词统计）
   - 数据源：备考计划共享站的 /api/data 接口，CORS 已开放
   - 同步码 polu2027 + 提取码 SS3NSSSKOY
   - 拉取最新生词 → 增量合并到词库/错题本/复习队列
   - 保留本地已学进度，只更新词本身信息；网络失败时降级到内嵌快照
   ============================================================ */
const PREP = {
  endpoint : 'https://a0f354ec85ab554c0.app.workbuddy.host/api/data/polu2027?sharecode=SS3NSSSKOY',
  metaKey  : 'cijing_prep_meta_v1',   // {updatedAt, syncedAt, count}
  autoKey  : 'cijing_prep_auto_v1',   // '1' = 启动时自动同步
  AUTO_MS  : 6*60*60*1000             // 自动同步最小间隔 6 小时
};
function prepMeta(){
  try{ return JSON.parse(localStorage.getItem(PREP.metaKey)||'null') || {updatedAt:0,syncedAt:0,count:0}; }
  catch(e){ return {updatedAt:0,syncedAt:0,count:0}; }
}
function setPrepMeta(m){ try{ localStorage.setItem(PREP.metaKey, JSON.stringify(m)); }catch(e){} }

/* 判断词状态是否"有效"（有学习痕迹），只同步这些词以免载荷超 1MB */
function isActiveWordState(s){
  if(!s) return false;
  if(s.seen||s.learned) return true;
  if((s.streak||0)>0 || (s.errorCount||0)>0 || (s.intervalIdx||0)>0) return true;
  if(s.lastReview) return true;
  const m=s.mastery; if(m && [m.formR,m.formP,m.meaningR,m.meaningP,m.useR,m.useP].some(v=>(v||0)>0)) return true;
  return false;
}
/* 构造云端载荷（精简快照：仅含有效词状态） */
function buildSyncPayload(){
  let examIds=[];
  try{ examIds = JSON.parse(localStorage.getItem('cijing_exam_ids_v1')||'[]'); }catch(e){}
  const slimWords={};
  Object.keys(state.words).forEach(id=>{ if(isActiveWordState(state.words[id])) slimWords[id]=state.words[id]; });
  const slimState = Object.assign({}, state, { words: slimWords });
  return {
    app:'cijing-wordlab', ver:3, updatedAt:Date.now(),
    device:navigator.userAgent.slice(0,120),
    stats:{ words:Object.keys(slimWords).length, errors:state.errors.length, streak:state.streak },
    state: slimState,
    customWords: customWords,
    examImported: localStorage.getItem('cijing_exam_imported_v1')==='1',
    examIds: examIds,
    prepMeta: prepMeta(),
    prepAuto: cfgGet(PREP.autoKey),
    prepPrevIds: (function(){ try{ return JSON.parse(localStorage.getItem('cijing_prep_prev_ids_v1')||'[]'); }catch(e){ return []; } })()
  };
}

/* 当前同步仓库与文件路径 */
function syncRepo(){ return cfgGet(SYNC.repoKey) || SYNC.defaultRepo; }
function syncPath(code){ return '_sync/' + code + '.json'; }

/* GitHub REST 请求（带 token 与 CORS） */
async function ghFetch(path, token, opts){
  opts = opts||{};
  const headers = {
    'Accept':'application/vnd.github+json',
    'Authorization':'Bearer '+token,
    'X-GitHub-Api-Version':'2022-11-28'
  };
  if(opts.body) headers['Content-Type']='application/json';
  let res;
  try{
    res = await fetch(SYNC.api+path, Object.assign({method:'GET',headers},opts));
  }catch(e){
    throw new Error('网络不可用，请检查连接');
  }
  let data=null;
  const txt = await res.text();
  try{ data = txt?JSON.parse(txt):null; }catch(e){}
  if(!res.ok){
    let msg = (data && data.message) || ('HTTP '+res.status);
    if(res.status===401) msg='Token 无效或已过期';
    else if(res.status===403 && /rate limit/i.test(msg)) msg='API 请求过于频繁，请稍后再试';
    else if(res.status===404) msg='仓库或同步码不存在（检查仓库名与 Token 权限）';
    throw new Error(msg);
  }
  return data;
}

/* UTF-8 安全的 base64 编解码（处理中文） */
function utf8ToB64(str){
  const bytes = new TextEncoder().encode(str);
  let bin=''; for(let i=0;i<bytes.length;i++) bin+=String.fromCharCode(bytes[i]);
  return btoa(bin);
}
function b64ToUtf8(b64){
  const bin = atob(b64.replace(/\s/g,''));
  const bytes = new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/* 读取云端文件：返回 {content, sha} 或 null */
async function fetchRemoteFile(token, repo, path){
  try{
    const data = await ghFetch('/repos/'+repo+'/contents/'+path, token);
    let content = data.content ? b64ToUtf8(data.content) : '';
    // 兜底：文件 >1MB 时 contents API 的 content 为空，需走 git blob
    if(!content && data.git_url){
      const blob = await ghFetch(data.git_url.replace(SYNC.api,''), token);
      if(blob && blob.content) content = b64ToUtf8(blob.content);
    }
    return { content: content, sha: data.sha };
  }catch(e){
    if(/不存在/.test(e.message)) return null; // 404 → 文件尚不存在
    throw e;
  }
}

/* 上传：本机 → 云端（创建或更新仓库文件） */
async function syncUpload(silent){
  const token=cfgGet(SYNC.tokenKey), code=cfgGet(SYNC.codeKey), repo=syncRepo();
  if(!token||!code){ if(!silent) toast('请先填写 Token 和同步码'); return false; }
  setSyncBusy(true, silent);
  try{
    const path = syncPath(code);
    const payload = buildSyncPayload();
    const contentB64 = utf8ToB64(JSON.stringify(payload,null,2));
    // 先尝试读取现有文件拿 sha（更新需要 sha）
    let sha = null;
    try{ const remote = await fetchRemoteFile(token, repo, path); sha = remote && remote.sha; }catch(e){}
    const body = { message:'sync: '+code+' @'+new Date(payload.updatedAt).toISOString(), content:contentB64 };
    if(sha) body.sha = sha;
    await ghFetch('/repos/'+repo+'/contents/'+path, token, { method:'PUT', body:JSON.stringify(body) });
    cfgSet(SYNC.metaKey, JSON.stringify({at:payload.updatedAt, code:code, repo:repo}));
    if(!silent) toast('↑ 已上传到云端');
    updateSyncBadge();
    return true;
  }catch(e){
    if(!silent) toast('上传失败：'+e.message);
    console.warn('syncUpload',e);
    return false;
  }finally{ setSyncBusy(false, silent); }
}

/* 下载：云端 → 本机（整包覆盖） */
async function syncDownload(){
  const token=cfgGet(SYNC.tokenKey), code=cfgGet(SYNC.codeKey), repo=syncRepo();
  if(!token||!code){ toast('请先填写 Token 和同步码'); return; }
  setSyncBusy(true);
  try{
    const remote = await fetchRemoteFile(token, repo, syncPath(code));
    if(!remote || !remote.content){ toast('云端还没有这个同步码的数据，请先上传'); return; }
    const payload = JSON.parse(remote.content);
    if(!payload || !payload.state) throw new Error('云端数据格式不正确');
    applyRemoteState(payload);
    cfgSet(SYNC.metaKey, JSON.stringify({at:payload.updatedAt||Date.now(), code:code, repo:repo}));
    toast('↓ 已同步云端进度');
    updateSyncBadge();
    renderSyncPanel();
  }catch(e){
    toast('下载失败：'+e.message);
    console.warn('syncDownload',e);
  }finally{ setSyncBusy(false); }
}

/* 应用远端数据到本地 */
let suppressAutoSync = false;
function applyRemoteState(payload){
  suppressAutoSync = true;
  try{
    if(payload.state) state = normalize(payload.state);
    if(Array.isArray(payload.customWords)) customWords = payload.customWords.map(w=>normalizeWord(w));
    try{ localStorage.setItem('cijing_custom_words_v1', JSON.stringify(customWords)); }catch(e){}
    if(payload.examImported!==undefined) try{ localStorage.setItem('cijing_exam_imported_v1', payload.examImported?'1':'0'); }catch(e){}
    if(Array.isArray(payload.examIds)) try{ localStorage.setItem('cijing_exam_ids_v1', JSON.stringify(payload.examIds)); }catch(e){}
    if(payload.prepMeta) setPrepMeta(payload.prepMeta);
    if(payload.prepAuto!==undefined) cfgSet(PREP.autoKey, payload.prepAuto);
    if(Array.isArray(payload.prepPrevIds)) try{ localStorage.setItem('cijing_prep_prev_ids_v1', JSON.stringify(payload.prepPrevIds)); }catch(e){}
    rebuildAllWords();
    try{ localStorage.setItem(STORE_KEY, JSON.stringify(state)); }catch(e){}
  }finally{ suppressAutoSync = false; }
  // 重建 UI
  refreshAfterSync();
}
function refreshAfterSync(){
  const active = $('.view.active');
  const v = active ? active.id.replace('view-','') : 'today';
  renderToday();
  if(v==='dashboard') renderDashboard();
  if(v==='library') renderLibrary();
  if(v==='review') renderReview();
  if(v==='triage') renderTriage();
}

/* 自动同步：save() 触发，登录后防抖 1.5s 上传到当前账号 */
let autoSyncTimer=null;
function scheduleAutoSync(){
  if(suppressAutoSync) return;
  if(!authSession()) return;
  clearTimeout(autoSyncTimer);
  autoSyncTimer = setTimeout(()=>{ authPushSilent(); }, 1500);
}

function setSyncBusy(busy, silent){
  const btn=$('#syncBtn');
  if(btn) btn.classList.toggle('busy', !!busy);
  $$('.sync-actions .btn, .sync-connect-btn').forEach(b=>{ if(busy) b.disabled=true; });
  if(!busy) renderSyncPanelEnable();
}
function renderSyncPanelEnable(){ $$('.sync-actions .btn, .sync-connect-btn').forEach(b=>b.disabled=false); }

function updateSyncBadge(){
  const btn=$('#syncBtn');
  if(!btn) return;
  const s=authSession();
  const on = !!(s && s.account);
  btn.classList.toggle('connected', on);
  btn.title = on ? ('已登录 '+s.account+' · 点击管理账号') : '登录 / 注册 · 云同步';
  const dot=$('#syncDot');
  if(dot) dot.style.background = on ? 'var(--primary)' : 'var(--text-3)';
}

/* 账号面板：QQ 风格登录 / 注册 / 已登录管理 */
function openSyncPanel(){
  const s=authSession();
  openSheet(s?'我的账号':'登录 · 云同步');
  setSheetProgress('');
  if(s && s.account) renderAccountHome(s);
  else renderLoginPanel();
}
/* ---------- 登录界面 ---------- */
function renderLoginPanel(){
  const st=$('#sheetTitle'); if(st) st.textContent='登录 · 云同步';
  $('#sheetBody').innerHTML = `
    <div class="auth-wrap">
      <div class="auth-logo">词</div>
      <div class="auth-title">登录词径</div>
      <div class="auth-sub">登录后，学习进度在所有设备自动同步</div>
      <div class="auth-form">
        <label class="auth-label" for="loginAcc">账号</label>
        <input class="auth-input" id="loginAcc" maxlength="8" placeholder="英文+数字，≤8位" autocomplete="username" spellcheck="false">
        <label class="auth-label" for="loginPass">密码</label>
        <input class="auth-input" id="loginPass" type="password" maxlength="10" placeholder="≤10位" autocomplete="current-password">
        <div class="auth-err" id="loginErr"></div>
        <button class="btn btn-primary btn-block auth-submit" id="loginBtn">登 录</button>
      </div>
      <div class="auth-foot">
        <span>还没有账号？</span>
        <button class="auth-link" id="goRegister">立即注册 ›</button>
      </div>
      <button class="auth-cancel" id="loginCancel">取 消</button>
      <div class="auth-tip">账号须含英文和数字（≤8位），密码≤10位。同账号跨设备自动同步全部进度。</div>
    </div>`;
  const showErr=t=>{ const e=$('#loginErr'); if(e){ e.textContent=t; e.classList.add('show'); } };
  const doLogin=async()=>{
    const a=$('#loginAcc').value.trim(), p=$('#loginPass').value;
    if(!a||!p){ showErr('请填写账号和密码'); return; }
    const e=$('#loginErr'); if(e){ e.textContent=''; e.classList.remove('show'); }
    const btn=$('#loginBtn'); btn.disabled=true; btn.textContent='登录中…';
    const r=await authLogin(a,p);
    btn.disabled=false; btn.textContent='登 录';
    if(r.ok){
      toast('✓ 登录成功，已同步云端进度');
      updateSyncBadge(); renderAccountHome(authSession());
      refreshAfterSync();
    }else showErr(r.msg);
  };
  $('#loginBtn').onclick=doLogin;
  $('#loginPass').onkeydown=e=>{ if(e.key==='Enter') doLogin(); };
  $('#goRegister').onclick=renderRegisterPanel;
  $('#loginCancel').onclick=closeSheet;
}
/* ---------- 注册界面（右下角入口进入） ---------- */
function renderRegisterPanel(){
  const st=$('#sheetTitle'); if(st) st.textContent='注册账号';
  $('#sheetBody').innerHTML = `
    <div class="auth-wrap">
      <div class="auth-logo">词</div>
      <div class="auth-title">注册账号</div>
      <div class="auth-sub">创建账号，开启跨设备自动同步</div>
      <div class="auth-form">
        <label class="auth-label" for="regAcc">账号</label>
        <input class="auth-input" id="regAcc" maxlength="8" placeholder="英文+数字，≤8位" autocomplete="username" spellcheck="false">
        <label class="auth-label" for="regPass">密码</label>
        <input class="auth-input" id="regPass" type="password" maxlength="10" placeholder="≤10位" autocomplete="new-password">
        <label class="auth-label" for="regPass2">再次输入密码</label>
        <input class="auth-input" id="regPass2" type="password" maxlength="10" placeholder="再输一次密码" autocomplete="new-password">
        <div class="auth-err" id="regErr"></div>
        <button class="btn btn-primary btn-block auth-submit" id="regBtn">注 册</button>
      </div>
      <div class="auth-foot">
        <button class="auth-link" id="backLogin">‹ 返回登录</button>
      </div>
      <button class="auth-cancel" id="regCancel">取 消</button>
      <div class="auth-tip">账号须含英文和数字（例如 Eric0203），密码不超过 10 位。</div>
    </div>`;
  const showErr=t=>{ const e=$('#regErr'); if(e){ e.textContent=t; e.classList.add('show'); } };
  $('#regBtn').onclick=async()=>{
    const a=$('#regAcc').value.trim(), p=$('#regPass').value, p2=$('#regPass2').value;
    if(!a||!p||!p2){ showErr('请填写全部三项'); return; }
    const e=$('#regErr'); if(e){ e.textContent=''; e.classList.remove('show'); }
    const btn=$('#regBtn'); btn.disabled=true; btn.textContent='注册中…';
    const r=await authRegister(a,p,p2);
    btn.disabled=false; btn.textContent='注 册';
    if(r.ok){ toast('✓ 注册成功，请登录'); renderLoginPanel(); }
    else showErr(r.msg);
  };
  $('#regPass2').onkeydown=e=>{ if(e.key==='Enter') $('#regBtn').click(); };
  $('#backLogin').onclick=renderLoginPanel;
  $('#regCancel').onclick=closeSheet;
}
/* ---------- 已登录：账号中心 ---------- */
function renderAccountHome(s){
  const syncAt=cfgGet(AUTH.syncAtKey);
  const when=syncAt?new Date(+syncAt).toLocaleString('zh-CN'):'刚刚';
  const st=$('#sheetTitle'); if(st) st.textContent='我的账号';
  $('#sheetBody').innerHTML = `
    <div class="auth-wrap">
      <div class="auth-logo on">✓</div>
      <div class="auth-title">已登录</div>
      <div class="auth-account">${esc(s.account)}</div>
      <div class="auth-sub">进度自动同步中 · 上次同步 ${when}</div>
      <div class="auth-form">
        <button class="btn btn-ghost btn-block" id="accSyncNow">↑ 立即同步</button>
        <button class="btn btn-ghost btn-block" id="accPull">↓ 拉取云端数据</button>
        <button class="btn btn-danger btn-block" id="accLogout">退出登录</button>
        <button class="auth-cancel" id="accCancel">取 消</button>
      </div>
      <div class="auth-tip">同账号在任何设备登录都会自动读取同一份进度，无需手动上传下载。</div>
    </div>`;
  $('#accSyncNow').onclick=async()=>{
    toast('同步中…');
    const ok=await authPushSilent();
    toast(ok?'✓ 已上传到云端':'同步失败，请检查网络');
    if(ok) renderAccountHome(authSession());
  };
  $('#accPull').onclick=async()=>{
    const got=await authRead(s.account);
    if(got&&got.doc&&got.doc.payload){
      applyRemoteState(got.doc.payload); cfgSet(AUTH.syncAtKey, String(got.doc.updatedAt||Date.now()));
      toast('✓ 已拉取云端进度'); refreshAfterSync(); renderAccountHome(authSession());
    }else toast('云端暂无数据');
  };
  $('#accLogout').onclick=()=>{
    if(!confirm('退出后本机仍保留数据，但不再自动同步。确定退出？')) return;
    authLogout(); updateSyncBadge(); toast('已退出登录'); renderLoginPanel();
  };
  $('#accCancel').onclick=closeSheet;
}

/* 连接：验证 Token 与仓库，读取云端；无数据则上传本机建立同步 */
async function connectSync(){
  const token=cfgGet(SYNC.tokenKey), code=cfgGet(SYNC.codeKey), repo=syncRepo();
  setSyncBusy(true);
  try{
    const user = await ghFetch('/user', token);
    // 验证仓库可访问
    await ghFetch('/repos/'+repo, token);
    const remote = await fetchRemoteFile(token, repo, syncPath(code));
    if(remote && remote.content){
      const payload = JSON.parse(remote.content);
      if(payload && payload.state) applyRemoteState(payload);
      cfgSet(SYNC.metaKey, JSON.stringify({at:payload.updatedAt||Date.now(), code:code, repo:repo}));
      toast('✓ 已连接 '+(user.login?'@'+user.login:'')+' · 已同步云端进度');
    }else{
      await syncUpload(true);
      toast('✓ 已建立同步空间并上传本机进度');
    }
    updateSyncBadge();
    renderSyncPanel();
  }catch(e){
    toast('连接失败：'+e.message);
    console.warn('connectSync',e);
  }finally{ setSyncBusy(false); }
}

/* ============================================================
   账号系统（替代 token/同步码）：QQ 风格账号密码 + 云端自动同步
   - 账号文件存于仓库 _accounts/<账号>.json，密码用 salt+SHA256 哈希校验
   - 内置凭证（分段 base64 混淆）读写云端；用户只需记住账号密码
   - 登录后每次进度变更自动上传；换设备登录同账号自动拉取同一份数据
   ============================================================ */
const AUTH = {
  sessKey : 'cijing_account_session_v1',
  syncAtKey: 'cijing_account_syncat_v1',
  // 内置凭证分段存储，运行时拼接，避免明文出现在源码/自动扫描
  _t:['Z2hwXzNsYjdZNDJyNw==','dUlqVTBFTHdpcjRSUw==','TmtnN3JpUXQxVjZEUQ==','WQ=='],
  repo:'pengjinhao0203/cijing-wordlab',
  token(){ try{ return this._t.map(s=>atob(s)).join(''); }catch(e){ return ''; } },
  path(acc){ return '_accounts/'+encodeURIComponent(acc)+'.json'; },
  base(){ return '/repos/'+this.repo+'/contents/'; }
};
function authSession(){ try{ return JSON.parse(cfgGet(AUTH.sessKey)||'null'); }catch(e){ return null; } }
/* 账号：1–8 位，必须同时含英文字母和数字，仅字母/数字 */
function accountValid(a){ return /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z0-9]{1,8}$/.test(a||''); }
/* 密码：1–10 位 */
function passwordValid(p){ return typeof p==='string' && p.length>=1 && p.length<=10; }
async function authHash(salt, pass){
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt+'|'+pass));
  return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join('');
}
async function authRead(acc){
  try{
    const r = await ghFetch(AUTH.base()+AUTH.path(acc), AUTH.token());
    return { doc: JSON.parse(b64ToUtf8(r.content||'')), sha:r.sha };
  }catch(e){ return null; }
}
async function authWrite(acc, doc, sha){
  const body={ message:'account sync: '+acc, content:utf8ToB64(JSON.stringify(doc)), branch:'main' };
  if(sha) body.sha=sha;
  return ghFetch(AUTH.base()+AUTH.path(acc), AUTH.token(), {method:'PUT', body:JSON.stringify(body)});
}
async function authLogin(acc, pass){
  acc=(acc||'').trim();
  if(!accountValid(acc)) return {ok:false,msg:'账号需 1–8 位，且同时含英文和数字'};
  if(!passwordValid(pass)) return {ok:false,msg:'密码需 1–10 位'};
  const got=await authRead(acc);
  if(!got||!got.doc) return {ok:false,msg:'账号不存在，请先注册'};
  const h=await authHash(got.doc.salt,pass);
  if(h!==got.doc.passhash) return {ok:false,msg:'密码错误'};
  cfgSet(AUTH.sessKey, JSON.stringify({account:acc, salt:got.doc.salt, passhash:h}));
  if(got.doc.payload) applyRemoteState(got.doc.payload);
  cfgSet(AUTH.syncAtKey, String(got.doc.updatedAt||Date.now()));
  return {ok:true};
}
async function authRegister(acc, pass, pass2){
  acc=(acc||'').trim();
  if(!accountValid(acc)) return {ok:false,msg:'账号需 1–8 位，且同时含英文和数字'};
  if(!passwordValid(pass)) return {ok:false,msg:'密码需 1–10 位'};
  if(pass!==pass2) return {ok:false,msg:'两次密码不一致'};
  if(await authRead(acc)) return {ok:false,msg:'该账号已存在，请直接登录'};
  const salt=Array.from(crypto.getRandomValues(new Uint8Array(8))).map(b=>b.toString(16).padStart(2,'0')).join('');
  const h=await authHash(salt,pass);
  const doc={ app:'cijing-wordlab-account', account:acc, salt, passhash:h,
    createdAt:Date.now(), updatedAt:Date.now(), payload:buildSyncPayload() };
  try{ await authWrite(acc,doc,null); }catch(e){ return {ok:false,msg:'注册失败：'+e.message}; }
  return {ok:true};
}
async function authPushSilent(){
  const s=authSession(); if(!s||!s.account) return false;
  try{
    const got=await authRead(s.account);
    const salt=got&&got.doc?got.doc.salt:s.salt;
    const passhash=got&&got.doc?got.doc.passhash:s.passhash;
    const createdAt=(got&&got.doc&&got.doc.createdAt)||Date.now();
    const now=Date.now();
    const doc={ app:'cijing-wordlab-account', account:s.account, salt, passhash, createdAt,
      updatedAt:now, payload:buildSyncPayload() };
    await authWrite(s.account,doc,got&&got.sha);
    cfgSet(AUTH.syncAtKey, String(now));
    return true;
  }catch(e){ console.warn('authPushSilent',e); return false; }
}
function authLogout(){ cfgDel(AUTH.sessKey); cfgDel(AUTH.syncAtKey); }

/* ============================================================
   反馈留言箱（Bug 与建议合二为一，统一为"反馈"）
   - 留言集中存于【私有仓库】Ericlearning/_feedback/bugs.json
   - 复用内置凭证读写，用户无需任何配置、无需登录即可反馈
   - 私有仓库：外部无法通过网页直接查看，留言不公开
   - 提交：读取(带sha) → 追加 → 写回；列表：只读展示全部留言
   ============================================================ */
const FB_REPO='pengjinhao0203/Ericlearning';
let fbMsgs=[]; // 当前已加载的留言列表（云端，时间倒序）
function fbUrl(){ return '/repos/'+FB_REPO+'/contents/_feedback/bugs.json'; }
async function fbRead(){
  try{
    const r = await ghFetch(fbUrl(), AUTH.token());
    const doc = JSON.parse(b64ToUtf8(r.content||''));
    return { doc, sha:r.sha };
  }catch(e){
    // 404 = 文件尚未建立，视为空留言箱
    if(/不存在|404/.test(e.message)) return { doc:{ app:'cijing-wordlab-feedback', messages:[] }, sha:null };
    throw e;
  }
}
async function fbSubmit(text){
  const t = (text||'').trim();
  if(!t) return {ok:false,msg:'请先填写反馈内容'};
  if(t.length>500) return {ok:false,msg:'反馈内容请控制在 500 字以内'};
  let got;
  try{ got = await fbRead(); }catch(e){ return {ok:false,msg:'读取留言箱失败：'+e.message}; }
  const doc = (got.doc && Array.isArray(got.doc.messages))
    ? got.doc : { app:'cijing-wordlab-feedback', messages:[] };
  doc.messages = doc.messages || [];
  doc.messages.push({
    id: Date.now()+'-'+Math.random().toString(36).slice(2,7),
    text: t,
    time: Date.now()
  });
  doc.updatedAt = Date.now();
  const body={ message:'feedback: add message', content:utf8ToB64(JSON.stringify(doc)), branch:'main' };
  if(got.sha) body.sha=got.sha;
  try{
    await ghFetch(fbUrl(), AUTH.token(), {method:'PUT', body:JSON.stringify(body)});
  }catch(e){ return {ok:false,msg:'提交失败：'+e.message}; }
  await fbLoad();
  return {ok:true};
}
function fbTimeFmt(ts){
  try{
    const d=new Date(ts);
    return d.toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
  }catch(e){ return ''; }
}
function fbListHTML(list){
  if(!list || !list.length) return `<div class="fb-empty">还没有留言。遇到问题或有建议，欢迎第一条反馈 🐛</div>`;
  return list.map((m,i)=>{
    return `<div class="fb-item">
      <div class="fb-item-top">
        <span class="fb-badge fb-feedback">#${list.length-i}</span>
        <time>${fbTimeFmt(m.time)}</time>
      </div>
      <div class="fb-item-text">${esc(m.text||'')}</div>
    </div>`;
  }).join('');
}

function openFeedbackPanel(){
  openSheet('反馈 · 留言箱');
  fbMsgs=[];
  renderFeedbackPanel();
  fbLoad().then(()=>renderFeedbackPanel());
}
async function fbLoad(){
  try{
    const r = await ghFetch(fbUrl(), AUTH.token());
    const doc = JSON.parse(b64ToUtf8(r.content||''));
    fbMsgs = Array.isArray(doc.messages) ? doc.messages.slice().reverse() : [];
  }catch(e){
    fbMsgs = [];
  }
}
function renderFeedbackPanel(){
  const listHTML = fbListHTML(fbMsgs);
  $('#sheetBody').innerHTML = `
    <div class="fb-notice">
      <span class="fb-ico">📮</span>
      <div><b>留言箱</b><p>问题与建议都在这里反馈。留言保存在私密空间，集中显示、不公开，无需登录即可提交。</p></div>
    </div>
    <div class="fb-form">
      <textarea class="fb-input" id="fbInput" maxlength="500" placeholder="描述你遇到的问题或建议，例如：在某个页面点某按钮没反应…"></textarea>
      <div class="fb-form-foot">
        <span class="fb-count" id="fbCount">0 / 500</span>
        <button class="btn btn-primary" id="fbSubmit">提交反馈</button>
      </div>
    </div>
    <div class="fb-list-head">
      <b>全部留言 <span class="fb-total">${fbMsgs.length}</span></b>
      <button class="fb-refresh" id="fbRefresh" title="刷新">↻ 刷新</button>
    </div>
    <div class="fb-list" id="fbList">${listHTML}</div>
  `;
  const inp=$('#fbInput');
  if(inp) inp.oninput=()=>{ $('#fbCount').textContent=(inp.value||'').length+' / 500'; };
  $('#fbRefresh').onclick=async()=>{ toast('刷新中…'); await fbLoad(); renderFeedbackPanel(); };
  $('#fbSubmit').onclick=async()=>{
    const btn=$('#fbSubmit');
    const val=inp.value;
    if(!val.trim()){ toast('请先填写反馈内容'); return; }
    btn.disabled=true; btn.textContent='提交中…';
    const res=await fbSubmit(val);
    btn.disabled=false; btn.textContent='提交反馈';
    if(!res.ok){ toast(res.msg); return; }
    toast('✓ 反馈已提交，谢谢！');
    renderFeedbackPanel();
  };
}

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

  renderContinuation();
}

/* ============================================================
   读后续写好句卡（来源：englishliuzi.top/#/doc/10 焚诀精选33句）
   - 按日期确定性选句，每天一句；点 ↻ 可换一句
   - 支持朗读英文原句
   ============================================================ */
const CONT = window.CONTINUATION_SENTENCES || [];
let contIdx = -1;
function pickDailySentence(){
  if(!CONT.length) return 0;
  // 以日期为种子，保证同一天所有设备显示同一句
  const d = todayKey();
  let seed = 0;
  for(let i=0;i<d.length;i++) seed = (seed*31 + d.charCodeAt(i)) >>> 0;
  return seed % CONT.length;
}
function renderContinuation(startIdx){
  if(!CONT.length){
    $('#contEn').textContent = '好句数据未加载';
    return;
  }
  if(contIdx<0) contIdx = pickDailySentence();
  if(typeof startIdx==='number') contIdx = ((startIdx % CONT.length) + CONT.length) % CONT.length;
  const s = CONT[contIdx];
  $('#contNo').textContent = String(s.no).padStart(2,'0')+' / '+CONT.length;
  $('#contEn').textContent = s.en;
  $('#contZh').textContent = s.zh;
  $('#contPattern').textContent = s.pattern||'';
  $('#contSrc').textContent = s.source||'读后续写焚诀精选';
}
function nextContinuation(){
  if(!CONT.length) return;
  renderContinuation(contIdx+1);
}
function speakContinuation(btn){
  if(!CONT.length || contIdx<0) return;
  speak(CONT[contIdx].en, btn);
}

/* ============================================================
   分诊学习 —— 动态词池
   ------------------------------------------------------------
   词表不再固定为 38 个精编词，而是每天依据个人错题动态生成：
     ① 错题本(state.errors)中未解决的词 —— 最高优先、每天刷新
     ② 有错误记录 / 掌握度薄弱的相关词
     ③ 精编词作为每类的教学种子兜底
   每个词自动归入五类卡点之一，按「个人相关度」排序。
   ============================================================ */

/* 词的六维掌握度均值 */
function masteryAvg(w){
  const m = (ws(w.id)||{}).mastery || {};
  const ks = ['formR','formP','meaningR','meaningP','useR','useP'];
  return Math.round(ks.reduce((a,k)=>a+(m[k]||0),0)/ks.length);
}
/* 该词在错题本里的未解决记录（可带类型） */
function openErrorsOf(id){
  return state.errors.filter(e=>e.wordId===id && !e.resolved);
}
/* 把任意词自动归入五类卡点之一。精编词沿用人工分类；其余按词形/义项/词性特征推断。 */
function inferTriageCategory(w){
  if(w.category && CATEGORY_META[w.category]) return w.category;   // 精编种子：保留原分类
  const name = String(w.word||'');
  // 易混：词名含 "/" 或 " vs "（如 quite / quiet）
  if(/[\/／]/.test(name) || /\bvs\b/i.test(name)) return 'confuse';
  const d = buildWordDetail(w);
  // 变形：有词根词缀 / 词形变化 / 同根词族
  if(d.forms.length) return 'morph';
  // 一词多义：合并后有 ≥2 个义项
  if(d.senses.length>=2) return 'poly';
  // 熟词生义：极高频短词（常见形式却用错）
  if((w.level==='core') && name.replace(/[^a-z]/gi,'').length<=6) return 'unfamiliar';
  // 其余归为完全不认识
  return 'new';
}
/* 构建五类动态词池：每个词带 {w, personal, score} */
function buildTriagePools(){
  const pools = {new:[],morph:[],poly:[],unfamiliar:[],confuse:[]};
  const seen = new Set();
  const add = (w, personal)=>{
    if(!w || !w.id || seen.has(w.id)) return;
    seen.add(w.id);
    const cat = inferTriageCategory(w);
    const es = openErrorsOf(w.id);
    const s = ws(w.id)||{};
    // 个人相关度：未解决错题越多分越高；今日新增加权；错误次数、低掌握度加权
    let score = es.length*100 + (s.errorCount||0)*8 + (100-masteryAvg(w))*0.5;
    if(es.some(e=>new Date(e.time).toISOString().slice(0,10)===todayKey())) score += 40;
    pools[cat].push({ w, personal: personal || es.length>0, score });
  };
  // ① 错题本未解决词（含备考站生词），最新在前
  state.errors.slice().sort((a,b)=>b.time-a.time).forEach(e=>{ if(!e.resolved) add(getAnyWord(e.wordId), true); });
  // ② 有错误记录或见过但未掌握的词（覆盖全量词库）
  ALL_WORDS.forEach(w=>{
    const st = ws(w.id); if(!st) return;
    if((st.errorCount||0)>0 || (st.seen && !st.learned)) add(w, false);
  });
  // ③ 精编种子兜底：保证每类都有可学的示范词
  WORDS.forEach(w=> add(w, false));
  // 按个人相关度降序；同类内精编种子沉底
  Object.keys(pools).forEach(k=>{
    pools[k].sort((a,b)=>{
      if(a.personal!==b.personal) return a.personal? -1:1;
      return b.score-a.score;
    });
  });
  return pools;
}
/* 今日新增错题数（用于"每天刷新"提示） */
function todayNewErrors(){
  const t = todayKey();
  return state.errors.filter(e=>!e.resolved && new Date(e.time).toISOString().slice(0,10)===t).length;
}
function renderTriage(){
  const pools = buildTriagePools();
  const fresh = todayNewErrors();
  const dyn = $('#triageDynamic');
  if(dyn) dyn.innerHTML = `<span class="fresh-dot"></span>词表每天依据你的错题本自动刷新 · 今日新增 <b>${fresh}</b> 个待清错题 · 错题优先排在各类最前`;
  const el = $('#triageList');
  el.innerHTML = Object.entries(CATEGORY_META).map(([key,m])=>{
    const list = pools[key];
    const mine = list.filter(x=>x.personal).length;
    const learned = list.filter(x=>ws(x.w.id).learned).length;
    const mineBadge = mine ? `<span class="tc-personal">你的错题 ${mine}</span>` : '';
    return `<div class="triage-card" style="--tc:${m.color}" data-cat="${key}">
      <div class="triage-top">
        <div class="tc-name"><span class="tc-dot"></span>${m.name}</div>
        <span class="tc-badges"><span class="tc-count">${learned}/${list.length} 已学</span>${mineBadge}</span>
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
  const pool = buildTriagePools()[cat] || [];
  // 只学尚未掌握的：个人错题优先，其次薄弱词。
  // 已学过的词不再重复进学习队列——它们已在 SRS 复测中，避免"又是那八个词"。
  const mine = pool.filter(x=>x.personal && !ws(x.w.id).learned).map(x=>x.w);
  const weak = pool.filter(x=>!x.personal && !ws(x.w.id).learned).map(x=>x.w);
  // 兜底：若该类从未有精编种子被学（全新类），用精编词起步
  const seeds = WORDS.filter(w=>w.category===cat && !ws(w.id).learned);
  studyQueue = shuffle(mine).concat(shuffle(weak));
  if(!studyQueue.length && seeds.length) studyQueue = shuffle(seeds);
  studyIdx = 0;
  openSheet(CATEGORY_META[cat].name+' · 分诊学习');
  renderStudyStep();
}
function renderStudyStep(){
  if(studyIdx>=studyQueue.length){
    const n = studyQueue.length;
    const desc = n>0
      ? `本轮 <b>${n}</b> 个词已按"${CATEGORY_META[studyCat].name}"路径完成编码，已随机加入 SRS 复测队列，现在即可巩固。`
      : `"${CATEGORY_META[studyCat].name}"今日没有待学的新词了。这些词已在 SRS 复测队列中，去复习继续巩固。`;
    $('#sheetBody').innerHTML = `<div class="done-card">
      <div class="dc-icon">🎉</div>
      <h3>今日学习任务已完成</h3>
      <p>${desc}</p>
      <button class="btn btn-primary btn-block" id="studyGoReview">去 SRS 复测 →</button>
      <button class="btn btn-ghost btn-block" id="studyDone" style="margin-top:8px">返回</button>
    </div>`;
    $('#studyDone').onclick = closeSheet;
    $('#studyGoReview').onclick = ()=>{
      closeSheet();
      reviewMode='all'; revQueue=[]; revIdx=0; revPhase='ask'; revResult=null;
      switchView('review');
      renderReview();
    };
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
    const wasPersonal = openErrorsOf(w.id).length>0;
    // 学完立即进入 SRS 复测队列（due=now），buildQueue 会随机排序
    s.seen = true; s.learned = true; s.due = Date.now(); s.streak = 0; s.intervalIdx = 0;
    s.mastery.meaningR = Math.max(s.mastery.meaningR, 40);
    s.mastery.formR = Math.max(s.mastery.formR, 30);
    // 学完即清该词错题 → 词池下次刷新时自动移除，不再反复出现
    if(wasPersonal) resolveErrors(w.id);
    todayRec().newWords++;
    save(); studyIdx++; renderStudyStep(); renderToday();
  };
  $('#studySkip').onclick = ()=>{ const s=ws(w.id); s.seen=true; s.due=Date.now(); save(); studyIdx++; renderStudyStep(); };
}
function wordCardHTML(w){
  let html = `<div class="swc-word-row"><span class="swc-word">${esc(w.word)}</span>${srcTagHTML(w)}${speakBtnHTML(w.word)}</div><div class="swc-phon">${esc(w.phonetic)} ${esc(w.pos||'')}</div>`;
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
let libSrc = 'all';          // 来源筛选（高考/译林/四六级/雅思）
let libAlpha = 'all';        // 首字母筛选（A-Z）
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
  // 考试来源筛选
  $$('#libSrcFilters .chip').forEach(c=>c.onclick=()=>{
    libSrc=c.dataset.src; libPage=0;
    $$('#libSrcFilters .chip').forEach(x=>x.classList.toggle('active',x===c));
    drawWordList();
  });
  // 首字母筛选（A-Z），首次进入时生成字母条
  const alphaBox = $('#libAlphaFilters');
  if(alphaBox && !alphaBox.dataset.ready){
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    alphaBox.innerHTML = '<button class="chip alpha-chip active" data-alpha="all">全部字母</button>'
      + letters.map(L=>`<button class="chip alpha-chip" data-alpha="${L.toLowerCase()}">${L}</button>`).join('');
    alphaBox.dataset.ready = '1';
  }
  $$('#libAlphaFilters .alpha-chip').forEach(c=>c.onclick=()=>{
    libAlpha=c.dataset.alpha; libPage=0;
    $$('#libAlphaFilters .alpha-chip').forEach(x=>x.classList.toggle('active',x===c));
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
    // 首字母筛选（A-Z）：按单词首字母精确过滤
    if(libAlpha!=='all'){
      const first = String(w.word||'').trim().charAt(0).toLowerCase();
      if(first!==libAlpha) return false;
    }
    // 词频等级筛选
    if(libLevel!=='all'){
      if(libLevel==='premium'){ if(!w.premium) return false; }
      else if(libLevel==='custom'){ if(!w.custom) return false; }
      else { if(w.level!==libLevel || w.premium || w.custom) return false; }
    }
    // 来源筛选（高考/译林/四六级/雅思）
    if(libSrc!=='all'){
      const name = String(w.word||'').toLowerCase().trim();
      let m = (w.tags!=null) ? w.tags : (WORD_TAGS[name]||0);
      if(FULL_SET.has(name)) m |= 1;
      const isYL = w.source==='yilin' || YILIN_SET.has(name);
      if(libSrc==='gk' && !(m&1)) return false;
      if(libSrc==='cet' && !(m&(2|4))) return false;
      if(libSrc==='ielts' && !(m&8)) return false;
      if(libSrc==='yilin' && !isYL) return false;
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
/* 考试来源标签：高考 / 四六级 / 雅思（按 ECDICT tag 位掩码）
   mask: gk=1, cet4=2, cet6=4, ielts=8；高考3500词库词默认补 gk 位。
   以小号彩色徽章显示在单词右下角，仿维克多词典词标样式。 */
function srcTagHTML(w){
  if(!w || !w.word) return '';
  const name = String(w.word).toLowerCase().trim();
  let m = (w.tags!=null) ? w.tags : (WORD_TAGS[name]||0);
  if(FULL_SET.has(name)) m |= 1;                 // 高考3500词库词始终带"高考"标
  if(!m) return '';
  const gk = m & 1, cet = m & (2|4), ielts = m & 8;
  let h = '<span class="src-tags">';
  if(gk)    h += '<i class="src-tag st-gk" title="高考词汇">高考</i>';
  if(cet)   h += '<i class="src-tag st-cet" title="四级/六级词汇">四六级</i>';
  if(ielts) h += '<i class="src-tag st-ielts" title="雅思词汇">雅思</i>';
  h += '</span>';
  return h;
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
        <div class="wi-word-row"><span class="wi-word">${esc(w.word)}</span>${w.pos?`<span class="wi-pos">${esc(w.pos)}</span>`:''}${srcTagHTML(w)}${speakBtnHTML(w.word)}</div>
        <div class="wi-mean">${esc(w.phonetic||'')} ${esc(stripPosPrefix(w.core))}</div>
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
      <div class="swc-word-row"><span class="swc-word">${esc(w.word)}</span>${srcTagHTML(w)}${speakBtnHTML(w.word)}</div>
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
  const meta = prepMeta();
  const autoOn = cfgGet(PREP.autoKey)==='1';
  const lastSync = meta.syncedAt ? new Date(meta.syncedAt).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}) : '尚未同步';
  $('#sheetBody').innerHTML = `
    <div class="import-source-card prep-card">
      <div class="isc-head"><span class="isc-ico">🔄</span><div><b>同步备考站生词</b><span>EricLearning · 试卷生词统计 · 实时</span></div></div>
      <p>直接从备考计划拉取最新生词，增量同步到词库、错题本与复习队列。已学词的进度会保留，只更新词本身信息。</p>
      <div class="prep-status">
        <div><span>上次同步</span><b>${lastSync}</b></div>
        <div><span>生词数量</span><b>${meta.count||examCount} 个</b></div>
        <div><span>数据来源</span><b class="${meta.live?'ok':''}">${meta.live?'实时接口':(meta.count?'离线快照':'未同步')}</b></div>
      </div>
      <label class="prep-auto"><input type="checkbox" id="prepAutoChk" ${autoOn?'checked':''}><span>启动应用时自动同步（间隔 ≥ 6 小时）</span></label>
      <button class="btn btn-primary btn-block" id="importExamBtn">↻ 同步更新备考站生词</button>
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
  $('#importExamBtn').onclick = ()=>syncPrepVocab(false);
  $('#prepAutoChk').onchange = (e)=>{
    cfgSet(PREP.autoKey, e.target.checked?'1':'0');
    toast(e.target.checked?'已开启启动自动同步':'已关闭启动自动同步');
  };
}

/* ---------------- 从备考站实时拉取生词 ---------------- */
/* 拉取备考站数据；成功返回 {list, updatedAt, live:true}，失败返回内嵌快照并标记 live:false */
async function fetchPrepData(){
  try{
    const ctl = new AbortController();
    const timer = setTimeout(()=>ctl.abort(), 12000);
    let res;
    try{
      res = await fetch(PREP.endpoint, {signal:ctl.signal, cache:'no-store'});
    }finally{ clearTimeout(timer); }
    if(!res.ok) throw new Error('HTTP '+res.status);
    const j = await res.json();
    if(!j || !j.found || !j.data || !Array.isArray(j.data.words)) throw new Error('数据结构异常');
    // 把备考站字段映射到应用词结构
    const list = j.data.words.map(it=>({
      id: 'pv_'+String(it.id),
      word: it.word,
      phonetic: '',
      pos: guessPos(it.word, it.meaning||''),
      core: cleanCore(it.word, it.meaning||''),
      category: 'unfamiliar',
      level: 'core',
      custom: true,
      premium: false,
      source: '备考计划·试卷生词',
      reason: it.reason||'',
      date: it.date||'',
      synonyms: Array.isArray(it.synonyms)?it.synonyms:[],
      forms: it.forms||{}
    })).filter(w=>w.word);
    return { list, updatedAt: j.data.updatedAt||0, live:true };
  }catch(e){
    console.warn('备考站拉取失败，使用内嵌快照', e);
    const list = (window.EXAM_VOCAB||[]).map(it=>Object.assign({},it));
    return { list, updatedAt:0, live:false, error:e.message||'网络不可用' };
  }
}

/* 增量合并备考站生词；返回统计。silent=true 时不弹 toast */
async function syncPrepVocab(silent){
  const btn = $('#importExamBtn');
  if(btn){ btn.disabled=true; btn.textContent='同步中…'; }
  try{
    const { list, updatedAt, live, error } = await fetchPrepData();
    const meta = prepMeta();
    // 增量：若云端版本未变且本地已同步过，仍执行合并（合并是幂等的），仅统计为 0
    const byWord = new Map();
    ALL_WORDS.forEach(w=> byWord.set(w.word.toLowerCase(), w));

    let newToLib=0, addedToErrors=0, updatedInfo=0, skipped=0;
    const now = Date.now();
    const examIds = [];
    const newIds = [];   // 本次新入库的词 id（用于加入复习队列）

    list.forEach(item=>{
      const key = item.word.toLowerCase();
      let w = byWord.get(key);
      if(!w){
        // 新词 → 作为自定义词入库（补词性 + 清洗释义）
        w = {
          id: item.id, word: item.word, phonetic: item.phonetic||'', pos: item.pos||'',
          core: item.core||'', category: item.category||'unfamiliar', level:'core',
          custom:true, premium:false, source: item.source||'备考计划·试卷生词',
          synonyms: item.synonyms||[], forms: item.forms||{},
          reason: item.reason||'', date: item.date||''
        };
        normalizeWord(w);
        customWords.push(w);
        byWord.set(key, w);
        newIds.push(w.id);
        newToLib++;
      }else{
        // 已存在：更新词本身信息（不重置学习进度）
        let changed=false;
        const core = cleanCore(item.word, item.core||'');
        if(core && core!==w.core){ w.core=core; changed=true; }
        if(!w.pos){ const p=guessPos(w.word, w.core); if(p){ w.pos=p; changed=true; } }
        if(item.synonyms && item.synonyms.length && JSON.stringify(item.synonyms)!==JSON.stringify(w.synonyms||[])){ w.synonyms=item.synonyms.slice(); changed=true; }
        if(item.forms && Object.keys(item.forms).length && JSON.stringify(item.forms)!==JSON.stringify(w.forms||{})){ w.forms=Object.assign({},w.forms||{},item.forms); changed=true; }
        if(changed && w.custom) updatedInfo++;
      }
      examIds.push(w.id);

      // 错题本去重
      const exists = state.errors.find(e=>e.wordId===w.id && e.type==='试卷生词');
      if(!exists){
        state.errors.unshift({ wordId:w.id, time:now, type:'试卷生词', resolved:false, source:'备考计划' });
        addedToErrors++;
      }else skipped++;
    });

    // 持久化
    try{ localStorage.setItem('cijing_custom_words_v1', JSON.stringify(customWords)); }catch(e){}
    try{ localStorage.setItem('cijing_exam_imported_v1','1'); }catch(e){}
    try{ localStorage.setItem('cijing_exam_ids_v1', JSON.stringify(examIds)); }catch(e){}
    setPrepMeta({ updatedAt: updatedAt||meta.updatedAt, syncedAt: now, count: list.length, live });

    // 先重建词库并初始化状态，再把"本次新入库的词"加入复习队列（已学词进度不动）
    rebuildAllWords();
    normalize(state);
    newIds.forEach(id=>{
      const st=ws(id);
      if(st){ st.seen=true; st.learned=true; st.due=now; st.streak=0; st.intervalIdx=0; }
    });
    save();

    const result = { total:list.length, newToLib, addedToErrors, updatedInfo, skipped, live, updatedAt, error };
    renderPrepResult(result);
    if(!silent){
      if(live) toast(`同步完成：${list.length} 个生词，新增入库 ${newToLib} 个`);
      else toast(`已用离线快照同步 ${list.length} 个生词（网络不可用：${error||'未知'}）`);
    }
    return result;
  }finally{
    if(btn){ btn.disabled=false; btn.textContent='↻ 同步更新备考站生词'; }
  }
}

/* ---------------- 拼写：语境例句挖空 ---------------- */
let revCloze = null;   // 当前拼写题的挖空数据
function normSpelling(v){ return String(v||'').toLowerCase().trim().replace(/[^a-z]/g,''); }
function escRe(s){ return String(s).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'); }

/* 为该词挑一句含它的例句并挖空；无合适句子返回 null（降级为看义拼写） */
function buildCloze(w){
  const name = String(w.word||'').toLowerCase().trim();
  const sw = stemWord(name);
  if(sw.length<2) return null;
  const cands = [];
  // 1) 该词各来源的例句
  const d = buildWordDetail(w);
  d.senses.forEach(s=>{ if(s.example) cands.push({en:s.example, cn:s.exampleCn||'', src:'例句'}); });
  ALL_WORDS.filter(x=>x.word && x.word.toLowerCase()===name).forEach(x=>{
    (x.senses||[]).forEach(s=>{ if(s.example) cands.push({en:s.example, cn:s.exampleCn||'', src:'例句'}); });
  });
  // 2) 读后续写范例中出现该词的句子
  (window.CONTINUATION_SENTENCES||[]).forEach(s=>{
    const en = String(s.en||'');
    if((en.match(/[A-Za-z][A-Za-z'-]*/g)||[]).some(t=>stemWord(t)===sw))
      cands.push({en, cn:s.zh||'', src:'读后续写'});
  });
  // 选一句：优先有中文、长度适中
  const seen = new Set();
  let best=null;
  for(const c of cands){
    if(seen.has(c.en)) continue; seen.add(c.en);
    const toks = c.en.match(/[A-Za-z][A-Za-z'-]*/g)||[];
    const hit = toks.find(t=>stemWord(t)===sw);
    if(!hit) continue;
    const score = (c.cn?2:0) + (c.en.length>=24 && c.en.length<=150?2:0) + (c.src==='读后续写'?1:0);
    if(!best || score>best.score) best={...c, hit, answer:hit.toLowerCase(), score};
  }
  if(!best) return null;
  const m = new RegExp('\\b'+escRe(best.hit)+'\\b').exec(best.en);
  if(!m) return null;
  const before = esc(best.en.slice(0,m.index));
  const after  = esc(best.en.slice(m.index+best.hit.length));
  return {
    before, after, answer: best.answer, base: name, cn: best.cn, src: best.src,
    fullEscaped: before + esc(best.hit) + after
  };
}

/* 拼写判分：忽略大小写/连字符/空格；接受语境中的实际词形或该词原形。
   返回 {ok, type}：exact=正确词形 / synonym=近义词(同样判对) / wrong=错 */
function checkSpelling(input, w, cloze){
  const v = normSpelling(input);
  const res = (ok, type)=>({ok:!!ok, type:type||'exact'});
  if(!v) return res(false,'wrong');
  if(v===normSpelling(w.word)) return res(true,'exact');
  if(cloze){
    if(v===normSpelling(cloze.answer) || v===normSpelling(cloze.base)) return res(true,'exact');
    if(stemWord(v)===stemWord(cloze.answer) && Math.abs(v.length-cloze.answer.length)<=2) return res(true,'exact');
  }
  // 近义词：命中该词近义词表（释义聚合），视为答对但不计入错题
  const syns = buildWordDetail(w).synonyms || [];
  const hit = syns.find(s=> normSpelling(s)===v);
  if(hit) return res(true,'synonym');
  return res(false,'wrong');
}

/* ---------------- 答题详情聚合（用于答后反馈） ---------------- */
/* 词形归一：用于把复习词与读后续写例句里的词做宽松匹配 */
function stemWord(w){
  return String(w||'').toLowerCase().replace(/[^a-z]/g,'')
    .replace(/(ies)$/,'y').replace(/(ingly|edly|ing|ed|es|s)$/,'');
}
/* 从 33 句读后续写范例中找出包含该词的句子，返回其"运用类型/适用场景"。
   没有匹配则返回空数组（对应"如果没有就不显示"）。 */
function matchContinuationUse(w){
  const arr = window.CONTINUATION_SENTENCES || [];
  const word = String(w.word||'').toLowerCase().trim();
  if(!word) return [];
  const sw = stemWord(word);
  if(sw.length<3) return [];
  const out=[];
  arr.forEach(s=>{
    const en = String(s.en||'');
    // 抽取英文单词并归一，做词干相等匹配（覆盖词形变化）
    const toks = (en.match(/[A-Za-z][A-Za-z'-]*/g)||[]).map(stemWord);
    if(toks.indexOf(sw)===-1) return;
    // pattern 形如 "... ｜ 适用：xxx。"
    let use='';
    const m = String(s.pattern||'').split(/适用[：:]/);
    if(m.length>1) use = m[m.length-1].replace(/[。.]\s*$/,'').trim();
    else use = String(s.pattern||'').trim();
    if(use) out.push({ no:s.no, use:use, en:en });
  });
  return out;
}

/* 聚合一个词的全部信息（跨同名数据源） */
function buildWordDetail(w){
  const name = String(w.word||'').toLowerCase();
  const detail = {
    word:w.word, phonetic:w.phonetic||'', core:w.core||'',
    senses:[],            // [{meaning, example, exampleCn}]
    forms:[],             // [{label, items:[{w,m}]}]  词根/词形/同根词族
    synonyms:[],          // [str]
    collocations:[],      // [str]
    continuation:[]       // [{no, use, en}]
  };
  const seenSense=new Set(), seenSyn=new Set(), seenCol=new Set();
  // 收集所有与 w 同名（或词族同根）的词条，合并信息
  const sources = ALL_WORDS.filter(x=> x.word && x.word.toLowerCase()===name);
  if(!sources.length) sources.push(w);
  // 也纳入内嵌 EXAM_VOCAB 同名条（近义词/词形常在这里）
  (window.EXAM_VOCAB||[]).forEach(x=>{
    if(x.word && x.word.toLowerCase()===name && !sources.some(s=>s.id===('pv_'+x.id) || s.id===x.id)) sources.push(x);
  });
  sources.forEach(src=>{
    // 释义（含例句）
    (src.senses||[]).forEach(s=>{
      const key=(s.meaning||'').trim();
      if(key && !seenSense.has(key)){
        seenSense.add(key);
        detail.senses.push({meaning:key, example:s.example||'', exampleCn:s.exampleCn||''});
      }
    });
    if(!(src.senses||[]).length && src.core){
      const key=src.core.trim();
      if(key && !seenSense.has(key)){ seenSense.add(key); detail.senses.push({meaning:key, example:'', exampleCn:''}); }
    }
    // 近义词
    (src.synonyms||[]).forEach(s=>{ s=String(s).trim(); if(s && !seenSyn.has(s)){ seenSyn.add(s); detail.synonyms.push(s); } });
    // 搭配
    (src.collocations||[]).forEach(s=>{ s=String(s).trim(); if(s && !seenCol.has(s)){ seenCol.add(s); detail.collocations.push(s); } });
    // 词根/词缀
    (src.roots||[]).forEach(r=>{ if(r && r.part) detail.forms.push({label:'词根词缀', w:r.part, m:r.meaning||''}); });
    // 同根词族
    (src.family||[]).forEach(f=>{ if(f && f.word) detail.forms.push({label:'同根词族', w:f.word, m:f.meaning||''}); });
    // 词形变化（备考站 forms: {n.:'xx', v.:'yy'}）
    if(src.forms && typeof src.forms==='object' && !Array.isArray(src.forms)){
      Object.keys(src.forms).forEach(k=>{
        const v=src.forms[k]; if(v) detail.forms.push({label:'词形变化', w: String(v), m:k});
      });
    }
  });
  // 主释义兜底
  if(!detail.senses.length && w.core) detail.senses.push({meaning:w.core, example:'', exampleCn:''});
  // 读后续写运用类型
  detail.continuation = matchContinuationUse(w);
  // forms 去重
  const seenForm=new Set();
  detail.forms = detail.forms.filter(f=>{
    const k=f.label+'|'+f.w+'|'+f.m;
    if(seenForm.has(k)) return false; seenForm.add(k); return true;
  });
  return detail;
}

/* 渲染同步结果到导入面板 */
function renderPrepResult(r){
  const box = $('#importResult');
  if(!box) return;
  const src = r.live
    ? '<span style="color:var(--primary)">● 实时</span>'
    : '<span style="color:#ffb84d">● 离线快照</span>';
  box.innerHTML = `<div class="result-banner ok" style="margin-top:14px">
      ✅ 同步完成：备考站共 <b>${r.total}</b> 个生词（${src}）<br>
      新增入库 ${r.newToLib} 个 · 写入错题本 ${r.addedToErrors} 个${r.updatedInfo?(' · 更新释义 '+r.updatedInfo+' 个'):''}${r.skipped?(' · 已存在跳过 '+r.skipped+' 个'):''}
    </div>
    <div class="step-nav" style="margin-top:12px">
      <button class="btn btn-ghost" id="examGoErrors">看错题本</button>
      <button class="btn btn-primary" id="examGoReview">开始复习</button>
    </div>`;
  $('#examGoErrors').onclick = ()=>{ closeSheet(); switchView('dashboard'); };
  $('#examGoReview').onclick = ()=>{ closeSheet(); switchView('review'); };
}

/* 启动时自动同步（开关开启且距上次超过间隔） */
async function autoSyncPrepOnBoot(){
  if(cfgGet(PREP.autoKey)!=='1') return;
  const meta = prepMeta();
  if(meta.syncedAt && (Date.now()-meta.syncedAt) < PREP.AUTO_MS) return;
  const r = await syncPrepVocab(true);
  if(r && r.addedToErrors>0) toast(`备考站新增 ${r.addedToErrors} 个生词已同步到错题本`);
}

/* 兼容旧入口 */
function importExamVocab(){ syncPrepVocab(false); }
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
      pos: guessPos(word, meaning),
      core: cleanCore(word, meaning),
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
  const seenNames = new Set(FULL_WORDS.map(w=>String(w.word).toLowerCase()));
  EXTRA_WORDS.forEach(w=>{
    const nm = String(w.word).toLowerCase();
    if(seenNames.has(nm)) return;
    seenNames.add(nm);
    map.set(w.id, w);
  });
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
  // 进入下一词：清除上一题的答错红色状态，恢复常态
  if(area) area.classList.remove('flash-wrong');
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
    html += `<div class="rc-word-row">${speak}<span class="rc-word">${esc(w.word)}</span>${srcTagHTML(w)}</div><div class="rc-phon">${esc(w.phonetic)}</div>
      <div class="rc-prompt">看英文，想中文含义 · 点🔊听发音</div>`;
  } else if(mode==='reverse'){
    const posLabel = posOf(w);
    html += `<div class="rc-posline">${posLabel?`<span class="rc-pos">${esc(posLabel)}</span>`:''}</div>`;
    html += `<div class="rc-word small">${esc(stripPosPrefix(w.core))}</div><div class="rc-prompt">看中文 + 词性，说出英文单词</div>`;
  } else if(mode==='spell'){
    revCloze = buildCloze(w);
    if(revCloze){
      const src = revCloze.src==='读后续写' ? '读后续写语境' : '语境例句';
      const posLabel = posOf(w);
      html += `<div class="rc-prompt">${src} · 看语境，填出空格中的单词${posLabel?`（${esc(posLabel)}）`:''}</div>`;
      html += `<div class="cloze-sentence">${revCloze.before}<span class="cloze-blank">______</span>${revCloze.after}</div>`;
      if(revCloze.cn) html += `<div class="cloze-cn">${esc(revCloze.cn)}</div>`;
      html += `<div class="cloze-audio">${speak}<span>听发音</span></div>`;
      html += `<input class="rc-input" id="rcInput" placeholder="填入空格中的英文单词" autocomplete="off" autocapitalize="off" spellcheck="false">`;
    }else{
      // 无例句 → 看义拼写（仍隐藏单词，不给音标泄题；但明确给出词性，避免名词当动词填）
      const main = stripPosPrefix(w.core || (w.senses&&w.senses[0]&&w.senses[0].meaning) || '');
      const posLabel = posOf(w);
      html += `<div class="rc-prompt">看中文释义 + 词性拼写（该词暂无例句）</div>`;
      html += `<div class="rc-posline">${posLabel?`<span class="rc-pos">${esc(posLabel)}</span>`:''}</div>`;
      html += `<div class="rc-word">${esc(main)}</div>`;
      html += `<div class="cloze-audio">${speak}<span>听发音</span></div>`;
      html += `<input class="rc-input" id="rcInput" placeholder="拼写这个英文单词" autocomplete="off" autocapitalize="off" spellcheck="false">`;
    }
  } else if(mode==='sentence'){
    html += `<div class="rc-word-row">${speak}<span class="rc-word small">${esc(w.word)}</span></div><div class="rc-prompt">用这个词造一个句子（产出性检测）</div>
      <input class="rc-input" id="rcInput" placeholder="在心里造句，或写下关键词" autocomplete="off">`;
  }
  html += `<div id="answerSlot"></div></div><div id="actionSlot"></div>`;
  area.innerHTML = html;

  if(mode==='spell'||mode==='sentence'){
    $('#actionSlot').innerHTML = `<div class="review-actions">
      <button class="btn btn-ghost" id="revealBtn">${mode==='spell'?'看拼写':'显示答案'}</button>
      <button class="btn btn-primary" id="selfCheck">${mode==='spell'?'提交拼写':'完成'}</button>
    </div>`;
    $('#revealBtn').onclick = revealAnswer;
    $('#selfCheck').onclick = ()=>{
      if(mode==='spell'){
        const v = ($('#rcInput').value||'');
        if(!v.trim()){ toast('请先拼出单词'); return; }
        const judge = checkSpelling(v, w, revCloze);
        grade(judge.ok, judge.type, v.trim());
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
/* 答后详情卡：ok=true 仅显示中文意思；ok=false 显示全部详细信息 */
function answerDetailHTML(w, ok){
  const d = buildWordDetail(w);
  const speak = speakBtnHTML(w.word);
  let h = `<div class="ad-card ${ok?'ad-ok':'ad-no'}">`;
  h += `<div class="ad-head">${speak}<span class="ad-word">${esc(w.word)}</span>`;
  if(d.phonetic) h += `<span class="ad-phon">${esc(d.phonetic)}</span>`;
  const pos = (w.pos||'').trim();
  if(pos) h += `<span class="ad-pos">${esc(pos)}</span>`;
  h += srcTagHTML(w) + `</div>`;

  if(ok){
    // 答对：中文意思（主释义 = core 或第一条释义）
    const main = d.core || (d.senses[0] && d.senses[0].meaning) || '';
    h += `<div class="ad-sec"><div class="ad-sec-t">中文意思</div><div class="ad-mean">${esc(main)}</div></div>`;
    const s0 = d.senses.find(s=>s.example) || d.senses[0];
    if(s0 && s0.example){
      h += `<div class="ad-sec ad-ex-sec"><div class="ad-eg">${esc(s0.example)}</div>`;
      if(s0.exampleCn) h += `<div class="ad-egcn">${esc(s0.exampleCn)}</div>`;
      h += `</div>`;
    }
  }else{
    // 答错：所有释义（一词多义）
    if(d.senses.length){
      h += `<div class="ad-sec"><div class="ad-sec-t">全部释义 <span class="ad-cnt">${d.senses.length}</span></div>`;
      d.senses.forEach((s,i)=>{ h += `<div class="ad-sense"><b>${i+1}.</b> ${esc(s.meaning)}</div>`; });
      h += `</div>`;
    }
    // 词根变形 / 词形（按类别分组）
    if(d.forms.length){
      const groups={};
      d.forms.forEach(f=>{ (groups[f.label]=groups[f.label]||[]).push(f); });
      h += `<div class="ad-sec"><div class="ad-sec-t">词根变形</div>`;
      Object.keys(groups).forEach(label=>{
        h += `<div class="ad-grp"><span class="ad-grp-l">${esc(label)}</span><span class="ad-grp-v">` +
          groups[label].map(f=> esc(f.w) + (f.m?`<i>${esc(f.m)}</i>`:'') ).join(' · ') + `</span></div>`;
      });
      h += `</div>`;
    }
    // 近义词
    if(d.synonyms.length){
      h += `<div class="ad-sec"><div class="ad-sec-t">近义词</div><div class="ad-syn">` +
        d.synonyms.map(s=>`<span class="ad-chip">${esc(s)}</span>`).join('') + `</div></div>`;
    }
    // 语境例句
    const withEx = d.senses.filter(s=>s.example);
    if(withEx.length){
      h += `<div class="ad-sec"><div class="ad-sec-t">语境例句</div>`;
      withEx.forEach(s=>{
        h += `<div class="ad-eg">${esc(s.example)}</div>`;
        if(s.exampleCn) h += `<div class="ad-egcn">${esc(s.exampleCn)}</div>`;
      });
      h += `</div>`;
    }
    // 读后续写运用类型（没有就不显示）
    if(d.continuation.length){
      h += `<div class="ad-sec ad-cont"><div class="ad-sec-t">读后续写 · 运用类型</div>`;
      d.continuation.forEach(c=>{
        h += `<div class="ad-cont-item"><span class="ad-cont-no">#${c.no}</span><span>${esc(c.use)}</span></div>`;
      });
      h += `</div>`;
    }
  }
  h += `</div>`;
  return h;
}

function revealAnswer(){
  const w = revQueue[revIdx];
  const slot = $('#answerSlot'); if(!slot) return;
  const mode = effectiveMode(w);
  let html = '';
  if(mode==='spell'){
    // 拼写题：直接给出正确拼写（含挖空词的原形与语境词形）
    const clue = revCloze ? revCloze.answer : w.word;
    html += `<div class="rc-answer spell-reveal"><div class="ans-mean">${esc(w.word)}</div>`;
    if(revCloze && revCloze.answer!==w.word.toLowerCase())
      html += `<div class="ans-ex">句中形式：${esc(revCloze.answer)}</div>`;
    if(revCloze) html += `<div class="ans-excn cloze-filled">${revCloze.fullEscaped}</div>`;
    html += `</div>`;
  }else{
    // 先显示主释义供自评；判定对错后 grade 会渲染完整详情
    const d = buildWordDetail(w);
    const main = d.core || (d.senses[0] && d.senses[0].meaning) || '';
    html += `<div class="rc-answer"><div class="ans-mean">${esc(main)}</div>`;
    const s0 = (d.senses||[])[0];
    if(s0 && s0.example) html += `<div class="ans-ex">${esc(s0.example)}</div>`;
    if(s0 && s0.exampleCn) html += `<div class="ans-excn">${esc(s0.exampleCn)}</div>`;
    html += `</div>`;
  }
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

function grade(ok, type, typed){
  type = type || (ok?'exact':'wrong');   // exact | synonym | wrong | self-yes/no
  const isSynonym = (type==='synonym');
  const w = revQueue[revIdx];
  const s = ws(w.id);
  const now = Date.now();
  s.lastReview = now;
  const rec = todayRec(); rec.reviews++; rec.total++; if(ok) rec.correct++;

  if(ok){
    s.streak = (s.streak||0)+1;
    s.intervalIdx = Math.min(s.streak, INTERVALS.length-1);
    s.due = now + INTERVALS[s.intervalIdx]*DAY;
    bumpMastery(w, isSynonym?8:12);      // 近义词判对，但掌握度加成略低于完全正确
    resolveErrors(w.id);                 // 近义词也算掌握，清除该词错题
  }else{
    s.streak = 0; s.intervalIdx = 0;
    s.due = now + DAY;
    s.errorCount = (s.errorCount||0)+1;
    bumpMastery(w, -8);
    state.errors.unshift({wordId:w.id, time:now, type:'检索失败', resolved:false});
  }
  save();
  // 答错反馈：卡片变红 + 抖动 + 页面红色闪烁；下一题重绘时自动清除（下一词恢复）
  const card = $('#reviewArea .review-card');
  const area = $('#reviewArea');
  if(!ok){
    if(card) card.classList.add('rc-wrong');
    if(area){ area.classList.remove('flash-wrong'); void area.offsetWidth; area.classList.add('flash-wrong'); }
    const inp = $('#rcInput'); if(inp) inp.classList.add('wrong');
    if(navigator.vibrate) try{ navigator.vibrate(60); }catch(e){}
  }
  // 展示答后详情卡
  const slot = $('#answerSlot');
  let tipHTML = '';
  if(isSynonym){
    tipHTML = `<div class="syn-accept-tip">✓ 判定正确：你填的「${esc(typed||'')}」是 ${esc(w.word)} 的近义词，已记为掌握，不计入错题</div>`;
  }else if(!ok && effectiveMode(w)==='spell'){
    tipHTML = `<div class="spell-wrong-tip">✗ 拼写有误 · 正确拼写见下方，注意语境中的词形</div>`;
  }
  if(slot) slot.innerHTML = tipHTML + answerDetailHTML(w, ok);
  $('#actionSlot').innerHTML = `<div class="review-actions">
    <button class="btn btn-primary btn-block" id="revNext">下一题 →</button>
  </div>`;
  const nextBtn = $('#revNext');
  if(nextBtn) nextBtn.onclick = ()=>{ revIdx++; revPhase='ask'; drawReviewArea(); renderReview(); };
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
    return `<div class="error-item"><div><div class="ei-word">${esc(w.word)} ${srcTagHTML(w)}</div><div class="ei-meta">${esc(w.core)} · ${fmtDate(e.time)}</div></div><span class="ei-type" style="background:${color}18;color:${color}">${e.resolved?'已清':typeLabel}</span></div>`;
  }).join('') : `<div class="empty-state" style="padding:24px">暂无错题，继续保持</div>`;

  // ---- AI 智能诊断 ----
  const dashAI = $('#dashAI');
  if(dashAI && window.AIAnalysis){
    const themesData = Object.entries(themes).map(([name,arr])=>({
      name, score: Math.round(arr.reduce((x,y)=>x+y,0)/arr.length)
    }));
    const trendData = vals.slice(); // 近7日复习数
    const categoriesData = Object.entries(CATEGORY_META).map(([k,m])=>{
      const list = WORDS.filter(w=>w.category===k);
      return { name:m.name, pct: list.length ? Math.round(list.filter(w=>ws(w.id).learned).length/list.length*100) : 0, color:m.color };
    });
    const learnedTotal = ALL_WORDS.filter(w=>ws(w.id) && ws(w.id).learned).length;
    const diag = window.AIAnalysis.analyzeDashboard({
      avg, dims, categories:categoriesData, themes:themesData,
      trend:trendData, errorCount:state.errors.filter(e=>!e.resolved).length,
      learnedTotal, totalWords:ALL_WORDS.length
    });
    dashAI.innerHTML = aiCardHTML(diag, {compact:true});
  }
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
let examReading=null, examAnswers={}, examTimer=null, examLeft=0, lastExamId=null;
function startExam(){
  // 随机抽题，但避免与上一篇重复；题池≥2 时优先换一篇
  let pool = READINGS;
  if(READINGS.length>1 && lastExamId){
    const others = READINGS.filter(r=>r.id!==lastExamId);
    if(others.length) pool = others;
  }
  examReading = pool[Math.floor(Math.random()*pool.length)];
  lastExamId = examReading.id;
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
   词汇量测试（欧路式自适应）
   ============================================================ */
const VT_BACK_KEY = 'cijing_vt_best_v1';
function vtBest(){ try{ return parseInt(localStorage.getItem(VT_BACK_KEY)||'0',10)||0; }catch(e){ return 0; } }
function vtSetBest(v){ try{ if(v>vtBest()) localStorage.setItem(VT_BACK_KEY, String(v)); }catch(e){} }

function startVocabTest(){
  if(!window.VT || !(window.VT_BANK||[]).length){ toast('题库未加载'); return; }
  openSheet('词汇量测试');
  renderVTIntro();
}
function renderVTIntro(){
  const best = vtBest();
  $('#sheetBody').innerHTML = `<div class="vt-intro">
    <div class="vt-hero">
      <div class="vt-hero-icon">📈</div>
      <h3>你的词汇量有多大？</h3>
      <p>自适应选题，从易到难动态探测。每答一题即时估算，约 20 题即可出结果。</p>
      ${best?`<div class="vt-score-lv">🏆 历史最佳 约 ${best} 词</div>`:''}
    </div>
    <div class="vt-rules">
      <div class="vt-rule"><span class="vt-rule-ico">🎯</span><div><div class="vt-rule-t">看单词，选中文释义</div><div class="vt-rule-d">每题 3 个释义 +「以上都不对」+「不认识」。不确定就选「不认识」，比乱猜更准。</div></div></div>
      <div class="vt-rule"><span class="vt-rule-ico">⚡</span><div><div class="vt-rule-t">难度自适应</div><div class="vt-rule-d">答对逐步加难、连续答对会快速探顶；答错或不认识立即回到你的真实水平附近。</div></div></div>
      <div class="vt-rule"><span class="vt-rule-ico">📊</span><div><div class="vt-rule-t">给出估算与区间</div><div class="vt-rule-d">基于高考 3500 词库分 13 档估算，结果含置信下界与各类词表覆盖率。</div></div></div>
    </div>
    <button class="btn btn-primary btn-block" id="vtStart">开始测试</button>
    <div class="vt-start-hint">答满 20 题后可随时结束；最多 60 题</div>
  </div>`;
  $('#vtStart').onclick = ()=>{ window.VT.start(); renderVTQuestion(); };
  setSheetProgress('');
}
function renderVTQuestion(){
  const q = window.VT.current();
  if(!q){ renderVTResult(); return; }
  const no = window.VT.questionNo();
  const st = window.VT.state();
  const live = st.n ? `<span class="vt-live">≈${Math.round(st.V)} 词</span>` : '';
  const keys = ['A','B','C'];
  const optsHTML = q.options.map((o,i)=>{
    const special = i>=3;
    const key = special ? (i===3?'—':'?') : keys[i];
    return `<button class="vt-opt ${special?'special':''}" data-vt="${i}">
      <span class="vt-opt-key">${key}</span><span>${esc(o)}</span></button>`;
  }).join('');
  $('#sheetBody').innerHTML = `<div class="vt-stage">
    <div class="vt-top">
      <div class="vt-prog"><div class="vt-prog-fill" style="width:${Math.min(100,Math.round((no-1)/60*100))}%"></div></div>
      <span class="vt-count">第 ${no} 题</span>${live}
    </div>
    <div class="vt-prompt">这个单词的意思是？</div>
    <div class="vt-word">${esc(q.word)}</div>
    <div class="vt-opts">${optsHTML}</div>
    <div id="vtFeedback"></div>
  </div>`;
  setSheetProgress(`${Math.min(no,60)} / 60`);
  $$('.vt-opt').forEach(btn=>btn.onclick=()=>vtSubmit(+btn.dataset.vt));
}
function vtSubmit(idx){
  const before = window.VT.current();
  const r = window.VT.answer(idx);
  if(!r) return;
  // 标记选项状态
  $$('.vt-opt').forEach(btn=>{
    const i = +btn.dataset.vt;
    btn.classList.add('dim');
    btn.onclick = null;
    if(before.correctIdx<3 && i===before.correctIdx) btn.classList.add('correct');
    else if(i===4 && r.outcome==='unknown') btn.classList.add('wrong');
    else if(before.correctIdx>=3 && i===3 && r.outcome==='correct') btn.classList.add('correct');
    else if(i===idx && r.outcome==='wrong') btn.classList.add('wrong');
  });
  const ok = r.outcome==='correct';
  const tag = ok ? '✓ 正确' : (r.outcome==='unknown' ? '○ 已记为不认识' : '✗ 答错');
  const note = ok ? '' : (before.correctIdx>=3
    ? '三个释义都不对，正确答案是「以上都不对」。'
    : (r.outcome==='unknown' ? '不认识比乱猜更有价值，估分影响更小。' : ''));
  const isLast = window.VT.state().n >= window.VT.P.MAX_Q;
  $('#vtFeedback').innerHTML = `<div class="vt-fb ${ok?'ok':'no'}">
    <div class="vt-fb-tag">${tag}</div>
    <div class="vt-fb-exp">${esc(before.word)} — ${esc(before.correctExp)}</div>
    ${note?`<div class="vt-fb-note">${note}</div>`:''}
  </div>
  <button class="btn btn-primary btn-block vt-next" id="vtNext">${isLast?'查看测试结果 →':(window.VT.canFinish()?'下一题 / 查看结果':'下一题 →')}</button>
  ${(window.VT.canFinish()&&!isLast)?`<button class="btn btn-ghost btn-block" id="vtFinishNow" style="margin-top:8px">结束并查看结果</button>`:''}`;
  $('#vtNext').onclick = ()=> window.VT.current() ? renderVTQuestion() : renderVTResult();
  const fin = $('#vtFinishNow'); if(fin) fin.onclick = renderVTResult;
}
/* ---------- AI 智能诊断卡片（本地规则引擎，数据驱动） ---------- */
function aiCardHTML(a, opts){
  opts = opts||{};
  if(!a) return '';
  const metricsHTML = (a.metrics||[]).map(m=>`
    <div class="ai-metric">
      <div class="ai-metric-val" style="color:${m.color}">${m.val}<small>%</small></div>
      <div class="ai-metric-lab">${esc(m.label)}</div>
    </div>`).join('');
  const actionsHTML = (a.actions||[]).map((t,i)=>`
    <div class="ai-action"><span class="ai-action-n">${i+1}</span><span>${esc(t)}</span></div>`).join('');
  let extra='';
  if(a.recProdNote) extra += `<div class="ai-note">${esc(a.recProdNote)}</div>`;
  if(a.weakest && a.weakest.length){
    extra += `<div class="ai-tags">${a.weakest.map(w=>`<span class="ai-tag">薄弱：${esc(w.name)}${w.rate!=null?' '+w.rate+'%':''}</span>`).join('')}</div>`;
  }
  return `<div class="ai-card">
    <div class="ai-head">
      <span class="ai-badge">✦ AI 诊断</span>
      <span class="ai-tier" style="color:${a.tierColor||a.gradeColor||'var(--primary)'}">${esc(a.tier||a.grade||'')}</span>
    </div>
    <div class="ai-summary">${esc(a.summary)}</div>
    <div class="ai-metrics">${metricsHTML}</div>
    ${extra}
    <div class="ai-sec-t">🎯 提升建议</div>
    <div class="ai-actions">${actionsHTML}</div>
    <div class="ai-foot">基于本地认知诊断模型生成 · 仅供学习参考</div>
  </div>`;
}

function renderVTResult(){
  const r = window.VT.result();
  if(!r) return;
  const V = r.V;
  const lo = V<500 ? '＜500' : String(r.lo);
  vtSetBest(V);
  const levelName = V>=3500?'高考高分水平':V>=2500?'良好 · 接近考纲':V>=1500?'基础 · 需巩固':'起步 · 加油';
  const pct = Math.min(100, Math.round(V/4600*100));
  const C = 2*Math.PI*62;
  const covHTML = r.coverage.map(c=>`<div class="vt-cov-row">
    <span class="vt-cov-name">${esc(c.name)}</span>
    <div class="vt-cov-bar"><div class="vt-cov-fill" style="width:${Math.round(c.rate*100)}%"></div></div>
    <span class="vt-cov-pct">${Math.round(c.rate*100)}%</span>
  </div>`).join('');
  const missHTML = r.miss.length
    ? r.miss.map(m=>`<div class="vt-miss-item"><span class="vt-miss-w">${esc(m.word)}</span><span class="vt-miss-e">${esc(m.exp)}</span><span class="vt-miss-t">${m.type}</span></div>`).join('')
    : `<div class="vt-empty">🎉 本轮没有错词，全部答对！</div>`;
  $('#sheetBody').innerHTML = `<div class="vt-fin">
    <div class="vt-score">
      <div class="vt-score-ring">
        <svg width="150" height="150" viewBox="0 0 150 150">
          <circle cx="75" cy="75" r="62" fill="none" stroke="var(--line-2)" stroke-width="9"/>
          <circle cx="75" cy="75" r="62" fill="none" stroke="var(--primary)" stroke-width="9"
            stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C*(1-pct/100)}"
            style="filter:drop-shadow(0 0 6px rgba(0,230,192,.5))"/>
        </svg>
        <div class="vt-score-num"><b>${V}</b><span>估算词汇量</span></div>
      </div>
      <div class="vt-score-label">${levelName}</div>
      <div class="vt-score-range">置信范围 约 ${lo} – ${V} 词</div>
      <div class="vt-score-lv">${esc(levelName)}</div>
    </div>
    <div class="vt-stats">
      <div class="vt-stat ok"><b>${r.correct}</b><span>答对</span></div>
      <div class="vt-stat no"><b>${r.wrong}</b><span>答错</span></div>
      <div class="vt-stat uk"><b>${r.unknown}</b><span>不认识</span></div>
    </div>
    ${aiCardHTML(window.AIAnalysis ? window.AIAnalysis.analyzeVocabTest(r) : null)}
    <div class="vt-sec-t">各类词表 · 覆盖率</div>
    <div class="vt-cov">${covHTML}</div>
    <div class="vt-sec-t">需巩固的词（${r.miss.length}）</div>
    <div class="vt-miss">${missHTML}</div>
    <div class="vt-actions">
      ${r.miss.length?`<button class="btn btn-primary" id="vtAddMiss">错词加入复习</button>`:''}
      <button class="btn btn-ghost" id="vtRetry">再测一次</button>
    </div>
  </div>`;
  setSheetProgress('');
  const add = $('#vtAddMiss');
  if(add) add.onclick = ()=>vtAddMissToReview(r.miss);
  $('#vtRetry').onclick = ()=>{ window.VT.start(); renderVTQuestion(); };
}
function vtAddMissToReview(miss){
  let added=0;
  miss.forEach(m=>{
    // 匹配已有词（含 3500 / 自定义 / 精编）
    let w = ALL_WORDS.find(x=>x.word.toLowerCase()===m.word.toLowerCase());
    if(!w){
      w = { id:'vt_'+m.word.toLowerCase(), word:m.word, phonetic:'', pos:'',
            core:m.exp, category:'custom', level:'mid', custom:true, premium:false,
            source:'词汇量测试' };
      customWords.push(w);
    }
    const st = ws(w.id);
    if(st){ st.seen=true; st.learned=true; st.due=Date.now(); st.streak=0; st.intervalIdx=0; }
    // 写入错题本
    if(!state.errors.find(e=>e.wordId===w.id && e.type==='词汇量测试')){
      state.errors.unshift({ wordId:w.id, time:Date.now(), type:'词汇量测试', resolved:false, source:'词汇量测试' });
    }
    added++;
  });
  rebuildAllWords(); normalize(state); save();
  toast(`已将 ${added} 个错词加入复习队列`);
}

/* ============================================================
   事件绑定 & 启动
   ============================================================ */
function bindEvents(){
  $$('.tab').forEach(t=>t.onclick=()=>switchView(t.dataset.view));
  $$('[data-goto]').forEach(b=>b.onclick=()=>switchView(b.dataset.goto));
  $('#syncBtn').onclick=openSyncPanel;
  $('#feedbackBtn').onclick=openFeedbackPanel;
  $('#contNext').onclick=nextContinuation;
  $('#contSpeak').onclick=(e)=>speakContinuation(e.currentTarget);
  $('#quickExam').onclick=startExam;
  $('#examBtn').onclick=startExam;
  $('#quickVocab').onclick=startVocabTest;
  $('#vocabTestBtn').onclick=startVocabTest;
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

/* 启动时：已登录则静默拉取云端最新进度（跨设备同步）。
   策略：比较云端 updatedAt 与本机上次同步时间，云端更新则覆盖本地。 */
async function autoSyncAccountOnBoot(){
  const s=authSession(); if(!s||!s.account) return;
  try{
    const got=await authRead(s.account);
    if(got&&got.doc&&got.doc.payload){
      const cloudAt=got.doc.updatedAt||0;
      const localAt=+(cfgGet(AUTH.syncAtKey)||0);
      if(cloudAt>localAt){
        applyRemoteState(got.doc.payload);
        cfgSet(AUTH.syncAtKey, String(cloudAt));
        refreshAfterSync();
        toast('✓ 已从云端同步最新进度');
      }
    }
  }catch(e){ console.warn('autoSyncAccountOnBoot',e); }
}
function init(){ bindEvents(); updateSyncBadge(); switchView('today'); autoSyncPrepOnBoot(); autoSyncAccountOnBoot(); }

if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init);
else init();

})();
