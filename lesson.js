const fs = require("fs"),
  assert = require("node:assert/strict"),
  { plan, day } = require("./plan");
const file = __dirname + "/data/lessons.json";
function load() {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {};
}

const { shift } = require("./plan");
function slot(lessons, today) {
  const prev = lessons[shift(today, -1)]?.live;
  if (lessons[today]?.live) return lessons[today].live;
  if (prev?.kind === "quiz") return prev;
  // A quiz pauses practice. A new published practice replaces it, even if already completed.
  for (const date of Object.keys(lessons).sort().reverse()) {
    const live = lessons[date].live;
    if (date < today && live && live.kind !== "quiz") return live;
  }
  return null;
}
function validate(input, book) {
  const { date, items, kind, theme } = input;
  assert(
    book[shift(date, -1)]?.live?.kind !== "quiz" &&
      book[shift(date, -1)]?.draft?.kind !== "quiz",
    "前一天有周末小测",
  );
  if (kind === "bridge") {
    assert(theme?.trim() && items.length === 7, "动力学巩固三题，能量摸底四题");
    assert(new Set(items.map((x) => x.scene?.trim())).size === 7);
    items.forEach((x, i) => {
      const energy = i >= 3,
        t = x.teaching;
      assert(
        x.scene?.trim() && x.role === (energy ? "能量摸底" : "动力学巩固"),
      );
      assert(
        t?.strategy === (energy ? "energy" : "dynamics") &&
          t.diagnostic === energy,
      );
      assert(
        x.q?.criteria?.length === 2 &&
          [1, 2].every((point) => t.candidates.some((c) => c.point === point)),
      );
    });
    return;
  }
  if (kind === "probe") {
    assert(theme?.trim() && items.length === 9, "课前摸底共九题");
    const roles = items.filter((x, i) => i % 3 === 0).map((x) => x.role);
    assert(new Set(roles).size === 3 && roles.every((x) => x?.trim()));
    assert(
      items.every(
        (x, i) =>
          x.role === roles[Math.floor(i / 3)] &&
          x.teaching?.diagnostic === true &&
          x.q?.criteria?.length === 2 &&
          x.q.criteria.every((_, j) =>
            x.teaching.candidates.some((c) => c.point === j + 1),
          ),
      ),
      "三组各三题，每个验证点都有追问",
    );
    return;
  }
  if (kind === "quiz") {
    assert(
      date >= "2026-12-26" && new Date(date).getUTCDay() === 6,
      "首测最早12月26日，选周六",
    );
    assert(
      !book[shift(date, 1)]?.live && !book[shift(date, 1)]?.draft,
      "周日已有安排",
    );
    assert(
      items.length >= 12 &&
        items.length <= 16 &&
        items.every((x) => x.id && !x.q && !x.review && x.model),
      "选12至16道已有辨析题，标明模型",
    );
    assert(
      new Set(items.map((x) => x.model)).size >= 4 &&
        items.every((x, i) => !i || items[i - 1].model !== x.model),
      "至少四类模型，交错排列",
    );
    return;
  }
  if (kind === "theme" && input.intensive === true) {
    const roles = [
      "深复习",
      "深复习",
      "轻复习",
      "回头看",
      "引导",
      "辨析",
      "辨析",
      "方法比较",
      "迁移",
    ];
    assert(
      theme?.trim() &&
        items.length === 9 &&
        items.every(
          (x, i) =>
            x.role === roles[i] &&
            x.scene?.trim() &&
            x.teaching?.candidates?.length >= 2,
        ),
      "强化安排需要三道复习和六道递进题",
    );
    assert(new Set(items.map((x) => x.scene.trim())).size === 9);
    assert(items.slice(0, 4).every((x) => x.from && x.on) && items[3].review);
    return;
  }
  if (kind === "theme" && items.length === 7) {
    const roles = [
      "轻复习",
      "深复习",
      "引导",
      "辨析",
      "辨析",
      "回头看",
      "迁移",
    ];
    assert(
      theme?.trim() &&
        items.every(
          (x, i) =>
            x.role === roles[i] &&
            x.scene?.trim() &&
            x.teaching?.candidates?.length >= 2,
        ),
    );
    assert(
      new Set(items.map((x) => x.scene.trim())).size === 7 &&
        items[5].review &&
        items[5].from,
    );
    return;
  }
  assert(items.length > 0 && items.length <= 6, "常规训练为六题以内");
  if (kind === "theme") {
    assert(theme?.trim() && [5, 6].includes(items.length));
    assert(
      items.slice(0, -3).every((x) => ["轻复习", "深复习"].includes(x.role)),
    );
    const group = items.slice(-3);
    assert(
      group.every(
        (x, i) =>
          x.role === ["引导", "辨析", "迁移"][i] &&
          x.scene?.trim() &&
          x.teaching?.candidates?.length,
      ),
    );
    assert(
      new Set(group.map((x) => x.scene.trim())).size === 3,
      "同专题三题要换情境",
    );
  } else assert(!kind || kind === "short");
}
function daily(s, today = day()) {
  const lessons = load();
  const catalog = new Map(plan(s.questions, []).rows.map((q) => [q.id, q])),
    additional = [];
  for (const [date, l] of Object.entries(lessons).sort())
    if (l.live && date <= today)
      for (const { q } of l.live.items) {
        if (!catalog.has(q.id)) {
          additional.push(q);
          catalog.set(q.id, q);
        }
      }
  const p = plan(s.questions, s.records, s.focus, today, additional),
    live = slot(lessons, today);
  p.quiz = live?.kind === "quiz";
  p.closed = p.quiz && s.quizClosed === live.version;
  p.mask = new Set(p.quiz && !p.closed ? live.items.map((i) => i.q.id) : []);
  p.records = s.records.filter(
    (r) => catalog.has(r.questionId) || r.snapshot?.subject === "physics",
  );
  const submitted = p.records.filter(
    (r) => live && r.lesson === live.version && day(r.createdAt) <= today,
  );
  const completed = new Set(submitted.map((r) => r.questionId));
  p.queue = (live?.items || [])
    .map(({ q, mode }) => ({ ...q, reason: mode }))
    .filter((q) => !completed.has(q.id));
  if (p.closed) p.queue = [];
  for (const q of p.queue) {
    const row = p.rows.find((x) => x.id === q.id);
    Object.assign(row, {
      reason: q.reason,
      review: q.review,
      criteria: q.criteria,
    });
  }
  const carried = live && !p.quiz && !lessons[today]?.live;
  const finishedEarlier =
    carried &&
    !p.queue.length &&
    !submitted.some((r) => day(r.createdAt) === today);
  p.total = finishedEarlier ? 0 : live?.items.length || 0;
  if (carried && !finishedEarlier)
    p.carriedFrom = Object.keys(lessons).find(
      (date) => lessons[date].live === live,
    );
  p.version = finishedEarlier ? undefined : live?.version;
  p.done = p.closed
    ? p.records.filter((r) => r.lesson === p.version).length
    : p.total - p.queue.length;
  p.lessons = lessons;
  delete p.extra;
  return p;
}
function feedback(r) {
  const a = r.analysis || {},
    b = r.follow?.analysis;
  return {
    id: r.id,
    state: a.state,
    feedback: a.feedback,
    ask: a.ask,
    quote: a.quote,
    reply: r.follow?.first,
    second: b?.feedback,
    secondState: b?.state,
  };
}
module.exports = { load, daily, feedback, validate, slot };
if (require.main === module) {
  const [action, arg, expected] = process.argv.slice(2);
  const lock = fs.openSync(file + ".lock", "wx", 0o600);
  try {
    const book = load(),
      s = require("./data/state.json");
    let date, version;
    if (action === "draft") {
      const input = JSON.parse(
        fs.readFileSync(arg, "utf8").replace(/^\uFEFF/, ""),
      );
      date = input.date;
      assert(
        /^\d{4}-\d\d-\d\d$/.test(date) && day(date) === date && date >= day(),
      );
      validate(input, book);
      const seen = new Set(),
        rows = daily(s).rows;
      const items = input.items.map((x) => {
        const raw = x.q || rows.find((q) => q.id === x.id);
        if (input.kind === "quiz")
          assert(raw?.options.length && !raw.id.includes("calc-"));
        const q = { ...raw, criteria: x.criteria || raw.criteria };
        for (const k of [
          "last",
          "due",
          "reason",
          "weak",
          "failures",
          "level",
          "intervals",
        ])
          delete q[k];
        assert(q && /^q-[a-z0-9-]+$/.test(q.id) && !seen.has(q.id));
        if (x.q)
          assert(
            !rows.some((y) => y.id === q.id) &&
              !Object.values(book).some((l) =>
                l.live?.items.some((y) => y.q.id === q.id),
              ),
          );
        seen.add(q.id);
        assert(
          Array.isArray(q.options) &&
            new Set(q.options).size === q.options.length,
        );
        const answers = [q.answer].flat();
        assert(
          answers.length &&
            new Set(answers).size === answers.length &&
            answers.every(
              (a) => a && (!q.options.length || q.options.includes(a)),
            ),
        );
        assert(q.criteria.length >= 1 && q.criteria.length <= 3);
        for (const v of [
          x.mode,
          x.why,
          x.goal,
          x.watch,
          x.next,
          q.title,
          q.topic,
          q.prompt,
          q.explanation,
          x.oral,
          ...answers,
          ...q.options,
          ...q.criteria.flatMap((c) => [c.skill, c.prompt, c.standard]),
        ])
          assert(typeof v === "string" && v.trim());
        const source =
          x.from &&
          s.records.findLast(
            (r) => r.questionId === x.from && day(r.createdAt) === x.on,
          );
        if (x.from) assert(source);
        if (x.review) {
          assert(
            source &&
              typeof x.review === "string" &&
              x.review.trim() &&
              x.review.length <= 350 &&
              !/家长|哥哥|教练|复盘|监控|弟弟/.test(x.review),
          );
        }
        if (x.teaching) {
          assert(
            Array.isArray(x.teaching.candidates) &&
              x.teaching.candidates.every((a) =>
                [a.when, a.question, a.answer].every(
                  (v) => typeof v === "string" && v.trim(),
                ),
              ),
          );
        }
        return {
          role: x.role,
          scene: x.scene,
          model: x.model,
          teaching: x.teaching,
          mode: x.review ? "回头看" : x.mode,
          why: x.why,
          goal: x.goal,
          watch: x.watch,
          next: x.next,
          source: source?.id,
          q: {
            stage: 0,
            ...q,
            subject: "physics",
            oral: x.oral,
            review: x.review,
          },
        };
      });
      version = require("crypto")
        .createHash("sha256")
        .update(JSON.stringify([date, input.kind, input.theme, items]))
        .digest("hex")
        .slice(0, 12);
      const entry = (book[date] ??= {});
      assert(
        !entry.live &&
          (!entry.draft || [version, expected].includes(entry.draft.version)),
      );
      entry.draft = { kind: input.kind, theme: input.theme, items, version };
    } else {
      assert.equal(action, "publish");
      date = arg;
      const l = book[date];
      assert(
        date >= day() && expected && l?.draft?.version === expected && !l.live,
      );
      version = expected;
      l.live = l.draft;
      delete l.draft;
    }
    fs.writeFileSync(file + ".tmp", JSON.stringify(book, null, 2), {
      mode: 0o600,
    });
    fs.renameSync(file + ".tmp", file);
    console.log(action, date, version);
  } finally {
    fs.closeSync(lock);
    fs.unlinkSync(file + ".lock");
  }
}
