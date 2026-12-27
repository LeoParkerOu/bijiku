const { chromium } = require("playwright-core"),
  fs = require("fs"),
  crypto = require("crypto"),
  assert = require("assert/strict"),
  path = require("path");
const tmp = fs.mkdtempSync(path.join(require("os").tmpdir(), "log-test-"));
for (const f of [
  "server.js",
  "analysis.js",
  "lesson.js",
  "tutor.js",
  "concepts.js",
  "branches.json",
  "plan.js",
  "journal.js",
  "public",
])
  fs.cpSync(f, path.join(tmp, f), { recursive: true });
fs.symlinkSync(__dirname + "/runtime", tmp + "/runtime", "junction");
fs.mkdirSync(tmp + "/data");
const roles = ["student", "coach"];
fs.writeFileSync(
  tmp + "/data/access.json",
  JSON.stringify(
    Object.fromEntries(
      roles.map((r) => [
        r,
        crypto.createHash("sha256").update(r).digest("hex"),
      ]),
    ),
  ),
);
const state = JSON.stringify({ records: [], questions: [], progress: {} });
fs.writeFileSync(tmp + "/data/state.json", state);
process.env.PORT = "49767";
const base = "http://127.0.0.1:49767";
require(tmp + "/server.js");
async function run() {
  const b = await chromium.launch({
    channel: "msedge",
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  });
  try {
    const p = await b.newPage({ viewport: { width: 360, height: 800 } });
    p.setDefaultTimeout(4500);
    const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    const api = (a, data) =>
      p.request.post(base + "/api/" + a, { data, headers: { "X-Lab": "1" } });
    assert.equal(
      (await p.request.get(base + "/api/journal/subjects")).status(),
      401,
    );
    await api("login", "student");
    await p.goto(base);
    await p.waitForSelector("[data-a=journal]");
    const shot = async (name) => {
      if (process.env.SHOTS)
        await p.screenshot({ path: name + ".png", fullPage: true });
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    };
    await shot("begin");
    await p.click("[data-a=journal]");
    await p.waitForSelector("#choices a");
    assert.equal(await p.locator("#choices a").count(), 6);
    await shot("six");
    await p.click("#choices a");
    await p.waitForSelector("#composer");
    const pic = await p.screenshot();
    const testFile = { name: "test.png", mimeType: "image/png", buffer: pic };
    await p.setInputFiles("#gallery", [testFile, testFile]);
    await p.waitForSelector("#tray img");
    await p.setInputFiles("#camera", testFile);
    await p.waitForSelector("#tray div:nth-child(3)");
    await p.click("#record");
    await p.waitForSelector(".live");
    await p.waitForTimeout(1400);
    await p.click("#record");
    await p.waitForSelector("#tray audio");
    await p.click("#type");
    await p.fill("#words", "作文 <test>");
    await p.waitForTimeout(250);
    await p.reload();
    await p.waitForSelector("#tray audio");
    assert.equal(await p.locator("#tray img").count(), 3);
    await shot("tray");
    await p.route("**/api/journal/save?*", (r) => r.abort(), { times: 1 });
    await p.click("#send");
    await p.waitForFunction(() => document.body.innerText.includes("重试"));
    await p.click("#send");
    await p.waitForSelector("article audio");
    await p.waitForTimeout(200);
    await shot("log");
    assert.equal(await p.locator("article img").count(), 3);
    await p.click("article img");
    await p.waitForSelector("dialog[open]");
    const src = await p.locator("#full").getAttribute("src");
    assert.deepEqual(await (await p.request.get(base + src)).body(), pic);
    await p.click("#close");
    const audio = await p.locator("article audio").getAttribute("src");
    assert.equal(
      (
        await p.request.get(base + audio, { headers: { Range: "bytes=0-10" } })
      ).status(),
      206,
    );
    const row = (
      await (
        await p.request.get(base + "/api/journal/list?subject=语文")
      ).json()
    ).items[0];
    assert.equal(row.text, "作文 <test>");
    assert.equal(
      (
        await api(
          "journal/save?subject=语文&id=" + row.id,
          JSON.stringify({ ids: row.media.map((m) => m.id), text: row.text }),
        )
      ).status(),
      200,
    );
    await p.click("#back");
    await p.click("#choices a:nth-child(2)");
    await p.waitForSelector("#composer");
    await p.click("#type");
    await p.fill("#words", "测试");
    await p.click("#send");
    await p.waitForSelector("article");
    assert.equal(await p.locator("article img").count(), 0);
    await api("logout", "");
    assert.equal((await p.request.get(base + src)).status(), 401);
    await api("login", "coach");
    await p.setViewportSize({ width: 1280, height: 820 });
    await p.goto(base + "/?desk=1");
    await p.click("[data-a=journal]");
    await p.click("#choices a");
    await p.waitForSelector("article");
    await shot("coach-log");
    assert.equal(await p.locator("article").count(), 1);
    assert.equal(await p.locator("#composer").isVisible(), false);
    assert.equal(
      (
        await api(
          "journal/save?subject=数学&id=" + crypto.randomUUID(),
          '{"text":"test","ids":[]}',
        )
      ).status(),
      403,
    );
    await p.click("#filter");
    await p.fill("#date", "2001-01-01");
    await p.waitForSelector("#feed>p");
    await p.click("#reset");
    await p.waitForSelector("article");
    assert.equal(fs.readFileSync(tmp + "/data/state.json", "utf8"), state);
    assert.deepEqual(errs, []);
    console.log(
      "PASS subject isolation, browser drafts, multi-photo, audio, retry, idempotence, coach, date, original, range, privacy, physics unchanged",
    );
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
