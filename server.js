const http = require("http"),
  fs = require("fs"),
  path = require("path"),
  crypto = require("crypto");
const { execFile } = require("child_process");
const root = __dirname,
  pub = path.join(root, "public"),
  data = path.join(root, "data"),
  up = path.join(root, "uploads"),
  sf = path.join(data, "state.json");
const mime = {
  ".html": "text/html;charset=utf-8",
  ".js": "text/javascript;charset=utf-8",
  ".css": "text/css;charset=utf-8",
};
const read = () => JSON.parse(fs.readFileSync(sf));
const write = (s) => {
  fs.writeFileSync(sf + ".tmp", JSON.stringify(s, null, 2));
  fs.renameSync(sf + ".tmp", sf);
};
const body = (r) =>
  new Promise((ok, no) => {
    let a = [];
    let n = 0;
    r.on("data", (x) => {
      n += x.length;
      if (n > 8000000) no(Error("too large"));
      else a.push(x);
    });
    r.on("end", () => ok(Buffer.concat(a)));
    r.on("error", no);
  });
async function deepseek(payload) {
  if (!process.env.DEEPSEEK_API_KEY) throw new Error("未配置 DEEPSEEK_API_KEY");
  const r = await fetch("https://api.deepseek.com/chat/completions", {
    signal: AbortSignal.timeout(35000),
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + process.env.DEEPSEEK_API_KEY,
    },
    body: JSON.stringify({
      model: process.env.DEEPSEEK_MODEL || "deepseek-chat",
      temperature: 0.2,
      max_tokens: 1200,
      ...payload,
    }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || `DeepSeek API ${r.status}`);
  return j.choices?.[0]?.message?.content || "";
}

const { plan, day } = require("./plan");
const enqueue = require("./analysis").startWorker(read, write, plan, deepseek);
const access = JSON.parse(fs.readFileSync(path.join(data, "access.json")));
const hash = (x) => crypto.createHash("sha256").update(x).digest("hex");
const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, "http://x");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'",
    );
    const json = (v, status = 200) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(v));
    };
    if (u.pathname.startsWith("/api/")) {
      const post = req.method === "POST";
      if (post && req.headers["x-lab"] !== "1") return json({}, 403);
      if (u.pathname === "/api/login" && post) {
        const key = hash((await body(req)).toString().trim());
        if (![access.student, access.coach].includes(key)) return json({}, 401);
        res.setHeader(
          "Set-Cookie",
          "lab=" +
            key +
            "; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=15552000",
        );
        return json({ ok: true });
      }
      const cookie = (req.headers.cookie || "").match(
        /(?:^|; )lab=([a-f0-9]{64})(?:;|$)/,
      )?.[1];
      if (!cookie || ![access.student, access.coach].includes(cookie))
        return json({}, 401);
      const coach = cookie === access.coach;
      if (post && u.pathname === "/api/logout") {
        res.setHeader("Set-Cookie", "lab=; Secure; Path=/; Max-Age=0");
        return json({});
      }
      if (u.pathname === "/api/state") {
        let s = read(),
          p = plan(s.questions, s.records, s.focus);
        const clean = ({ answer, explanation, criteria, ask, ...q }) => ({
          criteria: criteria.map(({ prompt, skill }) => ({ prompt, skill })),
          ...q,
          multi: Array.isArray(answer),
        });
        return json({
          ...p,
          evidence: coach ? p.evidence : undefined,
          rows: coach
            ? p.rows.map((q) => ({ ...q, multi: Array.isArray(q.answer) }))
            : p.rows.map(clean),
          queue: p.queue.map(clean),
          extra: p.extra && clean(p.extra),
          coach,
          focus: p.topics.some((t) => t.name === s.focus) ? s.focus : "",
          draft:
            s.draft && p.rows.some((q) => q.id === s.draft.questionId)
              ? {
                  id: s.draft.id,
                  questionId: s.draft.questionId,
                  sel: s.draft.sel,
                  first: s.draft.first,
                  confidence: s.draft.confidence,
                  files: s.draft.files,
                }
              : undefined,
          records: coach
            ? s.records.filter((r) => p.rows.some((q) => q.id === r.questionId))
            : undefined,
          notes: coach
            ? s.notes?.filter(
                (n) => !n.focus || p.topics.some((t) => t.name === n.focus),
              )
            : undefined,
        });
      }
      if (coach && post && u.pathname === "/api/verify") {
        let p = JSON.parse(await body(req)),
          s = read(),
          r = s.records.find(
            (r) => r.id === p.id && r.kind === "复盘" && r.correct !== false,
          );
        if (!r) return json({}, 400);
        if (typeof r.verified === "boolean") delete r.verified;
        else r.verified = r.grade !== "独立";
        write(s);
        return json({});
      }
      if (coach && u.pathname === "/api/export") {
        const s = read();
        const catalog = plan(s.questions, []).rows;
        return json({
          catalog,
          records: s.records.filter((r) =>
            catalog.some((q) => q.id === r.questionId),
          ),
          notes: s.notes?.filter(
            (n) => !n.focus || catalog.some((q) => q.topic === n.focus),
          ),
        });
      }
      if (
        u.pathname === "/api/export" ||
        (u.pathname.startsWith("/api/play/") && !coach)
      )
        return json({}, 403);
      if (coach && /^\/api\/play\/[0-9]+-[a-f0-9-]+\.webm$/.test(u.pathname)) {
        const file = path.basename(u.pathname);
        if (
          !read().records.some(
            (r) => r.files?.includes(file) || r.file === file,
          )
        )
          return json({}, 404);
        res.setHeader("Content-Type", "audio/webm");
        return res.end(fs.readFileSync(path.join(up, file)));
      }
      if (post && u.pathname === "/api/retry" && coach) {
        let { id } = JSON.parse(await body(req)),
          s = read(),
          r = s.records.find((r) => r.id === id && r.subject === "physics");
        if (r?.analysis?.state !== "failed") return json({}, 400);
        r.analysis = { state: "pending" };
        write(s);
        enqueue();
        return json({});
      }
      if (post && u.pathname === "/api/submit" && !coach) {
        const p = JSON.parse(await body(req)),
          s = read();
        const q = plan(s.questions, []).rows.find((x) => x.id === p.questionId);
        if (!q || typeof p.id !== "string" || !p.id || p.id.length > 80)
          return json({}, 400);
        const ans = [q.answer].flat();
        const existing = s.records.find((r) => r.id === p.id);
        if (existing)
          return existing.questionId === q.id
            ? json({
                correct: existing.correct,
                explanation: q.explanation,
                answer: ans,
              })
            : json({}, 409);
        if (
          !Array.isArray(p.sel) ||
          p.sel.some((x) => !q.options.includes(x)) ||
          (q.options.length && !p.sel.length) ||
          (!Array.isArray(q.answer) && p.sel.length > 1) ||
          !["确定", "没把握"].includes(p.confidence) ||
          typeof p.first !== "string" ||
          !p.first.trim() ||
          p.first.length > 4000 ||
          !Array.isArray(p.files) ||
          p.files.some(
            (f) => typeof f !== "string" || !/^\d+-[0-9a-f-]+\.webm$/.test(f),
          )
        )
          return json({}, 400);
        if (
          /^(?:测试(?:一下|语音|录音|麦克风)?|随便说(?:一句|说)?|试一下|喂|你好|test(?:ing)?|hello|嗯|啊)+$/i.test(
            p.first.replace(/[\s，。！、,.?!？]/g, ""),
          )
        )
          return json({ test: true });
        const correct = q.options.length
          ? ans.length === p.sel.length && ans.every((x) => p.sel.includes(x))
          : null;
        const r = {
          id: p.id,
          questionId: q.id,
          topic: q.topic,
          subject: "physics",
          kind: "复盘",
          sel: p.sel,
          text: p.sel.join("、") || p.first,
          first: p.first.trim(),
          files: p.files,
          confidence: p.confidence,
          correct,
          createdAt: new Date().toISOString(),
          grade: "待核对",
          analysis: { state: "pending" },
        };
        if (s.draft?.id === p.id && s.draft.questionId === q.id) {
          if (s.draft.revealed) r.confidence = "没把握";
          r.legacyDraft = s.draft;
          delete s.draft;
        }
        s.records.push(r);
        s.progress.currentQuestionId = q.id;
        write(s);
        enqueue();
        return json({ correct, explanation: q.explanation, answer: ans }, 201);
      }

      if (post && u.pathname === "/api/note") {
        let p = JSON.parse(await body(req)),
          s = read();
        if (u.pathname === "/api/note") {
          if (
            !coach ||
            (p.focus &&
              !plan(s.questions, []).topics.some((t) => t.name === p.focus))
          )
            return json({}, 403);
          s.focus = p.focus || "";
          (s.notes ??= []).unshift({
            focus: s.focus,
            text: String(p.text).slice(0, 1500),
            date: day(),
          });
          write(s);
          return json({});
        }
      }
    }
    if (u.pathname === "/api/audio" && req.method === "POST") {
      const n = Date.now() + "-" + crypto.randomUUID() + ".webm";
      fs.writeFileSync(path.join(up, n), await body(req));
      res.writeHead(201, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ file: n }));
    }
    if (u.pathname === "/api/asr" && req.method === "POST") {
      const buf = await body(req);
      const id = crypto.randomUUID();
      const tin = "/tmp/asr-" + id + ".in";
      const tout = "/tmp/asr-" + id + ".wav";
      fs.writeFileSync(tin, buf);
      try {
        await new Promise((ok, no) =>
          execFile(
            "ffmpeg",
            [
              "-y",
              "-i",
              tin,
              "-ar",
              "16000",
              "-ac",
              "1",
              "-c:a",
              "pcm_s16le",
              tout,
            ],
            { timeout: 120000 },
            (e) => (e ? no(e) : ok()),
          ),
        );
        const fd = new FormData();
        fd.append(
          "file",
          new Blob([fs.readFileSync(tout)], { type: "audio/wav" }),
          "a.wav",
        );
        const r = await fetch("https://api.deepseek.com/v1/tools/asr", {
          signal: AbortSignal.timeout(45000),
          method: "POST",
          headers: { Authorization: "Bearer " + process.env.DEEPSEEK_API_KEY },
          body: fd,
        });
        const j = await r.json();
        if (!r.ok)
          throw new Error((j.error && j.error.message) || "ASR " + r.status);
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(
          JSON.stringify({
            text: j.text || "",
            duration_ms: j.duration_ms || 0,
          }),
        );
      } catch (e) {
        res.writeHead(500, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ error: "转写失败" }));
      } finally {
        try {
          fs.unlinkSync(tin);
        } catch (_) {}
        try {
          fs.unlinkSync(tout);
        } catch (_) {}
      }
    }
    let f = u.pathname === "/" ? "/index.html" : u.pathname,
      p = path.normalize(path.join(pub, f));
    if (!["/index.html", "/app.js", "/style.css"].includes(f)) {
      res.writeHead(403);
      return res.end();
    }
    if (fs.existsSync(p)) {
      res.writeHead(200, {
        "Content-Type": mime[path.extname(p)] || "application/octet-stream",
      });
      return res.end(fs.readFileSync(p));
    }
    res.writeHead(404);
    res.end();
  } catch (e) {
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "暂时无法处理，请重试" }));
  }
});
server.listen(process.env.PORT || 4177, process.env.HOST || "127.0.0.1", () =>
  console.log("Physics Trainer: local service ready"),
);
