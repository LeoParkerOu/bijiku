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
  const tmp = fs.mkdtempSync(
    require("path").join(require("os").tmpdir(), "physics-"),
  );
  for (let name of [
    "public",
    "plan.js",
    "analysis.js",
    "server.js",
    "lesson.js",
    "concepts.js",
  ])
    fs.cpSync(name, tmp + "/" + name, { recursive: true });
  fs.mkdirSync(tmp + "/data");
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
      choices: [{ message: { content: JSON.stringify(sample) } }],
    }),
  });
  require(tmp + "/server.js");
  const browser = await chromium.launch({ channel: "msedge" });
  try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    p.setDefaultTimeout(4500);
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
    await p.fill("#talk", "保留草稿");
    await p.goBack();
    await p.waitForSelector(".spread");
    await click("q:q-turn");
    assert.equal(await p.inputValue("#talk"), "保留草稿");
    await p.fill("#talk", "测试一下");
    await click("send");
    await p.waitForSelector('#status:has-text("试麦")');
    sample.feedback = "注意动能看速率";
    sample.ask = "动能公式中哪一个量变了？";
    await p.fill("#talk", example);
    await click("send");
    await p.waitForSelector("#personal textarea");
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
    assert(!(await p.locator("textarea").count()));
    assert.equal((await state()).queue.length, 0);
    await click("next");
    await click("past:0");
    await p.waitForSelector('#personal:has-text("已经分清")');
    assert.equal(await p.locator("footer a").count(), 2);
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
