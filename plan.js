const { organize, units } = require("./concepts");
// Calendar dates in China. A completed question counts at most once per day.
const day = (t = Date.now()) =>
  new Date(+new Date(t) + 28800000).toISOString().slice(0, 10);
const shift = (d, n) =>
  new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10);
const groups = [
  [
    "动量与动能",
    "turn edge-27 edge-11 mass",
    "速度的大小和方向，分别影响哪个量？",
  ],
  [
    "碰撞与守恒",
    "clay rope inst-04a inst-04b",
    "选哪几个物体？碰撞前后，能量去了哪里？",
  ],
  [
    "冲量与时间",
    "edge-17 bounce edge-21 inst-10b",
    "同一个力作用多久？动量改变了多少？",
  ],
  [
    "摩擦与临界",
    "limit friction-001 inst-08a inst-08b follow",
    "跟上需要多大的力？最多能提供多大？",
  ],
  [
    "对象与阶段",
    "system-001 inst-05a inst-01a inst-02a inst-02b calc-001",
    "刚碰完和最终一起运动时，各是谁在动？",
  ],
  ["质点模型", "edge-02 edge-01", "忽略大小和转动，会丢掉需要的信息吗？"],
  ["相互作用", "edge-08 edge-07 pair", "这一对力分别作用在哪个物体上？"],
  [
    "运动与受力",
    "edge-04 edge-10 edge-14 inst-03b inst-09a inst-09b",
    "这一段的合力方向和速度方向相同吗？",
  ],
];
const fresh = [
  [
    "turn",
    "小球原速弹回",
    "球水平向右撞墙，以相同速率水平向左弹回。比较碰墙前后，哪一项正确？",
    [
      "动量和动能都没变",
      "动量改变，动能没变",
      "动量没变，动能改变",
      "两者都改变",
    ],
    1,
    "以向右为正，动量从 mv 变成 −mv，变化量是 −2mv。动能只看速率，仍为 mv²/2。",
  ],
  [
    "mass",
    "同样的动量",
    "甲的质量是乙的两倍，两者动量大小相同且不为零。甲的动能是乙的几倍？",
    ["2 倍", "1 倍", "1/2 倍", "4 倍"],
    2,
    "把 v=p/m 代入动能公式得到 Eₖ=p²/(2m)。动量大小相同，质量翻倍，动能减半。",
  ],
  [
    "clay",
    "两团橡皮泥相撞",
    "光滑水平面上，一团橡皮泥撞上静止的另一团并粘在一起。碰撞中，两团组成的系统满足哪些条件？",
    ["总动量守恒", "总动能守恒", "一部分动能转化为内能等", "总动量变小"],
    [0, 2],
    "合外力为零，系统动量守恒。粘合时发生不可逆形变，总动能减少。",
  ],
  [
    "rope",
    "松绳绷紧的一刻",
    "光滑水平面上等质量的两球由松弛的轻绳相连。一球静止，另一球以 v 沿连线远离它。绳绷紧后两球同速，末动能之和是初动能的几倍？",
    ["1 倍", "1/4 倍", "1/2 倍"],
    2,
    "水平方向总动量守恒，mv=2mu，所以 u=v/2。末动能为 2×m(v/2)²/2，是初动能的一半。",
  ],
  [
    "bounce",
    "接球时手向后收",
    "同一只球以相同水平速度飞来，两次都被接停。第二次接球时间加倍。比较球所受水平合力的冲量大小和平均力大小。",
    ["冲量加倍，平均力不变", "冲量不变，平均力减半", "冲量和平均力都减半"],
    1,
    "两次动量变化相同。由 I=F平均 Δt，时间加倍，平均力减半。",
  ],
  [
    "limit",
    "传送带突然加速",
    "2 kg 物块原来跟水平传送带一起匀速。最大静摩擦力为 4 N，传送带开始以 3 m/s² 加速。物块能跟上吗？",
    ["能，只需要 3 N", "能，恰好需要 4 N", "不能，需要 6 N"],
    2,
    "假设同步，水平方向需 ma=6 N，大于 4 N 的上限，所以会打滑。",
  ],
  [
    "follow",
    "换一个加速度",
    "2 kg 物块原来跟水平传送带一起匀速。最大静摩擦力为 4 N，带向右以 1.5 m/s² 加速。此时摩擦力如何？",
    ["向右 4 N", "向左 3 N", "向右 3 N", "为零"],
    2,
    "同步需要 3 N，低于上限，静摩擦力按实际需要提供 3 N。",
  ],
  [
    "pair",
    "背对背拉绳",
    "两人背对背用拉直的理想轻绳比赛。甲加速把乙拉向自己这一侧，两端拉力的大小如何？",
    ["甲端大", "乙端大", "一样大"],
    2,
    "轻绳质量忽略，两端拉力等大。比较胜负还要看地面对人的摩擦力。",
  ],
];
function bank(original) {
  const arr = original.concat(
    fresh.map(([id, title, prompt, options, k, explanation]) => ({
      id: "q-" + id,
      type: "单选题",
      title,
      prompt,
      options,
      answer: Array.isArray(k) ? k.map((i) => options[i]) : options[k],
      explanation,
    })),
  );
  return groups.flatMap(([topic, ids, ask]) =>
    ids
      .split(" ")
      .map((id) => {
        let q = arr.find((q) => q.id === "q-" + id);
        if (!q) return null;
        let prompt = q.prompt;
        if (id.startsWith("inst-04"))
          prompt = "在光滑水平面沿一直线正碰，取初速度方向为正。" + prompt;
        if (id === "inst-08a")
          prompt = "已知带速非零，物块初速为零，接触面粗糙。" + prompt;
        if (id === "edge-17") prompt += "（忽略空气阻力）";
        return {
          ...q,
          prompt,
          topic,
          ask,
          type: q.options.length === 4 ? "单选题" : q.type,
        };
      })
      .filter(Boolean),
  );
}
function plan(original, records, focus, today = day()) {
  let qs = organize(bank(original)).map((q) => ({
      ...q,
      subject: "physics",
      intervals: [1, 3, 7, 14, 30, 60],
    })),
    results = records.filter(
      (r) =>
        r.kind === "复盘" ||
        (r.kind === "答案" && typeof r.correct === "boolean"),
    );
  // Only first attempts on each local date can contribute evidence.
  const evidence = { repeat: [], transfer: [] };
  const firstTopic = new Map();
  for (const r of results) {
    const topic = qs.find((q) => q.id === r.questionId)?.topic;
    if (topic && !firstTopic.has(topic))
      firstTopic.set(topic, day(r.createdAt));
  }
  let rows = qs.map((q) => {
    let seen = new Set(),
      level = 0,
      last,
      due,
      weak = false,
      failures = 0;
    for (let r of results.filter((r) => r.questionId === q.id)) {
      let d = day(r.createdAt);
      if (seen.has(d)) continue;
      seen.add(d);
      weak =
        r.verified === false ||
        (!r.verified &&
          (r.correct !== true ||
            r.grade !== "独立" ||
            r.confidence !== "确定" ||
            !r.first));
      if (
        r.kind === "复盘" &&
        (r.verified != null || !r.analysis || r.analysis.state === "ready") &&
        d >= shift(today, -6) &&
        d <= today
      ) {
        const sample = { id: r.id, passed: !weak };
        if (due && d >= due) evidence.repeat.push(sample);
        if (!last && firstTopic.get(q.topic) < d)
          evidence.transfer.push(sample);
      }
      failures = weak ? (last === shift(d, -1) ? failures + 1 : 1) : 0;
      if (weak) level = 0;
      else if (!due || d >= due) level = Math.min(5, level + 1);
      if (weak || !due || d >= due) due = shift(d, q.intervals[level]);
      last = d;
    }
    return { ...q, due, last, level, weak, failures };
  });
  const topics = Object.keys(units).map((name) => {
    let list = rows.filter((q) => q.topic === name),
      tried = list.filter((q) => q.last);
    return {
      name,
      subject: list[0]?.subject || "physics",
      count: tried.length,
      weak: tried.filter((q) => q.weak).length,
      stable: tried.filter((q) => q.level >= 2).length,
      today: tried.filter((q) => q.last === today).length,
    };
  });
  const done = rows.filter((q) => q.last === today).length;
  const due = rows
    .filter((q) => q.due <= today)
    .sort(
      (a, b) => a.due.localeCompare(b.due) || Number(b.weak) - Number(a.weak),
    );

  // Include one candidate per subject when possible. Oldest due wins ties.
  const pending = due.concat(rows.filter((q) => !q.last));
  const used = rows.filter((q) => q.last === today);
  // After two consecutive difficult days, allow another example before retrying.
  const blocked = due.filter(
    (x) => x.failures >= 2 && x.last === shift(today, -1),
  );
  const errors = new Map();
  for (const r of [...results].reverse()) {
    if (r.verified === true || !r.analysis?.items) continue;
    for (const c of r.analysis.items)
      if (!errors.has(c.skill) && c.status !== "未提及")
        errors.set(c.skill, c.status);
  }
  const ranked = [];
  while (pending.length && ranked.length < Math.max(1, 3 - done)) {
    const scored = pending
      .map((q) => {
        const t = topics.find((t) => t.name === q.topic);
        const gap = q.due
          ? Math.round((Date.parse(today) - Date.parse(q.due)) / 86400000)
          : 0;
        const covered = used.some((x) => x.topic === q.topic);
        let score =
          (covered ? -13 : 0) +
          (q.stage === 0 ? 11 : q.stage === 1 ? 4 : -6) +
          (q.criteria.some((c) => errors.get(c.skill) === "讲错") ? 7 : 0) +
          (["q-turn", "q-clay", "q-edge-17"].includes(q.id) ? 6 : 0) +
          (q.due ? 35 + Math.min(60, gap * 5) : 0) +
          (focus === q.topic ? 20 : 0) +
          (t.weak ? 6 : 0) +
          (q.weak ? 3 : 0) -
          t.count * 0.25;
        if (blocked.includes(q)) score -= 40;
        if (!q.last && blocked.some((x) => x.topic === q.topic)) score += 36;
        if (used.some((x) => x.topic === q.topic)) score -= 4;
        return { q, score };
      })
      .sort((a, b) => b.score - a.score);
    const q = scored[0].q;
    const t = topics.find((t) => t.name === q.topic);
    const reason = q.due
      ? q.weak
        ? "再试一次"
        : "间隔复习"
      : q.topic === focus
        ? "约定重点"
        : t.weak
          ? "同主题变式"
          : q.criteria.some((c) => errors.get(c.skill) === "讲错")
            ? "换题验证"
            : ["概念辨析", "基础应用", "综合迁移"][q.stage];
    ranked.push({ ...q, reason });
    pending.splice(pending.indexOf(q), 1);
    used.push(q);
  }
  return {
    rows,
    evidence,
    topics,
    done,
    due: due.length,
    queue: ranked.slice(0, Math.max(0, 3 - done)),
    extra: ranked[0],
    today,
  };
}
module.exports = { plan, day, shift, groups };
