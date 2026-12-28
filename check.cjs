const { chromium } = require("playwright-core"),
  fs = require("fs"),
  crypto = require("crypto"),
  assert = require("node:assert/strict");
const { units, points } = require("./concepts"),
  { plan } = require("./plan"),
  { assess } = require("./analysis");
const ids = Object.values(units)
  .join(" ")
  .split(" ")
  .map((x) => "q-" + x);
assert.equal(new Set(ids).size, 44);
for (let id of ids)
  assert(points[id].criteria.every((x) => x.prompt && x.skill && x.standard));
const before = plan([], []),
  q = before.rows.find((x) => x.id === "q-turn");
const example = "方向反了，速率没变，所以动能一定变大。";
let sample = {
  valid: true,
  items: [
    {
      index: 1,
      status: "讲清",
      quote: "方向反了，速率没变",
      why: "分清了方向和大小。",
    },
    {
      index: 2,
      status: "讲错",
      quote: "动能一定变大",
      why: "动能只取决于质量和速率。",
    },
  ],
  summary: "请他用动能公式检验判断。",
};
async function run() {
  assert.equal((await assess(q, "测试一下", null)).state, "insufficient");
  let a = await assess(q, example, async () => JSON.stringify(sample));
  assert.equal(a.items[1].status, "讲错");
  a = await assess(q, "方向反了，速率没变", async () => JSON.stringify(sample));
  assert.equal(a.items[1].status, "未提及");
  const checkReply = await assess(
    q,
    example,
    async () =>
      JSON.stringify({
        status: "讲清",
        quote: "并没说过这句话",
        feedback: "都对了",
        solution: "动能正比于速率平方。",
      }),
    { first: example, analysis: { ask: "速率减半呢？" } },
    true,
  );
  assert.equal(checkReply.status, "未回应");
  assert(!checkReply.feedback.includes("都对了"));
  const { run: dsh } = await import("./runtime/run.mjs");
  let streams = 0;
  const result = await dsh({
    system: "class",
    input: { test: "one" },
    sessionId: crypto.randomUUID(),
    names: ["guide"],
    transport: async ({ messages, tools }) => {
      if (!streams++) {
        assert.deepEqual(
          tools.map((t) => t.function.name),
          ["consult"],
        );
        return {
          call: {
            id: "call_test",
            function: { name: "consult", arguments: '{"name":"energy"}' },
          },
        };
      }
      assert(messages.at(-1).content.includes("能量"));
      return { text: "ok" };
    },
  });
  assert.equal(result.answer, "ok");
  assert.deepEqual(result.used, ["guide", "energy"]);
  const { call } = require("./tutor");
  const mock = {
    id: "cart-case",
    sel: [],
    snapshot: q,
    first: "先看看速度",
    analysis: { ask: "速度大小会改变吗？" },
  };
  const fake = async ({ messages }) => {
    const body = JSON.parse(messages.at(-1).content);
    assert(!body.指令.includes("飞船"));
    assert.equal(body.本题历史.at(-1)[1], mock.analysis.ask);
    return { text: "判断正确。" };
  };
  await call(mock, { text: "不会。" }, fake);
  const shortReply = await call(mock, { text: "不能。" }, async () => ({
    text: '再检查条件。§{"kind":"补充回答","quote":"不能","repair":"引导后讲清"}',
  }));
  assert.equal(shortReply.evidence.repair, "只答结论");
  const ack = await call(mock, { text: "懂了。" }, async () => ({
    text: '好。§{"kind":"讨论","quote":"懂了","repair":"自行纠正"}',
  }));
  assert.equal(ack.evidence.repair, "未验证");
  const first = await call(
    { ...mock, first: "变量太多，无法确定。", correct: true },
    null,
    async () => ({
      text: JSON.stringify({
        valid: true,
        items: q.criteria.map((_, i) => ({ index: i + 1, status: "未提及" })),
        feedback: "直接公布解析",
      }),
    }),
  );
  assert.match(first.ask, /缺少/);
  assert(!first.feedback.includes("解析"));
  for (const strategy of ["dynamics", "energy"]) {
    const teaching = {
      策略: strategy,
      摸底: strategy === "energy",
      候选: [
        { point: 1, question: "这一步的依据是什么？", cue: "先核对这一步。" },
      ],
    };
    const r = { ...mock, first: "条件不足", teaching, correct: true };
    const review = await call(r, null, async () => ({
      text: JSON.stringify({
        valid: true,
        issue: "完整",
        feedback: "模拟误判",
        items: q.criteria.map((_, i) => ({
          index: i + 1,
          quote: r.first,
          status: "讲清",
        })),
      }),
    }));
    assert.equal(review.issue, "缺依据");
    assert.equal(review.ask, teaching.候选[0].question);
    assert(!review.items.some((x) => x.status === "讲清"));
  }
  const tmp = fs.mkdtempSync(
    require("path").join(require("os").tmpdir(), "physics-"),
  );
  for (let name of [
    "public",
    "plan.js",
    "analysis.js",
    "server.js",
    "journal.js",
    "lesson.js",
    "tutor.js",
    "branches.json",
    "concepts.js",
  ])
    fs.cpSync(name, tmp + "/" + name, { recursive: true });
  fs.symlinkSync(__dirname + "/runtime", tmp + "/runtime", "junction");
  fs.mkdirSync(tmp + "/data");
  const { day } = require("./plan");
  assert.equal(day("2026-12-18T07:59:59+08:00"), "2026-12-17");
  assert.equal(day("2026-12-18T08:00:00+08:00"), "2026-12-18");
  fs.mkdirSync(tmp + "/uploads");
  fs.writeFileSync(
    tmp + "/data/access.json",
    JSON.stringify(
      Object.fromEntries(
        ["coach", "student"].map((x) => [
          x,
          crypto.createHash("sha256").update(x).digest("hex"),
        ]),
      ),
    ),
  );
  fs.writeFileSync(
    tmp + "/data/state.json",
    JSON.stringify({
      questions: [],
      records: [
        {
          questionId: "english-v01",
          kind: "复盘",
          createdAt: new Date().toISOString(),
        },
      ],
      progress: {},
      draft: {
        id: "demo-test",
        questionId: q.id,
        sel: [q.options[1]],
        confidence: "确定",
        files: [],
        first: "测试一下",
      },
    }),
  );
  process.env.PORT = 49352;
  process.env.DEEPSEEK_API_KEY = "fixture";
  global.fetch = async () => ({
    ok: true,
    json: async () => ({
      choices: [
        {
          message: {
            content: sample.solution
              ? sample.feedback +
                "§" +
                JSON.stringify({ kind: "讨论", quote: "速率", finding: "test" })
              : JSON.stringify(sample),
          },
        },
      ],
    }),
  });
  require(tmp + "/server.js");
  const browser = await chromium.launch({
    channel: "msedge",
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  });
  try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    p.setDefaultTimeout(8500);
    let errors = [];
    p.on("pageerror", (x) => {
      console.log(x.message, x.stack);
      errors.push(x.message);
    });
    p.on("dialog", async (d) => d.accept());
    const click = (a) =>
      p
        .locator('[data-a="' + a + '"]')
        .first()
        .click();
    await p.goto("http://localhost:49352");
    const state = () =>
      p.evaluate(() => fetch("/api/state").then((r) => r.json()));
    const date = require("./plan").day();
    const input = tmp + "/input.json",
      item = {
        id: q.id,
        mode: "变式",
        why: "私有依据",
        goal: "练习",
        watch: "方向",
        next: "复习",
        oral: "参考口述",
      };
    fs.writeFileSync(input, JSON.stringify({ date, items: [item] }));
    const runCLI = (...args) =>
      require("child_process").execFileSync(
        process.execPath,
        [tmp + "/lesson.js", ...args],
        { encoding: "utf8", stdio: "pipe" },
      );
    const version = runCLI("draft", input).trim().split(" ").at(-1);
    assert.throws(() => runCLI("publish", date, "stale"));
    await p.fill("#key", "student");
    await click("login");
    await p.waitForSelector(".spread");
    let a1 = await state();
    assert(
      !a1.total &&
        !a1.lessons &&
        !JSON.stringify(a1).match(/私有依据|参考口述|"answer"|"standard"/),
    );
    runCLI("publish", date, version);
    await p.reload();
    await click("q:q-turn");

    await p.route("**/api/asr", (route) =>
      route.fulfill({ json: { text: "语音输入" } }),
    );
    await p.route("**/api/audio", (route) =>
      route.fulfill({ json: { file: "1234-aaaa.webm" } }),
    );
    await click("record");
    await click("pause");
    await click("pause");
    await click("record");
    await p.waitForFunction(() =>
      document.getElementById("talk").value.includes("语音输入"),
    );
    await p.fill("#talk", "保留草稿");
    await p.goBack();
    await p.waitForSelector(".spread");
    await click("q:q-turn");
    assert.equal(await p.inputValue("#talk"), "保留草稿");
    await p.fill("#talk", "测试一下");
    await click("send");
    await p.waitForSelector('#status:has-text("试麦")');
    await click("opt:0");
    assert.equal(await p.locator(".chosen i").innerText(), "已选");
    sample.feedback = "注意动能看速率";
    sample.ask = "动能公式中哪一个量变了？";
    await p.fill("#talk", example);
    await click("send");
    await p.waitForSelector('#personal:has-text("注意动能")');
    assert((await p.innerText(".verdict.fail")).includes("你选 A，正确 B"));
    assert.equal(await p.innerText(".opt.wrong i"), "× 你选的");
    assert.equal(await p.innerText(".opt.right i"), "✓ 正确答案");
    const oldHeight = await p
      .locator("article")
      .evaluate((n) => n.clientHeight);
    await click("resize");
    assert.notEqual(
      oldHeight,
      await p.locator("article").evaluate((n) => n.clientHeight),
    );
    await click("resize");
    await click("resize");
    await click("refs");
    await click("close");
    assert((await p.innerText("#personal")).includes(sample.feedback));
    Object.assign(sample, {
      status: "部分",
      quote: "速率没变",
      feedback: "已经分清方向和速率",
      solution: "动能与速率的平方成正比。",
    });
    await p.fill("#talk", example);
    await click("reply");
    await p.waitForSelector('#personal:has-text("已经分清")');
    await p.fill("#talk", "为什么只看速率？");
    await click("reply");
    await p.waitForSelector("#personal .line:nth-child(6)");
    assert(!(await p.innerText("#personal")).includes("§"));
    assert.equal((await state()).queue.length, 0);
    await click("next");
    await click("past:0");
    await p.waitForSelector('#personal:has-text("已经分清")');
    assert.equal(await p.locator("footer a").count(), 2);
    assert((await p.innerText("#personal")).includes("为什么只看速率"));
    await p.goBack();
    await p.waitForSelector(".spread");
    await p.click("#logout");
    await p.waitForSelector("#key");
    await p.setViewportSize({ width: 1366, height: 840 });
    await p.fill("#key", "coach");
    await click("login");
    await click("day:1");
    await p.waitForSelector(".sheets");
    assert((await p.innerText(".sheets")).includes(example));
    await click("desk:plan");
    await p.waitForSelector('.sheets:has-text("私有依据")');
    assert(!(await p.innerText("body")).match(/化学|英语|undefined/));
    assert.deepEqual(errors, []);
    // Exercise a future weekend without changing the computer clock or any real records.
    const lesson = require(tmp + "/lesson.js");
    const quiz = {
      date: "2026-12-26",
      kind: "quiz",
      items: before.rows
        .filter((x) => x.options.length)
        .slice(0, 15)
        .map((x, i) => ({ ...item, id: x.id, model: "模型" + (i % 5) })),
    };
    assert.throws(() => lesson.validate({ ...quiz, date: "2026-12-19" }, {}));
    lesson.validate(quiz, {});
    assert.throws(() =>
      lesson.validate(
        {
          ...quiz,
          items: quiz.items.map((x) => ({ ...x, model: "单一模型" })),
        },
        {},
      ),
    );
    const group = ["轻复习", "深复习", "引导", "辨析", "迁移"].map(
      (role, i) => ({ role, scene: String(i), teaching: { candidates: [{}] } }),
    );
    const theme = {
      kind: "theme",
      theme: "检验",
      items: group,
      date: "2026-12-19",
    };
    lesson.validate(theme, {});
    group[3].scene = group[4].scene;
    assert.throws(() => lesson.validate(theme, {}));
    const intensive = {
      ...theme,
      intensive: true,
      items: [
        "深复习",
        "深复习",
        "轻复习",
        "回头看",
        "引导",
        "辨析",
        "辨析",
        "方法比较",
        "迁移",
      ].map((role, i) => ({
        role,
        scene: String(i),
        teaching: { candidates: [{}, {}] },
        from: "original",
        on: date,
        review: "回看",
      })),
    };
    lesson.validate(intensive, {});
    assert.throws(() =>
      lesson.validate({ ...intensive, intensive: false }, {}),
    );
    assert.throws(() =>
      lesson.validate({ ...intensive, items: intensive.items.slice(1) }, {}),
    );
    const probe = {
      kind: "probe",
      date,
      theme: "摸底",
      items: Array.from({ length: 9 }, (_, i) => ({
        role: String(Math.floor(i / 3)),
        q: { criteria: [{}, {}] },
        teaching: {
          diagnostic: true,
          candidates: [{ point: 1 }, { point: 2 }],
        },
      })),
    };
    lesson.validate(probe, {});
    probe.items[5].role = "2";
    assert.throws(() => lesson.validate(probe, {}));
    // Freeze new Date() as well as Date.now() for the historical weekend fixture.
    const realDate = Date;
    global.Date = class extends realDate {
      constructor(...args) {
        super(...(args.length ? args : [Date.now()]));
      }
    };
    const sat = Date.parse("2026-12-26T00:01Z");
    Date.now = () => sat;
    const live = {
      kind: "quiz",
      version: "quizTest",
      items: quiz.items.map((x) => ({
        q: before.rows.find((y) => y.id === x.id),
      })),
    };
    const prior = { version: "practice-A", items: live.items.slice(0, 5) };
    const ongoing = {
      "2026-12-19": { live: prior },
      "2026-12-20": {
        draft: { version: "draft-B", items: live.items.slice(5, 7) },
      },
      [quiz.date]: { live },
    };
    const writeBook = () =>
      fs.writeFileSync(tmp + "/data/lessons.json", JSON.stringify(ongoing));
    writeBook();
    const fixture = { questions: [], records: [] };
    const view = (d) => lesson.daily(fixture, d);
    assert.equal(view("2026-12-21").queue.length, 5);
    assert.equal(view("2026-12-21").carriedFrom, "2026-12-19");
    const answer = (i, date, lesson = prior.version) =>
      fixture.records.push({
        lesson,
        questionId: prior.items[i].q.id,
        createdAt: date + "T11:00:00Z",
      });
    answer(0, "2026-12-19");
    answer(2, "2026-12-20");
    answer(4, "2026-12-21", "old-version");
    assert.deepEqual(
      view("2026-12-25").queue.map((q) => q.id),
      [1, 3, 4].map((i) => prior.items[i].q.id),
    );
    assert.equal(view("2026-12-26").version, live.version);
    assert.equal(view("2026-12-27").version, live.version);
    assert.equal(view("2026-12-28").queue.length, 3);
    for (const i of [1, 3, 4]) answer(i, "2026-12-28");
    assert.equal(view("2026-12-28").done, 5);
    assert.equal(view("2026-12-29").total, 0);
    fixture.records.length = 1;
    ongoing["2026-12-22"] = {
      live: { version: "replacement", items: prior.items.slice(0, 1) },
    };
    writeBook();
    assert.equal(view("2026-12-23").queue.length, 1);
    answer(0, "2026-12-23", "replacement");
    assert.equal(view("2026-12-24").total, 0);
    console.log(
      "PASS whole/partial carry, draft, weekend pause/resume, completion and replacement",
    );
    fs.writeFileSync(
      tmp + "/data/lessons.json",
      JSON.stringify({ [quiz.date]: { live } }),
    );
    await p.click("#logout");
    await p.waitForSelector("#key");
    await p.setViewportSize({ width: 360, height: 800 });
    await p.fill("#key", "student");
    await click("login");
    await p.waitForSelector(".spread");
    let s = await state();
    assert.equal(s.total, 15);
    assert(!s.queue[0].criteria.length && !s.queue[0].answer);
    const answerOne = async () => {
      await click("q:" + s.queue[0].id);
      await click("opt:0");
      await click("feel:确定");
      await click("send");
    };
    await answerOne();
    await p.waitForFunction(() =>
      fetch("/api/state")
        .then((r) => r.json())
        .then((s) => s.done === 1 && s.queue.length === 14),
    );
    Date.now = () => sat + 86400000;
    await p.reload();
    await p.waitForSelector(".spread");
    s = await state();
    assert.equal(s.done, 1);
    assert.equal(s.queue.length, 14);
    let sealed = JSON.parse(
      fs.readFileSync(tmp + "/data/state.json"),
    ).records.at(-1);
    assert.equal(sealed.analysis.state, "sealed");
    assert.equal(
      await p.evaluate(
        (id) => fetch("/api/result?id=" + id).then((r) => r.status),
        sealed.id,
      ),
      404,
    );
    assert(!s.history.some((x) => x.id === sealed.id));
    assert(!s.rows.some((x) => x.id === sealed.questionId));
    await click("finish");
    await p.waitForFunction(() =>
      document.body.innerText.includes("小测已交卷"),
    );
    s = await state();
    assert.equal(s.done, 1);
    assert.equal(s.queue.length, 0);
    assert(s.history.some((x) => x.id === sealed.id));
    await click("past:0");
    await p.waitForSelector("#personal");
    await click("refs");
    await click("close");
    Date.now = () => sat + 2 * 86400000;
    assert.equal((await state()).total, 0);
    const more = async (index, limit) => {
      const saturday = sat + 7 * 86400000 * index;
      Date.now = () => saturday;
      const next = { ...live, version: "test" + index };
      fs.writeFileSync(
        tmp + "/data/lessons.json",
        JSON.stringify({ [day(saturday)]: { live: next } }),
      );
      let a = await state();
      for (const q of a.queue.slice(0, limit)) {
        const x = await p.evaluate(
          async ({ q, v }) => {
            const resp = await fetch("/api/submit", {
              method: "POST",
              headers: { "x-lab": "1" },
              body: JSON.stringify({
                quiz: v,
                id: crypto.randomUUID(),
                questionId: q.id,
                confidence: "没把握",
                sel: [q.options[0]],
                first: "",
                files: [],
              }),
            });
            return resp.json();
          },
          { q, v: next.version },
        );
        assert.deepEqual(x, { saved: true });
      }
      a = await state();
      assert.equal(a.done, limit);
      assert.equal(a.closed, limit === 15);
      Date.now = () => saturday + 172800000;
      await state();
      assert(
        !JSON.parse(fs.readFileSync(tmp + "/data/state.json")).records.some(
          (r) => r.analysis?.state === "sealed",
        ),
      );
    };
    await more(1, 15);
    await more(2, 3);
    global.Date = realDate;
    assert.deepEqual(errors, []);
    console.log(
      "PASS review/transfer validation, quiz dates, resume, sealed feedback, early finish and release",
    );

    console.log(
      "PASS manual plans, access, draft, navigation, feedback, follow, history, coach",
    );
  } finally {
    await browser.close();
  }
}
run()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
