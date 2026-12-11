/* ============================================================
   词汇量测试核心 — 欧路式自适应题型 + Elo/IRT 动态估分
   ------------------------------------------------------------
   题型：3 个中文释义 + 「以上都不对」+「不认识」（共 5 选项）
   75% 概率把正确释义放入 A/B/C，25% 全是干扰项（答案为"以上都不对"）
   选题：按当前估分选档，连对 4 题探顶，一错即回到前沿
   估分：p=sigmoid((V-T(L))/SCALE)，步长随题量衰减
   "不认识"按 0.625 权重软惩罚；给出单边置信区间下界
   档位与分数尺度适配高考词汇场景（约 0–4200 词）
   ============================================================ */
(function(){
'use strict';

const BANK_RAW = window.VT_BANK || [];
const LEVELS = BANK_RAW.length || 13;

const P = {
  LEVEL_WIDTH: 300, LEVEL_OFFSET: 500, SCALE: 700, K0: 950, TAU: 12,
  UNKNOWN_FACTOR: 0.625, MIN_Q: 20, MAX_Q: 60, INIT_V: 1500, STREAK_PROBE: 4
};
const MAX_V = P.LEVEL_OFFSET + P.LEVEL_WIDTH*LEVELS + 200;   // 约 4400，词库上限

/* 解析题库："word\t释义|word\t释义|..." → [{w,m,pos}] */
const BANK = BANK_RAW.map((str, lvl)=>{
  return String(str||'').split('|').filter(Boolean).map(pair=>{
    const i = pair.indexOf('\t');
    const w = i>=0 ? pair.slice(0,i) : pair;
    const m = i>=0 ? pair.slice(i+1) : '';
    const p = (m.match(/^(n|v|vt|vi|a|ad|adj|adv|prep|conj|pron|art|num|int)\./)||[])[1] || '';
    return { w, m, pos:p, lvl };
  });
});

const GROUPS = [
  { name:'高频核心词', from:0,  to:2  },
  { name:'核心进阶词', from:3,  to:6  },
  { name:'中频进阶词', from:7,  to:9  },
  { name:'高分冲刺词', from:10, to:12 }
];

function T(l){ return P.LEVEL_OFFSET + P.LEVEL_WIDTH*l; }
function sigmoid(x){ return x>=0 ? 1/(1+Math.exp(-x)) : Math.exp(x)/(1+Math.exp(x)); }
function clamp(v,a,b){ return Math.max(a,Math.min(b,v)); }
function levelFor(V){ return clamp(Math.round((V-P.LEVEL_OFFSET)/P.LEVEL_WIDTH), 0, LEVELS-1); }
function shuffle(a){
  const b=a.slice();
  for(let i=b.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); const t=b[i]; b[i]=b[j]; b[j]=t; }
  return b;
}

let S = null;

/* 自适应选档：前沿采样 + 连对探顶 */
function pickLevel(){
  if(S.streak>=P.STREAK_PROBE && S.probe===0){
    S.probe=5; S.probeDir=2; S.streak=0;
  }
  let l;
  if(S.probe>0){
    l = levelFor(S.V) + S.probeDir;
    S.probe--;
    if(S.probe>0) S.probeDir=Math.min(4, S.probeDir+1);
  }else{
    l = levelFor(S.V);
    if(Math.random()<0.15) l=Math.max(0, l-1);   // 偶尔下调一档
  }
  return clamp(l, 0, LEVELS-1);
}

/* 干扰项：同档位，优先同词性 */
function pickDistractors(target, pool, need){
  const out=[], usedM=Object.create(null);
  usedM[target.m]=1;
  const same = shuffle(pool.filter(c=>c.w!==target.w && c.pos===target.pos));
  for(const c of same){ if(out.length>=need) break; if(usedM[c.m]) continue; out.push(c); usedM[c.m]=1; }
  if(out.length<need){
    const any = shuffle(pool.filter(c=>c.w!==target.w));
    for(const c of any){ if(out.length>=need) break; if(usedM[c.m]) continue; out.push(c); usedM[c.m]=1; }
  }
  return out;
}

function makeQuestion(level){
  let pool = BANK[level] || [];
  if(!pool.length) pool = BANK[0];
  // 优先抽未出现过的词
  let target=null, tries=0;
  while(tries++<300){
    const c = pool[Math.floor(Math.random()*pool.length)];
    if(c && !S.used[c.w]){ target=c; break; }
  }
  if(!target){
    outer: for(const arr of BANK){ for(const c of arr){ if(!S.used[c.w]){ target=c; break outer; } } }
  }
  if(!target) target = pool[Math.floor(Math.random()*pool.length)];
  S.used[target.w]=1;

  const includeCorrect = Math.random()<0.75;   // 25% 全是干扰项 → 答案为"以上都不对"
  const dis = pickDistractors(target, pool, 3);
  const dMeans = dis.map(d=>d.m);
  while(dMeans.length<3) dMeans.push('n. 常用释义');

  const options=[];
  let correctIdx;
  if(includeCorrect){
    const right = Math.floor(Math.random()*3);
    const dm = shuffle(dMeans.slice(0,2));
    let k=0;
    for(let i=0;i<3;i++){ options.push(i===right ? target.m : dm[k++]); }
    correctIdx = right;
  }else{
    options.push(dMeans[0], dMeans[1], dMeans[2]);
    correctIdx = 3;
  }
  options.push('以上都不对','不认识');
  return { word:target.w, level, options, correctIdx, correctExp:target.m };
}

function nextQuestion(){
  S.q = makeQuestion(pickLevel());
}

function updateV(V, level, n, outcome){
  const p = sigmoid((V-T(level))/P.SCALE);
  const K = P.K0 / Math.pow(1+n/P.TAU, 1.5);
  if(outcome==='correct') V += K*(1-p);
  else if(outcome==='wrong') V -= K*p;
  else V -= P.UNKNOWN_FACTOR*K*p;
  return clamp(V, 0, MAX_V);
}

function start(){
  S = {
    V:P.INIT_V, n:0, nEff:0, streak:0, probe:0, probeDir:0, q:null,
    used:Object.create(null), log:[],
    known:Array.from({length:LEVELS},()=>({c:0,n:0})), finished:false
  };
  nextQuestion();
  return current();
}
function current(){ return S && S.q ? S.q : null; }
function state(){ return S; }
function questionNo(){ return S ? S.n+1 : 1; }
function canFinish(){ return !!S && S.n>=P.MIN_Q; }

/* 提交答案：optIdx 0..4（4=不认识），返回判分信息供 UI 反馈 */
function answer(optIdx){
  if(!S || S.finished || !S.q) return null;
  optIdx = clamp(Number(optIdx)||0, 0, 4);
  const q = S.q;
  const outcome = optIdx===4 ? 'unknown' : (optIdx===q.correctIdx ? 'correct' : 'wrong');
  const answerExp = q.correctIdx<3 ? q.options[q.correctIdx] : '以上都不对';

  S.V = updateV(S.V, q.level, S.n, outcome);
  S.log.push({
    word:q.word, level:q.level, exp:q.correctExp, answerExp,
    opt:optIdx, outcome, correct:outcome==='correct'
  });
  const k=S.known[q.level]; k.n++; if(outcome==='correct') k.c++;

  if(outcome==='correct'){ S.streak++; S.nEff = S.nEff===0 ? 1 : S.nEff+0.5; }
  else { S.streak=0; S.probe=0; S.nEff = Math.max(1, S.nEff*0.5); }

  S.n++;
  if(S.n>=P.MAX_Q){ S.finished=true; S.q=null; }  // 第60题答完立即清空当前题，强制进入结果页
  else nextQuestion();

  return { outcome, word:q.word, correctExp:q.correctExp, correctIdx:q.correctIdx,
           answerExp, V:Math.round(S.V), n:S.n };
}

/* 结果：词汇量估计、单边置信区间、各档覆盖、错词 */
function result(){
  if(!S) return null;
  const V = Math.round(S.V);
  const delta = clamp(0.8/(2*S.nEff), 0.01, 1);
  const lo = Math.round(V*(1-delta));
  const correct = S.log.filter(x=>x.correct).length;
  const wrong = S.log.filter(x=>x.outcome==='wrong').length;
  const unknown = S.log.filter(x=>x.outcome==='unknown').length;
  // 覆盖率：欧路式模型估计——对每组各档，用最终估分按项目特征曲线算认识概率，
  // 再按该档词数加权平均（而非实测答题率，避免未抽到的档位显示 0%）
  const coverage = GROUPS.map(g=>{
    let sum=0, weight=0;
    for(let l=g.from;l<=g.to;l++){
      const p = sigmoid((V-T(l))/P.SCALE);
      const w = (BANK[l]||[]).length || 1;
      sum += p*w; weight += w;
    }
    return { name:g.name, rate:weight?sum/weight:0, from:g.from, to:g.to };
  });
  const miss=[], seen=Object.create(null);
  S.log.forEach(x=>{
    if(x.correct || seen[x.word]) return;
    seen[x.word]=1;
    miss.push({ word:x.word, exp:x.exp, level:x.level, type:x.outcome==='unknown'?'不认识':'选错' });
  });
  return { V, lo, hi:V, n:S.n, correct, wrong, unknown, coverage, miss, log:S.log.slice() };
}

window.VT = { start, current, answer, result, canFinish, questionNo, state, P, LEVELS, T, levelFor };
})();
