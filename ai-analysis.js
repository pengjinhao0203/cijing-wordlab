/* ============================================================
   本地智能诊断引擎（AI Analysis）
   纯前端规则引擎，无需后端 / API Key，开箱即用。
   基于认知诊断理论（Nation 词汇知识框架 + 高考词汇要求）生成
   数据驱动的个性化分析：水平定位、薄弱维度、成因推断、行动建议。
   ============================================================ */
(function(){
  'use strict';

  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const pct=x=>Math.round(clamp(x,0,1)*100);

  /* ---------- 一、词汇量测试诊断 ---------- */
  // 输入 r = {V, lo, hi, correct, wrong, unknown, coverage:[{name,rate,c,n}], miss:[...], n}
  function analyzeVocabTest(r){
    if(!r) return null;
    const V=r.V||0;
    const total=(r.correct||0)+(r.wrong||0)+(r.unknown||0)||1;
    const acc=(r.correct||0)/total;
    const unkRate=(r.unknown||0)/total;
    const wrongRate=(r.wrong||0)/total;
    const cov=r.coverage||[];
    const byName={}; cov.forEach(c=>byName[c.name]=c.rate);
    // 覆盖率维度：取各档
    const coreRate=byName['高频核心词']!=null?byName['高频核心词']:
                   (cov[0]?cov[0].rate:0);
    const advRate=byName['高分冲刺词']!=null?byName['高分冲刺词']:
                  (cov.length?cov[cov.length-1].rate:0);

    // 水平定位
    let tier, tierDesc, tierColor;
    if(V>=3500){ tier='优秀 · 已达考纲'; tierColor='#00e6c0';
      tierDesc='词汇量已覆盖高考要求，重点转向深度掌握（一词多义、熟词生义、搭配运用）。'; }
    else if(V>=2800){ tier='良好 · 接近考纲'; tierColor='#00d0ff';
      tierDesc='距高考 3500 词不远，补齐中低频词并强化产出能力即可稳步上台阶。'; }
    else if(V>=1800){ tier='基础 · 需巩固'; tierColor='#ffb000';
      tierDesc='已掌握核心高频词，但中频词覆盖不足，是提分空间最大的阶段。'; }
    else if(V>=900){ tier='起步 · 重点突破'; tierColor='#ff8c42';
      tierDesc='高频词尚未完全覆盖，建议优先集中攻克核心 1000 词。'; }
    else { tier='入门 · 系统起步'; tierColor='#ff4d4d';
      tierDesc='建议从最高频词开始，按 SRS 计划每日定量推进，切忌贪多。'; }

    const gap=Math.max(0,3500-V);
    // 答题风格画像
    let style, styleNote;
    if(unkRate>0.4){ style='谨慎型'; styleNote='「不认识」比例较高，作答审慎——这有利于估分准确，但也提示大量词尚未建立识别。'; }
    else if(wrongRate>0.3){ style='自信易错型'; styleNote='错选比例偏高，说明存在「以为认识其实记错」的假性掌握，需重点清理混淆词。'; }
    else if(acc>0.8){ style='稳健型'; styleNote='正确率高且判断果断，词汇基础扎实，可加大难度与产出训练。'; }
    else { style='均衡型'; styleNote='答题分布均衡，词汇水平处于稳步积累阶段。'; }

    // 薄弱维度诊断（基于覆盖率梯度）
    const weak=[];
    if(coreRate<0.8) weak.push({name:'高频核心词',rate:pct(coreRate),level:'high',
      note:'最高频词仍有缺口，这是阅读理解的基础，优先级最高。'});
    if(advRate<0.4) weak.push({name:'高分冲刺词',rate:pct(advRate),level:'mid',
      note:'中低频/拔高词覆盖偏低，影响高分段阅读与完形的细节题。'});
    if(wrongRate>0.25) weak.push({name:'词义精确度',rate:pct(1-wrongRate),level:'high',
      note:'错选多，反映一词多义与熟词生义掌握不牢，易在语境题中失分。'});

    // 行动建议
    const actions=[];
    if(gap>0) actions.push(`目标差距约 ${gap} 词：按每天 30–40 词的 SRS 节奏，约 ${Math.ceil(gap/35)} 天可补齐到考纲线。`);
    if(coreRate<0.8) actions.push('先用「分诊学习 → 高频核心」把最高频词的识别率提到 90% 以上。');
    if(wrongRate>0.25) actions.push('把本轮错词加入复习队列，重点练「看中文释义辨义」，清理假性掌握。');
    if(advRate<0.4 && V>=1800) actions.push('基础稳固后，用「拓展词库（四六级/雅思）」渗透高分阅读词。');
    actions.push('每周复测一次词汇量，观察置信区间下界是否稳定上移——比单次分数更有意义。');

    // 一句话总评
    const summary=`当前估算词汇量约 ${V} 词（${tier}），作答风格偏「${style}」。`+
      (weak.length?`最需优先处理的是「${weak[0].name}」。`:'各项覆盖较均衡，保持节奏即可。');

    return { tier, tierColor, tierDesc, summary, style, styleNote,
      gap, metrics:[
        {label:'答题正确率',val:pct(acc),color:'#00e6c0'},
        {label:'高频词覆盖',val:pct(coreRate),color:'#00d0ff'},
        {label:'高分词覆盖',val:pct(advRate),color:'#b06cff'},
        {label:'诚实作答度',val:pct(unkRate+acc*0.3),color:'#ffb000'}
      ],
      weak, actions };
  }

  /* ---------- 二、看板学习诊断 ---------- */
  // 输入 data = {avg:[6维], dims, categories:[{name,pct,color}], themes:[{name,score}],
  //              trend:[7天复习数], learnedTotal, totalWords, errorCount, streak}
  function analyzeDashboard(d){
    if(!d) return null;
    const totalWords=Number(d.totalWords)||3500;
    const avg=d.avg||[];                 // [formR,formP,meaningR,meaningP,useR,useP]
    const dims=d.dims||[];
    const categories=d.categories||[];
    const themes=d.themes||[];
    const trend=d.trend||[];
    const errorCount=d.errorCount||0;
    const learnedTotal=d.learnedTotal||0;
    const overall=avg.length?Math.round(avg.reduce((a,b)=>(a+(Number(b)||0)),0)/avg.length):0;

    // 六维短板排序
    let dimList=dims.map(([k,n],i)=>({name:n,val:avg[i]||0,key:k}));
    dimList.sort((a,b)=>a.val-b.val);
    const weakest=dimList.slice(0,2);
    const strongest=dimList.slice(-2).reverse();

    // 接受 vs 产出：诊断"能动用"的能力（空数据按 0 处理，避免 NaN）
    const g=i=>Number(avg[i])||0;
    const recv=(g(0)+g(2)+g(4))/3;   // 三接受维度
    const prod=(g(1)+g(3)+g(5))/3;   // 三产出维度
    let recProdNote;
    if(recv-prod>18) recProdNote=`「认识但用不出」明显：接受(${Math.round(recv)}) 远高于产出(${Math.round(prod)})，需加强拼写与造句输出训练。`;
    else if(prod-recv>10) recProdNote=`产出强于接受，说明主动回忆训练到位，注意保持输入面的广度。`;
    else if(overall>60) recProdNote='接受与产出较均衡，词汇知识结构健康，可进入语境化高阶训练。';
    else recProdNote='接受与产出同步偏低，属于投入不足阶段，先保证每日定量完成 SRS 复测。';

    // 五类卡点最弱环节
    let weakCat={name:'—',pct:100};
    categories.forEach(c=>{ if(c.pct<weakCat.pct) weakCat=c; });

    // 主题薄弱环节
    let weakTheme={name:'—',score:100};
    themes.forEach(t=>{ if(t.score<weakTheme.score) weakTheme=t; });

    // 学习势头
    const recent=trend.slice(-3).reduce((a,b)=>a+b,0);
    const earlier=trend.slice(0,3).reduce((a,b)=>a+b,0);
    let momentum;
    if(recent>earlier && recent>0) momentum='上升';
    else if(recent<earlier && earlier>0) momentum='回落';
    else momentum='平稳';

    // 综合等级
    let grade, gradeColor;
    if(overall>=70){ grade='扎实掌握'; gradeColor='#00e6c0'; }
    else if(overall>=45){ grade='稳步构建中'; gradeColor='#00d0ff'; }
    else if(overall>=20){ grade='打基础阶段'; gradeColor='#ffb000'; }
    else { grade='待启动 / 数据不足'; gradeColor='#ff4d4d'; }

    // 建议
    const actions=[];
    if(weakest[0] && weakest[0].val<50) actions.push(`优先补「${weakest[0].name}」（当前 ${weakest[0].val}）：这是六维中最短的板，决定词汇能否真正「会用」。`);
    if(recv-prod>18) actions.push('复习时多用「拼写模式」和「看中文回想英文」，把识别能力转化为产出能力。');
    if(weakCat.pct<60) actions.push(`「${weakCat.name}」类卡点掌握率偏低，建议在分诊学习中集中清理这一类。`);
    if(weakTheme.score<45) actions.push(`「${weakTheme.name}」主题是薄弱区，可结合读后续写例句强化语境记忆。`);
    if(errorCount>10) actions.push(`错题本积压 ${errorCount} 条，建议每天清 5 条，避免遗忘固化。`);
    if(momentum==='回落') actions.push('近三日复习量低于前期，注意保持连续性——间隔复习的稳定性比单日强度更重要。');
    if(learnedTotal>0 && overall<30) actions.push(`已学 ${learnedTotal} 词但掌握度偏低，说明「学过≠学会」，需增加复测轮次而非追求新词数量。`);
    if(!actions.length) actions.push('各项指标健康，保持当前节奏，适当增加读后续写中的主动运用。');

    const summary=`六维综合掌握度 ${overall}，处于「${grade}」阶段。`+
      `最薄弱维度是「${weakest[0]?weakest[0].name:'—'}」，${momentum==='上升'?'近期学习势头上升，继续保持。':momentum==='回落'?'近期复习节奏有所回落。':'近期节奏平稳。'}`;

    return { grade, gradeColor, overall, summary, recProdNote,
      metrics:[
        {label:'六维综合',val:overall,color:'#00e6c0'},
        {label:'接受能力',val:Math.round(recv),color:'#00d0ff'},
        {label:'产出能力',val:Math.round(prod),color:'#b06cff'},
        {label:'已掌握词',val:Math.min(100,Math.round(learnedTotal/totalWords*100)),color:'#ffb000'}
      ],
      weakest, strongest, weakCat, weakTheme, momentum, actions };
  }

  window.AIAnalysis={ analyzeVocabTest, analyzeVocabTestHTML:null,
                      analyzeDashboard, version:'1.0' };
})();
