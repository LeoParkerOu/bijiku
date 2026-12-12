// Stable IDs identify attempts. Keep existing IDs when editing display text.
const subjects = {
  physics: {
    name: "物理",
    intervals: [1, 3, 7, 14, 30, 60],
    instruction:
      "先听学生怎样选对象、切分阶段和判定约束，定位最早用错模型或定理的一步。",
  },
  chemistry: {
    name: "化学",
    intervals: [1, 2, 5, 12, 25, 50],
    instruction:
      "从学生的根据出发，区分宏观现象、粒子变化与符号表示。只追问最早缺失的证据或守恒条件，注意化学式上下标。",
  },
  english: {
    name: "英语",
    intervals: [1, 2, 5, 10, 21, 45],
    instruction:
      "让学生用中文或英文圈出原文依据。优先检查上下文、句子主干和指代，回应时引用最短必要原文。学生完全理解后用另一句英文检验迁移。",
  },
};
const lessons = [];
function unit(subject, topic, ask, items, intervals) {
  for (const [id, title, prompt, options, key, explanation] of items) {
    const multi = Array.isArray(key);
    lessons.push({
      subject,
      topic,
      ask,
      id: subject + "-" + id,
      title,
      prompt,
      options,
      answer: multi ? key.map((i) => options[i]) : options[key],
      explanation,
      type: multi ? "多选题" : "单选题",
      intervals: intervals || subjects[subject].intervals,
    });
  }
}
unit("chemistry", "氧化还原", "哪种元素的化合价发生了变化？", [
  [
    "redox01",
    "谁失去了电子",
    "Zn + Cu²⁺ → Zn²⁺ + Cu。下列说法正确的是哪些？",
    [
      "Zn 被氧化",
      "Cu²⁺ 是还原剂",
      "每生成 1 mol Cu，转移 2 mol 电子",
      "Zn 是氧化剂",
    ],
    [0, 2],
    "Zn 从 0 价升到 +2 价，失去电子，是还原剂。Cu²⁺ 得到电子，是氧化剂。",
  ],
  [
    "redox02",
    "同一种元素的两种变化",
    "2H₂O₂ → 2H₂O + O₂。反应中，过氧化氢里的氧元素发生了什么变化？",
    ["只被氧化", "只被还原", "一部分被氧化，另一部分被还原", "化合价没变"],
    2,
    "H₂O₂ 中氧为 −1 价。在水中降到 −2 价，在氧气中升到 0 价。",
  ],
  [
    "redox03",
    "从离子式读出电子数",
    "2Fe³⁺ + 2I⁻ → 2Fe²⁺ + I₂。每生成 0.5 mol I₂，转移电子的物质的量为多少？",
    ["0.5 mol", "1 mol", "2 mol", "4 mol"],
    1,
    "两个 I⁻ 共失去两个电子形成一个 I₂。生成 0.5 mol I₂，转移 1 mol 电子，得失不能重复计算。",
  ],
  [
    "redox04",
    "化合反应的边界",
    "下列反应中，哪一个属于化合反应，但没有发生氧化还原？",
    [
      "2Mg + O₂ → 2MgO",
      "2H₂ + O₂ → 2H₂O",
      "2Na + Cl₂ → 2NaCl",
      "CaO + CO₂ → CaCO₃",
    ],
    3,
    "Ca、C、O 在最后一个反应中的化合价分别保持 +2、+4、−2。判断氧化还原要检查化合价。",
  ],
]);
unit(
  "chemistry",
  "离子与守恒",
  "删去旁观离子后，两边的原子数和总电荷相等吗？",
  [
    [
      "ion01",
      "留下真正变化的粒子",
      "稀盐酸与氢氧化钠溶液恰好完全反应。哪些离子是旁观离子？",
      ["H⁺", "Cl⁻", "Na⁺", "OH⁻"],
      [1, 2],
      "净反应为 H⁺ + OH⁻ → H₂O。Na⁺ 和 Cl⁻ 在反应前后都留在溶液中。",
    ],
    [
      "ion02",
      "弱酸的写法",
      "醋酸溶液与氢氧化钠溶液反应，在净离子方程式左侧，醋酸应怎样表示？",
      ["CH₃COOH", "H⁺", "CH₃COO⁻", "CH₃COO⁻ + H⁺"],
      0,
      "醋酸是弱电解质，保留化学式。净反应为 CH₃COOH + OH⁻ → CH₃COO⁻ + H₂O。",
    ],
    [
      "ion03",
      "溶液中的电荷",
      "某溶液仅考虑 Na⁺、Mg²⁺ 和 Cl⁻。前两者浓度分别为 0.10 和 0.20 mol/L。Cl⁻ 浓度是多少？",
      ["0.10 mol/L", "0.20 mol/L", "0.30 mol/L", "0.50 mol/L"],
      3,
      "由电荷守恒，c(Cl⁻) = c(Na⁺) + 2c(Mg²⁺) = 0.50 mol/L。",
    ],
    [
      "ion04",
      "沉淀后的剩余离子",
      "等体积的 0.10 mol/L BaCl₂ 与 0.10 mol/L Na₂SO₄ 溶液混合。忽略沉淀的溶解和水的电离，液相中主要有哪些离子？",
      ["Ba²⁺ 和 SO₄²⁻", "Na⁺ 和 Cl⁻", "Ba²⁺ 和 Na⁺", "只有 Na⁺"],
      1,
      "Ba²⁺ 与 SO₄²⁻ 的物质的量相等，按 1∶1 生成 BaSO₄ 沉淀。Na⁺ 和 Cl⁻ 留在液相。",
    ],
  ],
);
unit(
  "chemistry",
  "平衡与速率",
  "改变的条件影响反应速率、平衡位置，还是两者都影响？",
  [
    [
      "eq01",
      "平衡时反应停了吗",
      "密闭容器中可逆反应达到化学平衡，反应物和生成物均存在。哪些说法正确？",
      [
        "各组分浓度相等",
        "正逆反应速率相等且不为零",
        "反应停止",
        "各组分浓度保持不变",
      ],
      [1, 3],
      "平衡是动态的。同一组分的生成和消耗速率相等，其浓度不变，不同组分的浓度无需相等。",
    ],
    [
      "eq02",
      "加入催化剂",
      "其他条件不变，向已达平衡的可逆反应体系中加入合适的催化剂，结果如何？",
      [
        "平衡向正方向移动",
        "平衡常数增大",
        "正逆反应速率均增大，平衡不移动",
        "只有正反应速率增大",
      ],
      2,
      "催化剂改变反应路径，同时加快正逆反应，不改变该温度下的平衡常数。",
    ],
    [
      "eq03",
      "压缩容器",
      "恒温下，N₂(g) + 3H₂(g) ⇌ 2NH₃(g) 已达平衡。压缩容器体积后，平衡如何移动？",
      [
        "向生成 NH₃ 的方向",
        "向生成 N₂ 的方向",
        "不移动",
        "只取决于是否有催化剂",
      ],
      0,
      "压缩使平衡向气体物质的量较小的一侧移动。左侧气体系数和为 4，右侧为 2。",
    ],
    [
      "eq04",
      "总压变了",
      "恒温恒容下，向已达平衡的理想气体反应体系充入不参与反应的氦气。下列判断正确的是？",
      [
        "总压不变",
        "各反应气体分压不变，平衡不移动",
        "平衡一定向气体较少的一侧移动",
        "平衡常数增大",
      ],
      1,
      "总压增大，但反应气体的物质的量和体积均未变。恒温下它们的分压不变。",
    ],
  ],
);
unit(
  "english",
  "语境词义",
  "原句中的哪个词或短语最能排除另一个意思？",
  [
    [
      "v01",
      "一词多义 · address",
      "The school added a late bus to address the problem of students missing evening clubs.\n这里的 address 最接近哪个意思？",
      ["写地址", "发表演说", "处理", "称呼"],
      2,
      "宾语是 the problem，增开晚班车是解决办法。address a problem 表示处理问题。",
    ],
    [
      "v02",
      "一词多义 · charge",
      "The museum is free on Sundays, but it charges visitors five pounds on weekdays.\n这里的 charges 表示什么？",
      ["收费", "充电", "指控", "负责"],
      0,
      "but 把 free 与收费形成对比，five pounds 指明了金额。",
    ],
    [
      "v03",
      "一词多义 · novel",
      "The engineer proposed a novel way to save water. Nobody on the team had tried it before.\n这里的 novel 表示什么？",
      ["虚构的", "昂贵的", "常用的", "新颖的"],
      3,
      "novel 修饰 way。后一句说没人试过，支持“新颖的”。",
    ],
    [
      "v04",
      "一词多义 · account for",
      "Buses account for nearly half of all trips to school in this town.\n这里的 account for 表示什么？",
      ["解释原因", "占某一比例", "开设账户", "对某事负责"],
      1,
      "nearly half 给出了比例。换成 account for the delay 时才常表示解释原因。",
    ],
  ],
  [1, 1, 3, 7, 14, 30],
);
unit("english", "句子主干", "先去掉修饰部分，主句里是谁做了什么？", [
  [
    "s01",
    "主语藏在哪里",
    "The list of books that our teachers recommended ___ on the desk now.\n哪一项能补全句子？",
    ["are", "is", "were", "have been"],
    1,
    "主语中心词 list 是单数。of books 和定语从句都在修饰它，now 提示现在时。",
  ],
  [
    "s02",
    "识别主句谓语",
    "The letter that arrived yesterday reminded me of the summer we spent together.\n主句谓语动词是哪一个？",
    ["arrived", "spent", "reminded", "together"],
    2,
    "去掉两个定语从句，主干是 The letter reminded me of the summer。",
  ],
  [
    "s03",
    "分词与主句",
    "Walking along the river, Maya noticed a bird building a nest.\n谁在沿河走？",
    ["Maya", "a bird", "a nest", "the river"],
    0,
    "句首 Walking 的逻辑主语是主句主语 Maya。building a nest 描述的是鸟。",
  ],
  [
    "s04",
    "从句作主语",
    "What the students need most is time to think.\n完整的主语是哪一部分？",
    [
      "the students",
      "time to think",
      "need most",
      "What the students need most",
    ],
    3,
    "is 之前的整个 what 从句作主语。the students 是从句内部的主语。",
  ],
]);
unit("english", "阅读证据", "请指出支持结论的原文，哪些信息只是猜测？", [
  [
    "r01",
    "转折后的决定",
    "Leo planned to cycle to school. However, the rain grew heavier, so he took the subway instead.\nHow did Leo get to school?",
    ["By bike.", "By subway.", "On foot.", "By bus."],
    1,
    "planned 表示原计划，however 和 instead 引出实际选择。",
  ],
  [
    "r02",
    "证据能支持多远",
    "Of the 40 students surveyed, 24 preferred reading on paper. No other classes took part.\nWhich conclusion is supported?",
    [
      "All students prefer paper.",
      "No one reads online.",
      "Most students surveyed preferred paper.",
      "The whole school prefers paper.",
    ],
    2,
    "24/40 超过一半。调查只涉及这 40 人，不能推广到全校。",
  ],
  [
    "r03",
    "代词所指",
    "The path was closed after the storm. This forced hikers to take a longer route.\nWhat does “This” refer to?",
    [
      "The closure of the path.",
      "The length of the route.",
      "A plan to hike.",
      "A change in temperature.",
    ],
    0,
    "This 承接前一句的事件。道路关闭直接导致绕行。",
  ],
  [
    "r04",
    "区分事实和推测",
    "The library stayed open an hour later in May. Evening visits rose, but the staff did not ask visitors why they came.\nWhat can we say for sure?",
    [
      "Visitors wanted more books.",
      "Longer hours caused the rise.",
      "Morning visits fell.",
      "Evening visits increased.",
    ],
    3,
    "原文直接写了 Evening visits rose。两个现象同时发生，不能单凭这段文字确认因果。",
  ],
]);
module.exports = { subjects, lessons };
