const { chromium } = require("playwright-core"),
  fs = require("fs"),
  assert = require("node:assert/strict"),
  crypto = require("crypto");
const { plan, day } = require("./plan");
const record = (date, correct = true) => ({
  kind: "复盘",
  createdAt: date,
  grade: "独立",
  confidence: "确定",
  first: "理由",
  questionId: "q-turn",
  correct,
});
const p = (...dates) =>
  plan(
    [],
    dates.map((d) => (typeof d === "string" ? record(d) : d)),
    "",
    "2026-12-12",
  ).rows[0];
assert.equal(day("2026-12-11T16:01Z"), "2026-12-12");
assert.equal(p("2026-12-01", "2026-12-01").due, "2026-12-04");
assert.equal(p("2026-12-01", "2026-12-02").level, 1);
assert.equal(p("2026-12-01", "2026-12-04").due, "2026-12-11");
assert.equal(p("2026-12-01", record("2026-12-04", false)).due, "2026-12-05");
assert.equal(plan([], [], "摩擦与临界").queue[0].topic, "摩擦与临界");
assert.equal(
  plan([], [record("2026-12-11", false)], "摩擦与临界", "2026-12-12").queue[0]
    .id,
  "q-turn",
);
assert.equal(
  plan([], [record("2026-12-12", false)], "", "2026-12-12").queue[0].id,
  "q-mass",
);
const testEvidence = plan(
  [],
  [
    record("2026-12-07"),
    record("2026-12-08"),
    { ...record("2026-12-09"), questionId: "q-mass" },
    record("2026-12-10"),
    record("2026-12-10"),
  ],
  "",
  "2026-12-12",
).evidence;
assert.equal(testEvidence.repeat.length, 1);
assert.equal(testEvidence.transfer.length, 1);
assert.equal(p({ ...record("2026-12-10"), verified: false }).due, "2026-12-11");
assert.equal(
  p({ ...record("2026-12-10"), correct: null, verified: true }).due,
  "2026-12-13",
);
async function run() {
  process.env.PORT = "49231";
  delete process.env.DEEPSEEK_API_KEY;
  const tmp = fs.mkdtempSync(
    require("path").join(require("os").tmpdir(), "phys-"),
  );
  for (let f of ["server.js", "plan.js", "public"])
    fs.cpSync(f, tmp + "/" + f, { recursive: true });
  fs.mkdirSync(tmp + "/data");
  fs.mkdirSync(tmp + "/uploads");
  fs.writeFileSync(
    tmp + "/data/state.json",
    '{"questions":[],"records":[],"progress":{}}',
  );
  fs.writeFileSync(
    tmp + "/data/access.json",
    JSON.stringify(
      Object.fromEntries(
        ["coach", "student"].map((k) => [
          k,
          crypto.createHash("sha256").update(k).digest("hex"),
        ]),
      ),
    ),
  );
  require(tmp + "/server.js");
  const b = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const page = await b.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(4000);
    page.on("pageerror", (x) => console.log("error", x.message));
    page.on("dialog", async (d) => {
      console.log(d.message());
      await d.accept();
    });
    let click = (a) =>
      page
        .locator('[data-a="' + a + '"]')
        .first()
        .click();
    await page.goto("http://localhost:49231");
    for (let role of ["student", "coach"]) {
      await page.waitForSelector("#key");
      await page.screenshot({ path: "login.png" });
      await page.fill("#key", role);
      await click("login");
      await page.waitForSelector(".hero");
      if (role === "student") {
        await page.waitForSelector(".row");
        await page.screenshot({ path: "student.png" });
        await click("q:q-turn");
        await page.screenshot({ path: "task.png", fullPage: true });
        await click("opt:1");
        await click("feel:确定");
        await page.fill("#talk", "速率相同，方向不同。");
        await click("send");
        await page.waitForSelector("[data-a=reveal]");
        await page.screenshot({ path: "talk.png", fullPage: true });
        await click("reveal");
        await page.waitForSelector("#end");
        await page.reload();
        await click("q:q-turn");
        await page.screenshot({ path: "end.png", fullPage: true });
        await click("pass");
        await page.waitForSelector(".row");
        await click("q:q-clay");
        await click("opt:0");
        await click("feel:确定");
        await page.fill("#talk", "动量守恒");
        await click("send");
        await page.waitForSelector("[data-a=reveal]");
        await page.screenshot({ path: "talk.png", fullPage: true });
        await click("reveal");
        await click("retry");
        await page.waitForSelector(".row");
        await page.click("#logout");
      } else {
        await page.waitForSelector("#note");
        await page.screenshot({ path: "review.png", fullPage: true });
        await page.fill("#note", "下周再看");
        await page.selectOption("#focus", "碰撞与守恒");
        await click("note");
        await page.locator(".last").filter({ hasText: "下周再看" }).waitFor();
        await page.screenshot({ path: "coach.png" });
        const review = page
          .locator("details")
          .filter({ hasText: "小球原速弹回" })
          .first();
        await review.locator("summary").first().click();
        await review.locator("button").first().click();
        await page
          .getByText(/人工标记再练/)
          .first()
          .waitFor();
        await page
          .locator("details")
          .filter({ hasText: "人工标记再练" })
          .first()
          .locator("summary")
          .first()
          .click();
        await page.getByText("撤销人工复核").first().click();
        await page
          .getByText(/自评独立/)
          .first()
          .waitFor();
        assert((await page.innerText("main")).includes("确定却答错"));
      }
    }
    console.log("PASS");
  } finally {
    await b.close();
  }
}
run()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
