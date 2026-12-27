// Private, single-student journal. The training state never references these rows.
const { DatabaseSync } = require("node:sqlite"),
  fs = require("node:fs"),
  path = require("node:path");
const dir = path.join(__dirname, "data", "journal");
fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(path.join(dir, "index.sqlite"));
db.exec(`PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS notes (seq INTEGER PRIMARY KEY, id TEXT UNIQUE NOT NULL, subject TEXT NOT NULL, created INTEGER NOT NULL, text TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS by_subject ON notes(subject,seq);
CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY, note TEXT REFERENCES notes(id), pos INTEGER, mime TEXT, created INTEGER, transcript TEXT, status TEXT, thumb INTEGER);
CREATE INDEX IF NOT EXISTS by_note ON media(note,pos);`);
const subjects = ["语文", "数学", "英语", "物理", "化学", "地理"];
const uuid = (x) =>
  typeof x === "string" &&
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(x);
const get = (sql, ...args) => db.prepare(sql).get(...args),
  run = (sql, ...args) => db.prepare(sql).run(...args);
function cleanup() {
  for (const { id } of db
    .prepare("SELECT id FROM media WHERE note IS NULL AND created<? LIMIT 200")
    .all(Date.now() - 7 * 86400000)) {
    for (const suffix of ["", ".jpg"])
      fs.rmSync(path.join(dir, id + suffix), { force: true });
    run("DELETE FROM media WHERE id=?", id);
  }
}
async function bytes(r, limit) {
  const parts = [];
  let n = 0;
  for await (const chunk of r) {
    n += chunk.length;
    if (n <= limit) parts.push(chunk);
  }
  return n > limit ? null : Buffer.concat(parts);
}
let busy = false;
async function drain(asr) {
  if (busy) return;
  busy = true;
  try {
    for (;;) {
      const row = get(
        "SELECT id FROM media WHERE status='pending' AND note IS NOT NULL ORDER BY created LIMIT 1",
      );
      if (!row) break;
      let text = "";
      try {
        text = (
          await asr(await fs.promises.readFile(path.join(dir, row.id)), true)
        ).text.trim();
      } catch {}
      run(
        "UPDATE media SET transcript=?,status=? WHERE id=?",
        text,
        text ? "ready" : "failed",
        row.id,
      );
    }
  } catch (e) {
    console.error("journal ASR", e.code);
  } finally {
    busy = false;
  }
}
function valid(buf, mime) {
  const sig = buf.subarray(0, 12).toString("hex");
  return !!(
    {
      "image/jpeg": sig.startsWith("ffd8ff"),
      "image/png": sig.startsWith("89504e470d0a1a0a"),
      "image/webp": sig.startsWith("52494646") && sig.endsWith("57454250"),
      "audio/webm": sig.startsWith("1a45dfa3"),
      "audio/ogg": sig.startsWith("4f676753"),
      "audio/mp4": sig.slice(8, 16) === "66747970",
    }[mime] && buf.length > 20
  );
}
let swept = 0;
module.exports = async ({ req, res, u, coach, json, transcribe }) => {
  const action = u.pathname.slice("/api/journal/".length),
    q = u.searchParams,
    id = q.get("id"),
    sub = q.get("subject");
  const fail = (error, code = 400) => json({ error }, code);
  if (Date.now() - swept > 86400000) {
    swept = Date.now();
    try {
      cleanup();
    } catch {}
  }
  if (req.method === "GET") {
    if (action === "subjects") {
      drain(transcribe);
      return json({
        coach,
        subjects: subjects.map((subject) => ({
          subject,
          ...get(
            "SELECT count(*) AS total,max(created) AS last,count(CASE WHEN created>=? THEN 1 END) AS recent FROM notes WHERE subject=?",
            Date.now() - 30 * 86400000,
            subject,
          ),
        })),
      });
    }
    if (action === "list" && subjects.includes(sub)) {
      const date = q.get("date"),
        from = date ? Date.parse(date + "T00:00:00+08:00") : 0;
      if (!Number.isFinite(from)) return fail("日期无效");
      const rows = db
        .prepare(
          "SELECT * FROM notes WHERE subject=? AND seq<? AND created>=? AND created<? ORDER BY seq DESC LIMIT 16",
        )
        .all(
          sub,
          Number(q.get("before")) || Number.MAX_SAFE_INTEGER,
          from,
          date ? from + 86400000 : Number.MAX_SAFE_INTEGER,
        );
      return json({
        more: rows.length > 15,
        items: rows.slice(0, 15).map((r) => ({
          ...r,
          media: db
            .prepare(
              "SELECT id,mime,transcript,status,thumb FROM media WHERE note=? ORDER BY pos",
            )
            .all(r.id),
        })),
      });
    }
    if (action === "file" && uuid(id)) {
      const row = get(
        "SELECT mime,thumb FROM media WHERE id=? AND note IS NOT NULL",
        id,
      );
      if (!row) return fail("找不到附件", 404);
      const thumb = row.thumb && q.has("thumb"),
        file = path.join(dir, id + (thumb ? ".jpg" : ""));
      const size = fs.statSync(file).size;
      let start = 0,
        end = size - 1,
        code = 200;
      const m = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
      if (m) {
        start = Number(m[1]);
        if (m[2]) end = Math.min(Number(m[2]), end);
        if (start > end) return fail("范围无效", 416);
        code = 206;
        res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
      }
      res.writeHead(code, {
        "Content-Type": thumb ? "image/jpeg" : row.mime,
        "Content-Length": end - start + 1,
        "Accept-Ranges": "bytes",
        "Cross-Origin-Resource-Policy": "same-origin",
      });
      const stream = fs.createReadStream(file, { start, end });
      stream.on("error", () => res.destroy());
      res.on("close", () => stream.destroy());
      stream.pipe(res);
      return;
    }
  }
  if (req.method !== "POST" || coach || !uuid(id)) return fail("无法操作", 403);
  if (action === "upload") {
    const mime = q.get("mime") || "",
      n = Number(q.get("thumb") || 0);
    const b = await bytes(req, 26 * 1024 * 1024);
    if (!b) return fail("单个附件请控制在 25 MB 内", 413);
    if (
      !Number.isInteger(n) ||
      n < 0 ||
      n > 1024 * 1024 ||
      n > b.length ||
      b.length - n > 25 * 1024 * 1024 ||
      !valid(b.subarray(n), mime) ||
      (n &&
        (!mime.startsWith("image/") || !valid(b.subarray(0, n), "image/jpeg")))
    )
      return fail("附件格式无法识别，请重新拍摄或录音");
    if (!get("SELECT id FROM media WHERE id=?", id)) {
      if (fs.statfsSync(dir).bavail * fs.statfsSync(dir).bsize < 2e9)
        return fail("存储空间不足，请联系维护者", 507);
      const file = path.join(dir, id);
      fs.writeFileSync(file, b.subarray(n), { mode: 0o600, flush: true });
      if (n)
        fs.writeFileSync(file + ".jpg", b.subarray(0, n), {
          mode: 0o600,
          flush: true,
        });
      run(
        "INSERT INTO media(id,mime,created,thumb) VALUES(?,?,?,?)",
        id,
        mime,
        Date.now(),
        n ? 1 : 0,
      );
    }
    return json({ ok: true });
  }
  if (action === "retry") {
    run(
      "UPDATE media SET status='pending' WHERE id=? AND note IS NOT NULL AND status='failed'",
      id,
    );
    drain(transcribe);
    return json({ ok: true });
  }
  if (action === "save" && subjects.includes(sub)) {
    let input;
    try {
      input = JSON.parse(await bytes(req, 32000));
    } catch {}
    const text = typeof input?.text === "string" ? input.text.trim() : null,
      ids = input?.ids;
    if (
      typeof text !== "string" ||
      text.length > 3000 ||
      !Array.isArray(ids) ||
      ids.length > 20 ||
      (!text && !ids.length) ||
      !ids.every(uuid) ||
      new Set(ids).size !== ids.length
    )
      return fail("请检查留言内容");
    if (get("SELECT id FROM notes WHERE id=? AND subject=?", id, sub))
      return json({ ok: true });
    if (
      ids.some(
        (x) => !get("SELECT id FROM media WHERE id=? AND note IS NULL", x),
      )
    )
      return fail("附件需要重新上传", 409);
    db.exec("BEGIN IMMEDIATE");
    try {
      run(
        "INSERT INTO notes(id,subject,created,text) VALUES(?,?,?,?)",
        id,
        sub,
        Date.now(),
        text,
      );
      ids.forEach((x, i) =>
        run(
          "UPDATE media SET note=?,pos=?,status=CASE WHEN mime LIKE 'audio/%' THEN 'pending' END WHERE id=?",
          id,
          i,
          x,
        ),
      );
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    json({ ok: true });
    drain(transcribe);
    return;
  }
  return fail("无此操作", 404);
};
