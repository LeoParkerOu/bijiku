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
const { plan, day } = require("./plan");
const { daily, feedback } = require("./lesson");
const tutor = require("./tutor"),
  enqueue = tutor.start(read, write, plan);

function release(s, version) {
  s.quizClosed = version;
  for (const x of s.records)
    if (x.lesson === version && x.analysis?.state === "sealed") {
      x.analysis = x.first
        ? { state: "pending" }
        : {
            state: "ready",
            items: [],
            feedback: "已交卷。可以展开参考讲解，也可以直接问。",
            summary: "只提交选择，推理待核。",
          };
      x.grade = x.first ? "待核对" : "未讲解";
    }
}
function expire() {
  const s = read(),
    v = require("./lesson").slot(require("./lesson").load(), day())?.version;
  const old = s.records.find(
    (x) => x.analysis?.state === "sealed" && x.lesson !== v,
  );
  if (old) {
    release(s, old.lesson);
    write(s);
    enqueue();
  }
}
const access = JSON.parse(fs.readFileSync(path.join(data, "access.json")));
const hash = (x) => crypto.createHash("sha256").update(x).digest("hex");
async function transcribe(buf, journal = false) {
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
          ...(journal
            ? [
                "-protocol_whitelist",
                "file",
                "-format_whitelist",
                "matroska,webm,mov,mp4,m4a,3gp,3g2,mj2,ogg",
              ]
            : []),
          "-i",
          tin,
          ...(journal ? ["-t", "185", "-vn"] : []),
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
    return { text: j.text || "", duration_ms: j.duration_ms || 0 };
  } finally {
    try {
      fs.unlinkSync(tin);
    } catch (_) {}
    try {
      fs.unlinkSync(tout);
    } catch (_) {}
  }
}
const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, "http://x");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; img-src 'self' blob:; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'",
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
      if (u.pathname.startsWith("/api/journal/"))
        return await require("./journal")({
          req,
          res,
          u,
          coach,
          json,
          transcribe,
        });
      if (post && u.pathname === "/api/logout") {
        res.setHeader("Set-Cookie", "lab=; Secure; Path=/; Max-Age=0");
        return json({});
      }
      if (u.pathname === "/api/state") {
        expire();
        let s = read(),
          p = daily(s);
        res.setHeader(
          "Set-Cookie",
          "lab=" +
            cookie +
            "; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=15552000",
        );
        const clean = ({
          review,
          answer,
          criteria,
          id,
          title,
          prompt,
          topic,
          options,
          last,
          due,
          stage,
          reason,
          level,
          weak,
        }) => ({
          review,
          criteria: criteria.map(({ prompt, skill }) => ({ prompt, skill })),
          id,
          title,
          prompt,
          topic,
          options,
          last,
          due,
          stage,
          reason,
          level,
          weak,
          multi: Array.isArray(answer),
        });
        const current = require("./lesson").slot(p.lessons, p.today);
        const view = (q) =>
          p.mask.has(q.id)
            ? {
                id: q.id,
                options: q.options,
                prompt: q.prompt,
                criteria: [],
                stage: 0,
                topic: "综合辨析",
                title:
                  "第 " +
                  (current.items.findIndex((i) => i.q.id === q.id) + 1) +
                  " 题",
                multi: Array.isArray(q.answer),
                quiz: true,
                reason: "独立判断",
              }
            : ["bridge", "probe"].includes(current?.kind) &&
                p.queue.some((x) => x.id === q.id)
              ? {
                  ...clean(q),
                  topic: "力学",
                  reason: "独立讲解",
                  position: current.items.findIndex((x) => x.q.id === q.id) + 1,
                  group:
                    current.kind === "bridge"
                      ? current.items.slice(0, 3).some((x) => x.q.id === q.id)
                        ? 1
                        : 2
                      : undefined,
                }
              : current?.kind === "theme" && p.queue.some((x) => x.id === q.id)
                ? {
                    ...clean(q),
                    topic: "力学",
                    reason: q.review ? "回头看" : "练习",
                  }
                : clean(q);
        return json({
          quiz: p.quiz,
          closed: p.closed,
          today: p.today,
          topics: p.topics,
          done: p.done,
          total: p.total,
          version: p.version,
          carriedFrom: p.carriedFrom,
          lessons: coach ? p.lessons : undefined,
          rows: coach
            ? p.rows.map((q) => ({ ...q, multi: Array.isArray(q.answer) }))
            : p.rows.filter((q) => !p.mask.has(q.id)).map(view),
          queue: p.queue.map(view),

          coach,
          focus: p.topics.some((t) => t.name === s.focus) ? s.focus : "",
          draft:
            s.draft &&
            !p.mask.has(s.draft.questionId) &&
            p.rows.some((q) => q.id === s.draft.questionId)
              ? {
                  id: s.draft.id,
                  questionId: s.draft.questionId,
                  sel: s.draft.sel,
                  first: s.draft.first,
                  confidence: s.draft.confidence,
                  files: s.draft.files,
                }
              : undefined,

          records: coach ? p.records : undefined,
          history: coach
            ? undefined
            : p.records
                .filter((r) => !p.mask.has(r.questionId))
                .filter(
                  (r) =>
                    r.snapshot ||
                    (r.analysis?.items &&
                      Array.isArray(r.sel) &&
                      r.first &&
                      r.id),
                )
                .sort(
                  (a, b) =>
                    Date.parse(b.turns?.at(-1)?.createdAt || b.createdAt) -
                    Date.parse(a.turns?.at(-1)?.createdAt || a.createdAt),
                )
                .map((r) => ({
                  id: r.id,
                  title:
                    r.snapshot?.title ||
                    p.rows.find((x) => x.id === r.questionId).title,
                  createdAt: r.turns?.at(-1)?.createdAt || r.createdAt,
                  state:
                    r.turns?.at(-1)?.state ||
                    (r.snapshot
                      ? r.follow?.analysis.state || r.analysis.state
                      : "legacy"),
                })),
        });
      }
      if (!coach && u.pathname === "/api/result") {
        const p = post
            ? JSON.parse(await body(req))
            : { id: u.searchParams.get("id") },
          s = read(),
          r = s.records.find(
            (x) =>
              x.id === p.id &&
              (x.snapshot ||
                (x.analysis?.items && x.first && Array.isArray(x.sel))),
          );
        if (
          !r ||
          r.analysis?.state === "sealed" ||
          daily(s).mask.has(r.questionId)
        )
          return json({}, 404);
        if (!r.snapshot) {
          const q = plan(s.questions, []).rows.find(
            (q) => q.id === r.questionId,
          );
          if (!q) return json({}, 404);
          r.snapshot = {
            ...q,
            criteria: r.analysis.items.map(({ skill, prompt, standard }) => ({
              skill,
              prompt,
              standard,
            })),
          };
          r.legacyOnly = true;
        }
        const turns = (r.turns ??= []),
          last = turns.at(-1);
        if (post) {
          if (p.retry) {
            if (last?.state === "failed") last.state = "pending";
            else if (!last && r.analysis?.state === "failed")
              r.analysis = { state: "pending" };
            else return json({}, 409);
          } else if (!turns.some((t) => t.id === p.turnId)) {
            if (last?.state === "pending" || r.analysis?.state === "pending")
              return json({}, 409);
            if (
              typeof p.turnId !== "string" ||
              !/^[a-f0-9-]{36}$/.test(p.turnId) ||
              typeof p.first !== "string" ||
              !p.first.trim() ||
              p.first.length > 4000 ||
              !Array.isArray(p.files) ||
              p.files.length > 30 ||
              p.files.some(
                (f) =>
                  typeof f !== "string" || !/^\d+-[0-9a-f-]+\.webm$/.test(f),
              )
            )
              return json({}, 400);
            r.teaching ??= tutor.teaching(r.snapshot, r.lesson);
            turns.push({
              text: p.first.trim(),
              id: p.turnId,
              files: p.files,
              state: "pending",
              createdAt: new Date().toISOString(),
            });
          }
          write(s);
          enqueue();
        }
        return json({
          ...feedback(r),
          legacyOnly: r.legacyOnly,
          turns: turns.map(({ text, id, state, answer, createdAt }) => ({
            text,
            id,
            state,
            answer,
            createdAt,
          })),
          partial: tutor.liveText.get(r.id),

          q: r.snapshot,
          first: r.first,
          sel: r.sel,
          correct: r.correct,
          answer: [r.snapshot.answer].flat(),
          explanation: r.snapshot.explanation,
          oral: r.snapshot.oral,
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
        const catalog = daily(s).rows;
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
            (r) =>
              r.turns?.some((t) => t.files?.includes(file)) ||
              r.follow?.files?.includes(file) ||
              r.files?.includes(file) ||
              r.file === file,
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
      if (post && !coach && u.pathname === "/api/finish") {
        const { version } = JSON.parse(await body(req)),
          s = read(),
          d = daily(s);
        if (!d.quiz || d.closed || version !== d.version || !d.done)
          return json({}, 409);
        release(s, version);
        write(s);
        enqueue();
        return json({ ok: true });
      }
      if (post && u.pathname === "/api/submit" && !coach) {
        const p = JSON.parse(await body(req)),
          s = read();
        const d = daily(s),
          assigned = d.queue.find((x) => x.id === p.questionId),
          q = assigned || d.rows.find((x) => x.id === p.questionId);
        if (!q || typeof p.id !== "string" || !p.id || p.id.length > 80)
          return json({}, 400);
        const sealed = d.mask.has(q.id);
        if (
          p.quiz &&
          d.closed &&
          p.quiz === d.version &&
          s.records.some(
            (x) =>
              x.lesson === p.quiz && x.id === p.id && x.questionId === q.id,
          )
        )
          return json({ saved: true });
        if (p.quiz && (p.quiz !== d.version || !d.quiz || d.closed))
          return json({}, 409);
        if (sealed && (!assigned || p.quiz !== d.version)) {
          if (
            s.records.some(
              (x) =>
                x.id === p.id &&
                x.lesson === d.version &&
                x.questionId === q.id,
            )
          )
            return json({ saved: true });
          return json({}, 409);
        }
        const ans = [q.answer].flat();
        const existing = s.records.find((r) => r.id === p.id);
        if (existing && (existing.analysis?.state === "sealed" || sealed))
          return json({}, 409);
        if (existing)
          return existing.questionId === q.id
            ? json({
                ...feedback(existing),
                oral: existing.snapshot?.oral,
                correct: existing.correct,
                explanation: q.explanation,
                answer: ans,
              })
            : json({}, 409);
        if (
          !Array.isArray(p.sel) ||
          new Set(p.sel).size !== p.sel.length ||
          p.sel.some((x) => !q.options.includes(x)) ||
          (q.options.length && !p.sel.length && p.stuck !== true) ||
          (!Array.isArray(q.answer) && p.sel.length > 1) ||
          !["确定", "没把握"].includes(p.confidence) ||
          typeof p.first !== "string" ||
          (!sealed && !p.first.trim()) ||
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
        const correct =
          q.options.length && p.sel.length
            ? ans.length === p.sel.length && ans.every((x) => p.sel.includes(x))
            : null;
        const r = {
          id: p.id,
          snapshot: q,
          teaching: tutor.teaching(q, assigned ? d.version : null),
          assignedDay: assigned ? d.today : undefined,
          lesson: assigned ? d.version : undefined,
          questionId: q.id,
          topic: q.topic,
          subject: "physics",
          model: assigned
            ? require("./lesson")
                .slot(d.lessons, d.today)
                .items.find((i) => i.q.id === q.id)?.model
            : undefined,
          kind: sealed ? "小测" : "复盘",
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
        if (!sealed && s.draft?.id === p.id && s.draft.questionId === q.id) {
          if (s.draft.revealed) r.confidence = "没把握";
          r.legacyDraft = s.draft;
          delete s.draft;
        }
        s.records.push(r);
        if (sealed) {
          r.analysis = { state: "sealed" };
          if (d.queue.length === 1) release(s, d.version);
          write(s);
          if (d.queue.length === 1) enqueue();
          return json({ saved: true });
        }
        s.progress.currentQuestionId = q.id;
        write(s);
        enqueue();
        return json(
          {
            ...feedback(r),
            oral: q.oral,
            correct,
            explanation: q.explanation,
            answer: ans,
          },
          201,
        );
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
      try {
        return json(await transcribe(buf));
      } catch {
        return json({ error: "转写失败" }, 500);
      }
    }
    let f = u.pathname === "/" ? "/index.html" : u.pathname,
      p = path.normalize(path.join(pub, f));
    if (
      ![
        "/index.html",
        "/app.js",
        "/style.css",
        "/journal.html",
        "/journal.js",
        "/journal.css",
      ].includes(f)
    ) {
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
