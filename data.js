/* ============================================================
   词库数据 — 覆盖五类"不认识"卡点
   category: new(完全不认识) | morph(变形) | poly(一词多义)
             | unfamiliar(熟词生义) | confuse(易混淆)
   词例与例句均取自高考真题语境与调研报告列举案例
   ============================================================ */

const WORDS = [
  /* ---------- 1. 完全不认识（new）：关键词法 + 语境句 ---------- */
  {
    id: 'n01', word: 'ubiquitous', phonetic: '/juːˈbɪkwɪtəs/', pos: 'adj.', category: 'new', theme: '社会', freq: 3,
    core: '无处不在的，随处可见的',
    senses: [
      { meaning: '无处不在的，普遍存在的', example: 'Smartphones have become ubiquitous in modern life.', exampleCn: '智能手机在现代生活中已变得无处不在。' }
    ],
    keyword: 'you-big-wit → 你变大了、无处不在 → ubiquitous',
    collocations: ['ubiquitous presence 无处不在的存在', 'ubiquitous computing 普适计算'],
    tip: '高频词，值得花 5 分钟深层加工。关键词法是"脚手架"，随复测次数增加逐步撤除。'
  },
  {
    id: 'n02', word: 'elaborate', phonetic: '/ɪˈlæbərət/', pos: 'adj./v.', category: 'new', theme: '学术', freq: 3,
    core: '精心制作的；详细阐述',
    senses: [
      { meaning: '精心制作的；详尽的', example: 'The scientists designed an elaborate experiment to test the theory.', exampleCn: '科学家设计了一个精心周密的实验来验证该理论。' },
      { meaning: '详细阐述（elaborate on）', example: 'Could you elaborate on your proposal?', exampleCn: '你能详细说明一下你的提议吗？' }
    ],
    keyword: 'e-labor-ate → 付出 labor（劳动）精心做成 → 精心的',
    collocations: ['elaborate on 详述', 'elaborate plan 周密的计划'],
    tip: '注意形容词与动词两种用法，重音位置不同。'
  },
  {
    id: 'n03', word: 'resilient', phonetic: '/rɪˈzɪliənt/', pos: 'adj.', category: 'new', theme: '心理', freq: 2,
    core: '有韧性的，能迅速恢复的',
    senses: [
      { meaning: '有韧性的；适应力强的', example: 'Resilient children are better able to cope with setbacks.', exampleCn: '有韧性的孩子更能应对挫折。' }
    ],
    keyword: 're-sil-ient → re（回）+ sil（跳）→ 能弹回来 → 有韧性的',
    collocations: ['resilient economy 有韧性的经济', 'emotionally resilient 情绪复原力强'],
    tip: '名词形式 resilience 是阅读高频词。'
  },
  {
    id: 'n04', word: 'ambiguous', phonetic: '/æmˈbɪɡjuəs/', pos: 'adj.', category: 'new', theme: '学术', freq: 2,
    core: '模棱两可的，含糊不清的',
    senses: [
      { meaning: '模棱两可的，有多种解释的', example: 'His answer was deliberately ambiguous.', exampleCn: '他的回答故意含糊其辞。' }
    ],
    keyword: 'ambi（两边）+ gu（走）→ 两边都能走 → 模棱两可',
    collocations: ['ambiguous statement 含糊的陈述', 'ambiguous attitude 暧昧的态度'],
    tip: 'ambi- 表"两边"，如 ambivalent（矛盾的）。'
  },
  {
    id: 'n05', word: 'inevitable', phonetic: '/ɪnˈevɪtəbl/', pos: 'adj.', category: 'new', theme: '社会', freq: 3,
    core: '不可避免的，必然发生的',
    senses: [
      { meaning: '不可避免的，必然的', example: 'Change is inevitable in a rapidly developing society.', exampleCn: '在快速发展的社会中，变化是不可避免的。' }
    ],
    keyword: 'in（不）+ evit（避免）+ able → 不可避免的',
    collocations: ['inevitable outcome 必然的结果', 'it is inevitable that 不可避免的是'],
    tip: '副词 inevitably 常用于句首作评注性状语。'
  },
  {
    id: 'n06', word: 'profound', phonetic: '/prəˈfaʊnd/', pos: 'adj.', category: 'new', theme: '学术', freq: 2,
    core: '深刻的，深远的',
    senses: [
      { meaning: '深刻的；意义深远的', example: 'The book had a profound influence on his thinking.', exampleCn: '这本书对他的思想产生了深远的影响。' }
    ],
    keyword: 'pro（向前）+ found（底）→ 深到底 → 深刻的',
    collocations: ['profound impact 深远影响', 'profound respect 深深的敬意'],
    tip: '与 deep 搭配不同，profound 多修饰抽象影响。'
  },
  {
    id: 'n07', word: 'deteriorate', phonetic: '/dɪˈtɪəriəreɪt/', pos: 'v.', category: 'new', theme: '环境', freq: 2,
    core: '恶化，变坏',
    senses: [
      { meaning: '恶化，退化', example: 'Air quality has deteriorated sharply over the past decade.', exampleCn: '过去十年空气质量急剧恶化。' }
    ],
    keyword: 'deterior（更坏）+ ate → 变得更坏 → 恶化',
    collocations: ['deteriorate rapidly 迅速恶化', 'health deteriorates 健康恶化'],
    tip: '名词形式 deterioration 常见于环境类阅读。'
  },
  {
    id: 'n08', word: 'meticulous', phonetic: '/məˈtɪkjələs/', pos: 'adj.', category: 'new', theme: '人物', freq: 1,
    core: '一丝不苟的，极度细致的',
    senses: [
      { meaning: '一丝不苟的，极其仔细的', example: 'She kept meticulous records of every experiment.', exampleCn: '她对每一次实验都做了极其细致的记录。' }
    ],
    keyword: 'metic（小心）+ ulous → 小心翼翼的 → 一丝不苟',
    collocations: ['meticulous planning 周密的计划', 'meticulous attention to detail 对细节一丝不苟'],
    tip: '低频但描写人物品质时高频出现。'
  },

  /* ---------- 2. 变形不认识（morph）：词族聚类 + 词根词缀 ---------- */
  {
    id: 'm01', word: 'act', phonetic: '/ækt/', pos: 'v./n.', category: 'morph', theme: '词族', freq: 5,
    core: '行动；表演（词根 act = 做）',
    senses: [
      { meaning: '行动；表演', example: 'We must act quickly to protect the environment.', exampleCn: '我们必须迅速行动保护环境。' }
    ],
    roots: [{ part: 'act', meaning: '做、行动' }, { part: '-ion', meaning: '名词后缀' }, { part: '-ive', meaning: '形容词后缀' }, { part: 'inter-', meaning: '互相' }],
    family: [
      { word: 'action', meaning: 'n. 行动' }, { word: 'active', meaning: 'adj. 积极的' },
      { word: 'activity', meaning: 'n. 活动' }, { word: 'activate', meaning: 'v. 激活' },
      { word: 'interaction', meaning: 'n. 互动' }, { word: 'react', meaning: 'v. 反应' }
    ],
    tip: '屈折变化（acts/acted/acting）不需专门记；派生变化需显式学习。检测标准：给出词根能列举 3 个派生词。'
  },
  {
    id: 'm02', word: 'develop', phonetic: '/dɪˈveləp/', pos: 'v.', category: 'morph', theme: '词族', freq: 5,
    core: '发展，开发（词根velop = 包裹展开）',
    senses: [
      { meaning: '发展；开发；培养', example: 'The company plans to develop new technology.', exampleCn: '公司计划开发新技术。' }
    ],
    roots: [{ part: 'de-', meaning: '去除、向下' }, { part: 'velop', meaning: '包裹' }, { part: '-ment', meaning: '名词后缀' }, { part: 'under-', meaning: '不足、在下' }, { part: 're-', meaning: '再' }],
    family: [
      { word: 'development', meaning: 'n. 发展' }, { word: 'developer', meaning: 'n. 开发者' },
      { word: 'developing', meaning: 'adj. 发展中的' }, { word: 'underdeveloped', meaning: 'adj. 欠发达的' },
      { word: 'redevelopment', meaning: 'n. 再开发' }
    ],
    tip: '-ment 把动词变名词；under- 表"不足"。大词族学习效果优于孤立记忆。'
  },
  {
    id: 'm03', word: 'employ', phonetic: '/ɪmˈplɔɪ/', pos: 'v.', category: 'morph', theme: '词族', freq: 4,
    core: '雇用；使用（词根ploy = 使用）',
    senses: [
      { meaning: '雇用；使用', example: 'The factory employs over 500 workers.', exampleCn: '这家工厂雇用了 500 多名工人。' }
    ],
    roots: [{ part: 'em-', meaning: '使' }, { part: 'ploy', meaning: '使用' }, { part: '-ee', meaning: '被动者' }, { part: '-er', meaning: '主动者' }, { part: 'un-', meaning: '不' }],
    family: [
      { word: 'employee', meaning: 'n. 雇员' }, { word: 'employer', meaning: 'n. 雇主' },
      { word: 'employment', meaning: 'n. 就业' }, { word: 'unemployment', meaning: 'n. 失业' },
      { word: 'employable', meaning: 'adj. 可雇用的' }
    ],
    tip: '-ee 表被动（被雇的人），-er 表主动（雇人的人）——这是区分关键。'
  },
  {
    id: 'm04', word: 'predict', phonetic: '/prɪˈdɪkt/', pos: 'v.', category: 'morph', theme: '词族', freq: 4,
    core: '预测（词根dict = 说）',
    senses: [
      { meaning: '预言，预测', example: ' Experts predict a warmer climate.', exampleCn: '专家预测气候将变暖。' }
    ],
    roots: [{ part: 'pre-', meaning: '提前' }, { part: 'dict', meaning: '说' }, { part: '-able', meaning: '能…的' }, { part: 'un-', meaning: '不' }],
    family: [
      { word: 'prediction', meaning: 'n. 预测' }, { word: 'predictable', meaning: 'adj. 可预测的' },
      { word: 'unpredictable', meaning: 'adj. 不可预测的' }, { word: 'predictor', meaning: 'n. 预测指标' }
    ],
    tip: '考场遇到 unpredictable：un(不)+pre(前)+dict(说)+able → 不能提前说出的 → 不可预测的。'
  },
  {
    id: 'm05', word: 'compete', phonetic: '/kəmˈpiːt/', pos: 'v.', category: 'morph', theme: '词族', freq: 4,
    core: '竞争（词根pet = 追求）',
    senses: [
      { meaning: '竞争，比赛', example: 'Small shops find it hard to compete with supermarkets.', exampleCn: '小商店发现很难与超市竞争。' }
    ],
    roots: [{ part: 'com-', meaning: '共同' }, { part: 'pet', meaning: '追求' }, { part: '-ition', meaning: '名词后缀' }, { part: '-ive', meaning: '形容词后缀' }],
    family: [
      { word: 'competition', meaning: 'n. 竞争' }, { word: 'competitive', meaning: 'adj. 竞争的' },
      { word: 'competitor', meaning: 'n. 竞争者' }, { word: 'competence', meaning: 'n. 能力' }
    ],
    tip: '注意 compete 与 complete（完成）拼写相近，勿混。'
  },
  {
    id: 'm06', word: 'significant', phonetic: '/sɪɡˈnɪfɪkənt/', pos: 'adj.', category: 'morph', theme: '词族', freq: 4,
    core: '重要的，显著的（词根sign = 标记）',
    senses: [
      { meaning: '重大的；显著的', example: 'There has been a significant increase in sales.', exampleCn: '销售额有了显著增长。' }
    ],
    roots: [{ part: 'sign', meaning: '标记' }, { part: '-ificant', meaning: '形容词后缀' }, { part: '-ance', meaning: '名词后缀' }],
    family: [
      { word: 'significance', meaning: 'n. 重要性' }, { word: 'significantly', meaning: 'adv. 显著地' },
      { word: 'signify', meaning: 'v. 表示' }, { word: 'signal', meaning: 'n. 信号' }
    ],
    tip: '阅读中 significantly 常修饰数据变化，是趋势判断题信号词。'
  },
  {
    id: 'm07', word: 'create', phonetic: '/kriˈeɪt/', pos: 'v.', category: 'morph', theme: '词族', freq: 4,
    core: '创造（词根cre = 生长、产生）',
    senses: [
      { meaning: '创造，创作', example: 'Artists create works that reflect their times.', exampleCn: '艺术家创作反映时代的作品。' }
    ],
    roots: [{ part: 'cre', meaning: '产生' }, { part: '-tion', meaning: '名词后缀' }, { part: '-ive', meaning: '形容词后缀' }, { part: '-ivity', meaning: '名词后缀' }],
    family: [
      { word: 'creation', meaning: 'n. 创造物' }, { word: 'creative', meaning: 'adj. 有创造力的' },
      { word: 'creativity', meaning: 'n. 创造力' }, { word: 'creator', meaning: 'n. 创造者' }
    ],
    tip: 'cre- 词根也见于 increase（增长）、recreate（再现）。'
  },
  {
    id: 'm08', word: 'capable', phonetic: '/ˈkeɪpəbl/', pos: 'adj.', category: 'morph', theme: '词族', freq: 3,
    core: '有能力的（词根cap = 抓取）',
    senses: [
      { meaning: '有能力的，能胜任的', example: 'She is capable of solving difficult problems.', exampleCn: '她有能力解决难题。' }
    ],
    roots: [{ part: 'cap', meaning: '抓取' }, { part: '-able', meaning: '能…的' }, { part: 'in-', meaning: '不' }, { part: '-ility', meaning: '名词后缀' }],
    family: [
      { word: 'capability', meaning: 'n. 能力' }, { word: 'incapable', meaning: 'adj. 无能力的' },
      { word: 'capacity', meaning: 'n. 容量；能力' }, { word: 'capture', meaning: 'v. 捕获' }
    ],
    tip: 'be capable of 后接名词或动名词。'
  },

  /* ---------- 3. 一词多义（poly）：核心义引申 → 语义网络 ---------- */
  {
    id: 'p01', word: 'cover', phonetic: '/ˈkʌvə(r)/', pos: 'v./n.', category: 'poly', theme: '高频', freq: 5,
    core: '核心画面：把东西罩住',
    rootImage: '一把盖子罩住物体 —— 所有义项都从"罩住"引申而来',
    senses: [
      { meaning: '覆盖（罩住表面）', example: 'Snow covered the ground.', exampleCn: '雪覆盖了地面。', link: '罩住桌面' },
      { meaning: '涵盖，包括（罩住内容）', example: 'The course covers five topics.', exampleCn: '这门课程涵盖五个主题。', link: '罩住内容' },
      { meaning: '报道（罩住一个事件）', example: 'The journalist covered the event.', exampleCn: '记者报道了这一事件。', link: '罩住一场比赛' },
      { meaning: '支付（罩住一笔开支）', example: 'The insurance covers the cost.', exampleCn: '保险支付了这笔费用。', link: '罩住一笔开支' }
    ],
    tip: '四个义项共用一个"罩住"的画面，比散着背省一半力气。检测：给 3 个句子能说出各义项及内在联系。'
  },
  {
    id: 'p02', word: 'book', phonetic: '/bʊk/', pos: 'n./v.', category: 'poly', theme: '高频', freq: 5,
    core: '核心画面：装订好的本子',
    rootImage: '一本装订好的册子 —— 引申出"记录/预订"',
    senses: [
      { meaning: '书，本子', example: 'She wrote her ideas in a notebook.', exampleCn: '她把想法写在笔记本里。', link: '本义' },
      { meaning: '预订（把名字记进本子）', example: 'We booked a table for two.', exampleCn: '我们预订了一张两人桌。', link: '记入册子' }
    ],
    tip: '熟词生义高频：book a ticket/flight = 订票/订航班。'
  },
  {
    id: 'p03', word: 'long', phonetic: '/lɒŋ/', pos: 'adj./v.', category: 'poly', theme: '高频', freq: 4,
    core: '核心画面：距离/时间上的"长"',
    rootImage: '长度延伸 —— 引申为"渴望"（心伸长了）',
    senses: [
      { meaning: '长的（距离/时间）', example: 'It was a long journey.', exampleCn: '这是一段漫长的旅程。', link: '本义' },
      { meaning: '渴望（long for）', example: 'They longed for peace.', exampleCn: '他们渴望和平。', link: '心伸长→渴望' }
    ],
    tip: '动词 long for = 渴望，是熟词生义考点。'
  },
  {
    id: 'p04', word: 'charge', phonetic: '/tʃɑːdʒ/', pos: 'v./n.', category: 'poly', theme: '高频', freq: 5,
    core: '核心画面：装填（把东西装进去）',
    rootImage: '往里装东西 —— 装电/装货/装责任/装指控',
    senses: [
      { meaning: '收费（往账单里装金额）', example: 'The hotel doesn\'t charge for breakfast.', exampleCn: '酒店不收早餐费。', link: '装金额' },
      { meaning: '充电（往电池里装电）', example: 'Remember to charge your phone.', exampleCn: '记得给手机充电。', link: '装电' },
      { meaning: '指控（把罪名加上去）', example: 'He was charged with theft.', exampleCn: '他被指控犯有盗窃罪。', link: '装罪名' },
      { meaning: '负责（in charge of 掌管）', example: 'She is in charge of the department.', exampleCn: '她掌管这个部门。', link: '装责任' }
    ],
    tip: 'be charged with = 被指控（不是"充电"）；take charge of = 掌管（不是"收费"）。'
  },
  {
    id: 'p05', word: 'address', phonetic: '/əˈdres/', pos: 'n./v.', category: 'poly', theme: '高频', freq: 4,
    core: '核心画面：指向某人某处',
    rootImage: '把话/信指向对象 —— 指地址/指人演讲/指问题处理',
    senses: [
      { meaning: '地址', example: 'Please write your address clearly.', exampleCn: '请写清你的地址。', link: '指向地点' },
      { meaning: '演讲，讲话（指向听众）', example: 'The president addressed the nation.', exampleCn: '总统向全国发表讲话。', link: '指向听众' },
      { meaning: '处理，解决（指向问题）', example: 'We must address this issue urgently.', exampleCn: '我们必须紧急处理这个问题。', link: '指向问题' }
    ],
    tip: 'address 作动词"处理"是 writing 高分表达，替换 deal with。'
  },
  {
    id: 'p06', word: 'figure', phonetic: '/ˈfɪɡə(r)/', pos: 'n./v.', category: 'poly', theme: '高频', freq: 4,
    core: '核心画面：数字/形象',
    rootImage: '一个"形" —— 数字之形/人物之形/身形/想出来的形',
    senses: [
      { meaning: '数字，数据', example: 'The figures show a clear trend.', exampleCn: '数据呈现出明显趋势。', link: '数字之形' },
      { meaning: '人物，人士', example: 'He is a key figure in the company.', exampleCn: '他是公司的关键人物。', link: '人物之形' },
      { meaning: '弄清楚（figure out）', example: 'I can\'t figure out the answer.', exampleCn: '我想不出答案。', link: '在脑中成形' }
    ],
    tip: 'figure out = 弄明白，写作/阅读高频短语。'
  },

  /* ---------- 4. 熟词生义（unfamiliar）：真题驱动 + 语境对比 ---------- */
  {
    id: 'u01', word: 'hit', phonetic: '/hɪt/', pos: 'v./n.', category: 'unfamiliar', theme: '熟词生义', freq: 5,
    core: '熟义：打 | 生义：使遭受 / 轰动',
    senses: [
      { meaning: '打（熟义）', example: 'He hit the ball hard.', exampleCn: '他用力击球。' },
      { meaning: '使遭受，袭击（生义）', example: 'The earthquake hit the city.', exampleCn: '地震袭击了这座城市。' },
      { meaning: '轰动一时的成功（生义）', example: 'The song was a big hit.', exampleCn: '这首歌大获成功。' }
    ],
    examTip: '语境判定：主语是灾难/疾病 → "袭击、使遭受"；a big hit → "热门、成功"。',
    tip: '检测标准：看到高考阅读语境，5 秒内判断是哪个义项。'
  },
  {
    id: 'u02', word: 'save', phonetic: '/seɪv/', pos: 'v./prep.', category: 'unfamiliar', theme: '熟词生义', freq: 4,
    core: '熟义：拯救 | 生义：除……之外',
    senses: [
      { meaning: '拯救，挽救（熟义）', example: 'The doctor saved his life.', exampleCn: '医生救了他的命。' },
      { meaning: '节省（生义）', example: 'Carpooling saves money.', exampleCn: '拼车省钱。' },
      { meaning: '除……之外（save for，生义）', example: 'All is lost, save for hope.', exampleCn: '除希望外，一切皆失。' }
    ],
    examTip: 'save for = except for，书面语，文学类阅读中出现。',
    tip: '搭配锁定：save money 节省；save for 除……之外。'
  },
  {
    id: 'u03', word: 'sound', phonetic: '/saʊnd/', pos: 'n./v./adj.', category: 'unfamiliar', theme: '熟词生义', freq: 5,
    core: '熟义：声音 | 生义：听起来 / 健全的',
    senses: [
      { meaning: '声音（熟义）', example: 'I heard a strange sound.', exampleCn: '我听到一个奇怪的声音。' },
      { meaning: '听起来（系动词，生义）', example: 'That sounds interesting.', exampleCn: '那听起来很有趣。' },
      { meaning: '健全的、完好的（生义）', example: 'He is of sound mind.', exampleCn: '他神志健全。' }
    ],
    examTip: 'sound 作系动词后接形容词（sound good），不接副词。sound sleep = 酣睡。',
    tip: '高考约 179 个高频熟词生义之一，四大路径：意象延伸/搭配锁定/词性转换/语境对冲。'
  },
  {
    id: 'u04', word: 'well', phonetic: '/wel/', pos: 'adv./n./v.', category: 'unfamiliar', theme: '熟词生义', freq: 4,
    core: '熟义：好 | 生义：井 / 涌出',
    senses: [
      { meaning: '好地（熟义）', example: 'She sings well.', exampleCn: '她唱得好。' },
      { meaning: '井，泉水（生义）', example: 'They dug a well for water.', exampleCn: '他们挖了一口井取水。' },
      { meaning: '涌出（生义）', example: 'Tears welled up in her eyes.', exampleCn: '泪水涌上她的眼眶。' }
    ],
    examTip: 'well up =（液体/情绪）涌出，文学描写高频。',
    tip: '词性转换是熟词生义的核心考点。'
  },
  {
    id: 'u05', word: 'appreciate', phonetic: '/əˈpriːʃieɪt/', pos: 'v.', category: 'unfamiliar', theme: '熟词生义', freq: 4,
    core: '熟义：欣赏/感激 | 生义：增值 / 理解',
    senses: [
      { meaning: '欣赏；感激（熟义）', example: 'I appreciate your help.', exampleCn: '我感激你的帮助。' },
      { meaning: '增值（生义）', example: 'The value of the house has appreciated.', exampleCn: '这栋房子升值了。' },
      { meaning: '理解，意识到（生义）', example: 'We appreciate the need for change.', exampleCn: '我们理解变革的必要性。' }
    ],
    examTip: '经济类阅读中 appreciate = 升值，反义 depreciate = 贬值。',
    tip: '注意与熟义方向相反的"增值"义项。'
  },
  {
    id: 'u06', word: 'commit', phonetic: '/kəˈmɪt/', pos: 'v.', category: 'unfamiliar', theme: '熟词生义', freq: 4,
    core: '熟义：承诺 | 生义：犯（罪）/ 投入',
    senses: [
      { meaning: '承诺，保证（熟义）', example: 'They committed to the plan.', exampleCn: '他们承诺执行该计划。' },
      { meaning: '犯（罪、错）（生义）', example: 'He committed a crime.', exampleCn: '他犯了罪。' },
      { meaning: '投入（资源）（生义）', example: 'The company committed funds to research.', exampleCn: '公司投入资金支持研究。' }
    ],
    examTip: 'commit a crime 犯罪；be committed to 致力于/投入。',
    tip: '搭配锁定是掌握熟词生义的关键。'
  },
  {
    id: 'u07', word: 'pool', phonetic: '/puːl/', pos: 'n./v.', category: 'unfamiliar', theme: '熟词生义', freq: 3,
    core: '熟义：水池 | 生义：集中（资源）',
    senses: [
      { meaning: '水池，池塘（熟义）', example: 'Children played by the pool.', exampleCn: '孩子们在水池边玩耍。' },
      { meaning: '集中（资源、资金）（生义）', example: 'We pooled our money to buy a gift.', exampleCn: '我们把钱凑在一起买礼物。' }
    ],
    examTip: 'pool resources/ideas = 集中资源/集思广益。',
    tip: '语境对冲：主语是人+宾语是资源 → 动词"集中"。'
  },
  {
    id: 'u08', word: 'fast', phonetic: '/fɑːst/', pos: 'adj./adv./v.', category: 'unfamiliar', theme: '熟词生义', freq: 3,
    core: '熟义：快的 | 生义：牢固地 / 禁食',
    senses: [
      { meaning: '快的（熟义）', example: 'He is a fast runner.', exampleCn: '他跑得很快。' },
      { meaning: '牢固地（生义）', example: 'The door was fast shut.', exampleCn: '门关得牢牢的。' },
      { meaning: '禁食（生义）', example: 'They fast during the holiday.', exampleCn: '他们在节日期间禁食。' }
    ],
    examTip: 'hold fast to = 紧紧抓住；fast asleep = 熟睡。',
    tip: '词性转换：fast 可作动词"禁食"。'
  },

  /* ---------- 5. 易混淆（confuse）：区分性特征 + 间隔辨析 ---------- */
  {
    id: 'c01', word: 'quite / quiet', phonetic: '/kwaɪt/ /ˈkwaɪət/', pos: 'adv./adj.', category: 'confuse', theme: '易混', freq: 5,
    core: 'quite = 相当（副词） | quiet = 安静（形容词）',
    senses: [
      { meaning: 'quite：相当，很（副词，修饰形容词/动词）', example: 'It\'s quite cold today.', exampleCn: '今天相当冷。' },
      { meaning: 'quiet：安静的（形容词，修饰名词/作表语）', example: 'Please keep quiet in the library.', exampleCn: '请在图书馆保持安静。' }
    ],
    confuseWith: [
      { word: 'quite', meaning: '相当（副词）', anchor: 'quite 里有个 t → 副词，修饰形容词' },
      { word: 'quiet', meaning: '安静的（形容词）', anchor: 'quiet 没有 t → "安静无声"' }
    ],
    tip: '先分别学牢，1-2 天后再做对比辨析，避免同时学习产生交叉联想干扰。'
  },
  {
    id: 'c02', word: 'adapt / adopt', phonetic: '/əˈdæpt/ /əˈdɒpt/', pos: 'v.', category: 'confuse', theme: '易混', freq: 5,
    core: 'adapt = 适应/改编 | adopt = 采纳/收养',
    senses: [
      { meaning: 'adapt：适应；改编（adaptation）', example: 'Animals adapt to their environment.', exampleCn: '动物适应环境。' },
      { meaning: 'adopt：采纳；收养', example: 'They adopted a new approach.', exampleCn: '他们采用了新方法。' }
    ],
    confuseWith: [
      { word: 'adapt', meaning: '适应（a-dapt）', anchor: 'adapt 有 a → adjust 调整 → 适应' },
      { word: 'adopt', meaning: '采纳/收养（a-dopt）', anchor: 'adopt 有 o → "o！我收养了"' }
    ],
    tip: '检测：完形填空遇到时，能说出选择依据并解释为何不选另一个。'
  },
  {
    id: 'c03', word: 'affect / effect', phonetic: '/əˈfekt/ /ɪˈfekt/', pos: 'v./n.', category: 'confuse', theme: '易混', freq: 5,
    core: 'affect = 影响（动词） | effect = 效果（名词）',
    senses: [
      { meaning: 'affect：影响（动词）', example: 'The weather affected the game.', exampleCn: '天气影响了比赛。' },
      { meaning: 'effect：效果，影响（名词）', example: 'The drug had little effect.', exampleCn: '这种药几乎没什么效果。' }
    ],
    confuseWith: [
      { word: 'affect', meaning: '影响（动词）', anchor: 'affect = A = Action 行动 = 动词' },
      { word: 'effect', meaning: '效果（名词）', anchor: 'effect = E = End 结果 = 名词' }
    ],
    tip: '产出性练习：The weather affected the game\'s effect on the audience.'
  },
  {
    id: 'c04', word: 'rise / raise / arise', phonetic: '/raɪz/ /reɪz/ /əˈraɪz/', pos: 'v.', category: 'confuse', theme: '易混', freq: 4,
    core: 'rise 上升（不及物） | raise 提高（及物） | arise 出现',
    senses: [
      { meaning: 'rise：上升，升起（不及物，无宾语）', example: 'The sun rises in the east.', exampleCn: '太阳从东方升起。' },
      { meaning: 'raise：举起，提高（及物，接宾语）', example: 'They raised prices.', exampleCn: '他们提高了价格。' },
      { meaning: 'arise：出现，产生（问题等）', example: 'New problems arose.', exampleCn: '出现了新问题。' }
    ],
    confuseWith: [
      { word: 'rise', meaning: '上升（不及物）', anchor: 'rise 自己升，后面不接宾语' },
      { word: 'raise', meaning: '提高（及物）', anchor: 'raise 要接宾语：raise prices/hands' },
      { word: 'arise', meaning: '出现', anchor: 'arise 常配 problems/opportunities' }
    ],
    tip: '判断口诀：后面有没有宾语 → 有宾语用 raise。'
  },
  {
    id: 'c05', word: 'lie / lay', phonetic: '/laɪ/ /leɪ/', pos: 'v.', category: 'confuse', theme: '易混', freq: 4,
    core: 'lie 躺/位于 | lay 放置/产卵',
    senses: [
      { meaning: 'lie：躺；位于（不及物）', example: 'He lay on the bed.', exampleCn: '他躺在床上。' },
      { meaning: 'lay：放置；产卵（及物）', example: 'She laid the book on the desk.', exampleCn: '她把书放在桌上。' }
    ],
    confuseWith: [
      { word: 'lie', meaning: '躺/位于（不及物）', anchor: 'lie 自己躺，不接宾语' },
      { word: 'lay', meaning: '放置/产卵（及物）', anchor: 'lay 要放东西，接宾语' },
      { word: 'lie', meaning: '说谎', anchor: 'lie 作"说谎"时规则变化 lied-lied' }
    ],
    tip: '过去式易混：lie(躺)→lay→lain；lay(放)→laid→laid。'
  },
  {
    id: 'c06', word: 'principal / principle', phonetic: '/ˈprɪnsəpl/', pos: 'n./adj.', category: 'confuse', theme: '易混', freq: 3,
    core: 'principal 校长/主要的 | principle 原则',
    senses: [
      { meaning: 'principal：校长；主要的', example: 'The principal announced the news.', exampleCn: '校长宣布了消息。' },
      { meaning: 'principle：原则，原理', example: 'We act on principle.', exampleCn: '我们按原则行事。' }
    ],
    confuseWith: [
      { word: 'principal', meaning: '校长/主要的', anchor: 'principal 结尾 -pal → "伙伴"是校长' },
      { word: 'principle', meaning: '原则', anchor: 'principle 结尾 -ple → "原则"要遵守' }
    ],
    tip: '拼写辨析：both 发音相同，靠结尾字母区分。'
  },
  {
    id: 'c07', word: 'stationary / stationery', phonetic: '/ˈsteɪʃənri/', pos: 'adj./n.', category: 'confuse', theme: '易混', freq: 3,
    core: 'stationary 静止的 | stationery 文具',
    senses: [
      { meaning: 'stationary：静止的，不动的', example: 'The car remained stationary.', exampleCn: '汽车保持静止。' },
      { meaning: 'stationery：文具（纸笔等）', example: 'Buy some stationery for school.', exampleCn: '买些文具上学用。' }
    ],
    confuseWith: [
      { word: 'stationary', meaning: '静止的（adj.）', anchor: 'stAtionAry 有 a → at rest 静止' },
      { word: 'stationery', meaning: '文具（n.）', anchor: 'stAtionEry 有 e → envelope 信封 → 文具' }
    ],
    tip: '同音异义，用锚点词记忆：a=静止，e=文具。'
  },
  {
    id: 'c08', word: 'assure / ensure / insure', phonetic: '/əˈʃʊə(r)/ /ɪnˈʃʊə(r)/', pos: 'v.', category: 'confuse', theme: '易混', freq: 3,
    core: 'assure 使确信 | ensure 确保 | insure 投保',
    senses: [
      { meaning: 'assure：使确信（接人作宾语）', example: 'I assured him of the facts.', exampleCn: '我使他确信这些事实。' },
      { meaning: 'ensure：确保（接事物作宾语）', example: 'We must ensure safety.', exampleCn: '我们必须确保安全。' },
      { meaning: 'insure：给……保险', example: 'The house is insured.', exampleCn: '这栋房子投保了。' }
    ],
    confuseWith: [
      { word: 'assure', meaning: '使确信', anchor: 'assure 后接人：assure sb.' },
      { word: 'ensure', meaning: '确保', anchor: 'ensure 后接事：ensure that...' },
      { word: 'insure', meaning: '投保', anchor: 'insure 与 insurance 保险同根' }
    ],
    tip: '三词同音，看宾语是人还是事来区分。'
  }
];

/* ---------- 真题阅读片段（用于"真题整合"与"考场模拟"） ---------- */
const READINGS = [
  {
    id: 'r1',
    title: 'The Rise of Remote Work',
    theme: '社会',
    text: 'In recent years, remote work has become ubiquitous in many industries. Experts predict that this trend will continue, though some challenges remain. A recent study found that employees who work from home are often more productive, but managers worry about the quality of interaction among team members. To address these concerns, many companies have adopted new strategies to keep their teams connected.',
    questions: [
      { q: 'According to the passage, what does "ubiquitous" (line 1) most likely mean?', options: ['Rare', 'Widespread', 'Expensive', 'Temporary'], answer: 1 },
      { q: 'What is the main concern of managers about remote work?', options: ['Lower productivity', 'Higher costs', 'Poor team interaction', 'Longer working hours'], answer: 2 }
    ],
    targetWords: ['ubiquitous', 'predict', 'interaction', 'address', 'adopt']
  },
  {
    id: 'r2',
    title: 'Protecting Urban Wildlife',
    theme: '环境',
    text: 'As cities expand, the habitats of many animals deteriorate rapidly. Yet some species prove remarkably resilient, adapting to urban life in unexpected ways. Biologists have documented how certain birds have learned to build nests in the most unusual places. Their findings suggest that nature can survive even in the most elaborate human environments, if we make the effort to protect it.',
    questions: [
      { q: 'What does "deteriorate" (line 1) mean in the passage?', options: ['Improve', 'Worsen', 'Remain stable', 'Disappear'], answer: 1 },
      { q: 'Which word best describes the birds mentioned in the passage?', options: ['Fragile', 'Resilient', 'Ambiguous', 'Inevitable'], answer: 1 }
    ],
    targetWords: ['deteriorate', 'resilient', 'adapt', 'elaborate']
  },
  {
    id: 'r3',
    title: 'The Value of Curiosity',
    theme: '教育',
    text: 'Curiosity is more than a childlike trait; it is a powerful engine of learning. Psychologists have found that when students are genuinely curious, they remember information far better than when they simply memorize it. Curiosity lowers the barrier to difficult material, because the mind is motivated to explore rather than to avoid. Yet schools rarely reward questions—they reward correct answers. If we want students to plunge into new subjects, we must create classrooms where wondering is encouraged and mistakes are treated as evidence of effort, not failure.',
    questions: [
      { q: 'What is the main idea of the passage?', options: ['Memorization is the best way to learn.', 'Curiosity drives deeper learning but is often undervalued.', 'Children are naturally less curious than adults.', 'Schools reward curiosity more than correct answers.'], answer: 1 },
      { q: 'The word "barrier" (line 3) is closest in meaning to ______.', options: ['bridge', 'obstacle', 'motivation', 'surprise'], answer: 1 },
      { q: 'According to the author, how should mistakes be treated?', options: ['As proof of laziness', 'As signs of effort', 'As reasons to give up', 'As things to ignore'], answer: 1 }
    ],
    targetWords: ['curiosity', 'genuinely', 'barrier', 'motivate', 'plunge', 'evidence']
  },
  {
    id: 'r4',
    title: 'Small Habits, Big Changes',
    theme: '心理',
    text: 'Many people believe that lasting change requires dramatic action. In fact, research suggests the opposite. Tiny routines, repeated every day, can reshape behaviour more reliably than occasional bursts of effort. When an action becomes conscious but simple, we no longer need to rely on willpower. Over time, these small choices accumulate into remarkable results. The key is to unlock progress by making the desired behaviour easy to start, so that even on busy days it survives. Big transformations, paradoxically, often begin with the most modest steps.',
    questions: [
      { q: 'What does the author argue about lasting change?', options: ['It needs dramatic action.', 'It comes from small repeated habits.', 'It depends mainly on luck.', 'It is impossible for busy people.'], answer: 1 },
      { q: 'The word "accumulate" (line 5) most nearly means ______.', options: ['disappear', 'build up', 'worsen', 'repeat'], answer: 1 },
      { q: 'Why should a new habit be easy to start?', options: ['So it can survive busy days', 'So it needs more willpower', 'So it becomes dramatic', 'So it is rarely repeated'], answer: 0 }
    ],
    targetWords: ['routine', 'conscious', 'unlock', 'concentrate', 'deliberate', 'accumulate', 'modest']
  },
  {
    id: 'r5',
    title: 'The Science of Gratitude',
    theme: '心理',
    text: 'Gratitude is more than good manners. Studies show that people who regularly reflect on what they are thankful for tend to report better mood and stronger relationships. Writing a short note of thanks can restore a positive perspective even during a difficult week. Interestingly, the benefit comes not from the words themselves but from the act of noticing what we often take for granted. Gratitude does not deny problems; rather, it correspond to a habit of attention that helps us see the whole picture instead of only the gaps.',
    questions: [
      { q: 'According to the passage, where does the benefit of gratitude come from?', options: ['The exact words used', 'Noticing what we overlook', 'Avoiding all problems', 'Receiving thank-you notes'], answer: 1 },
      { q: 'The word "restore" (line 3) is closest in meaning to ______.', options: ['damage', 'bring back', 'hide', 'question'], answer: 1 },
      { q: 'Which statement would the author agree with?', options: ['Gratitude ignores real difficulties.', 'Gratitude is only politeness.', 'Gratitude shapes how we pay attention.', 'Gratitude requires long letters.'], answer: 2 }
    ],
    targetWords: ['grateful', 'correspond', 'mood', 'restore', 'perspective']
  },
  {
    id: 'r6',
    title: 'Rethinking Consumption',
    theme: '社会',
    text: 'Every product we buy carries a hidden cost. From raw materials to delivery, consumption shapes environments and communities far from the checkout counter. As resources become scarce, many people are asking whether a sustainable lifestyle means giving things up. Not necessarily. Buying less, choosing durable goods, and repairing what breaks can be both economical and satisfying. The real challenge is to separate what we genuinely need from what we merely want—a distinction that can transform our relationship with the things we own.',
    questions: [
      { q: 'What is the author\'s attitude toward a sustainable lifestyle?', options: ['It requires constant sacrifice.', 'It is impractical for most people.', 'It can be rewarding as well as economical.', 'It has little effect on the environment.'], answer: 2 },
      { q: 'The word "sustainable" (line 3) most likely means ______.', options: ['able to continue without harm', 'extremely expensive', 'temporary', 'widely advertised'], answer: 0 },
      { q: 'What does the author suggest we should do?', options: ['Buy more durable goods', 'Distinguish needs from wants', 'Ignore hidden costs', 'Replace broken items'], answer: 1 }
    ],
    targetWords: ['consumption', 'sustainable', 'consequence', 'alternative', 'efficient', 'genuine']
  },
  {
    id: 'r7',
    title: 'The Art of Negotiation',
    theme: '社会',
    text: 'Negotiation is often imagined as a battle where one side wins and the other loses. In reality, the most durable agreements are those in which both parties feel heard. Skilled negotiators listen for interests rather than positions, and they look for solutions that create value instead of dividing a fixed pie. Empathy plays a surprising role: understanding the other side\'s genuine concerns makes conflict easier to resolve. A good compromise is not a sign of weakness but evidence of clear thinking about what truly matters.',
    questions: [
      { q: 'What does the passage say about the best negotiations?', options: ['One side must win completely.', 'Both sides feel their interests are heard.', 'They avoid any compromise.', 'They focus only on positions.'], answer: 1 },
      { q: 'The word "empathy" (line 4) is closest in meaning to ______.', options: ['aggression', 'understanding others\' feelings', 'strict logic', 'careless attitude'], answer: 1 },
      { q: 'How does the author view a good compromise?', options: ['As weakness', 'As clever thinking', 'As failure', 'As luck'], answer: 1 }
    ],
    targetWords: ['negotiate', 'compromise', 'empathy', 'conflict', 'genuine', 'evidence']
  }
];

/* 类别元信息 */
const CATEGORY_META = {
  new:        { name: '完全不认识', color: '#ff5c5c', desc: '关键词法 + 语境句，高质量首次编码' },
  morph:      { name: '变形不认识', color: '#ffb000', desc: '词族聚类 + 词根词缀，形态意识训练' },
  poly:       { name: '一词多义',   color: '#00d0ff', desc: '核心义引申，构建语义网络' },
  unfamiliar: { name: '熟词生义',   color: '#b06cff', desc: '真题驱动，搭配锁定 + 语境对比' },
  confuse:    { name: '易混淆',     color: '#00e6c0', desc: '分别学牢后间隔辨析，区分性特征对比' }
};

/* FSRS 简化间隔（天）：索引对应连续答对次数 */
const INTERVALS = [0, 1, 3, 7, 14, 30, 60, 120];

if (typeof window !== 'undefined') {
  window.WORD_DATA = { WORDS, READINGS, CATEGORY_META, INTERVALS };
}
