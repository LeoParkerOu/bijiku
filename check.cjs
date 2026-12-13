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
  const tmp = fs.mkdtempSync(
    require("path").join(require("os").tmpdir(), "physics-"),
  );
  for (let name of [
    "public",
    "plan.js",
    "analysis.js",
    "server.js",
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
    for (const role of ["student", "coach"]) {
      await p.fill("#key", role);
      await click("login");
      await p.waitForSelector(".hero");
      assert(!(await p.innerText("body")).match(/化学|英语|undefined/));
      assert.equal(await p.locator("footer a").count(), 2);
      if (role === "student") {
        const s = await p.evaluate(() =>
          fetch("/api/state").then((r) => r.json()),
        );
        assert(
          !s.rows.some((x) => x.answer || x.criteria.some((c) => c.standard)) &&
            !s.records,
        );
        await click("q:q-turn");
        assert.equal(await p.inputValue("#talk"), "测试一下");
        await click("send");
        await p.getByText(/未记入/).waitFor();
        await p.fill("#talk", example);
        await p.screenshot({ path: "practice.png", fullPage: true });
        await click("send");
        await p.waitForSelector("#end");
        await click("next");
        await p.waitForSelector("#talk");
        await click("back");
        await p.waitForSelector(".hero");
        await p.click("#logout");
      } else {
        await p.waitForSelector("#note");
        await p.locator(".record summary").first().click();
        await p.waitForSelector(".mistake");
        await p.screenshot({ path: "coach.png", fullPage: true });
        assert.equal(await p.locator(".analysis section:visible").count(), 2);
        assert.equal(await p.locator(".record .mistake:visible").count(), 1);
        await p.selectOption("#focus", "动量与动能");
        await p.fill("#note", "再看方向");
        await click("note");
        await p.waitForSelector(".last");
      }
    }
    assert.deepEqual(errors, []);
    let s = JSON.parse(fs.readFileSync(tmp + "/data/state.json"));
    assert.equal(s.records.length, 2);
    assert(!s.draft);
    assert.equal(s.records[1].analysis.state, "ready");
    console.log(
      "PASS",
      ids.length,
      "questions",
      Object.values(points).reduce((n, q) => n + q.criteria.length, 0),
      "points",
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
