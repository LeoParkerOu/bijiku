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
const { plan, day, shift, groups } = require("./plan");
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
        const clean = ({ answer, explanation, ...q }) => ({
          ...q,
          multi: Array.isArray(answer),
        });
        return json({
          ...p,
          evidence: coach ? p.evidence : undefined,
          rows: coach ? p.rows : p.rows.map(clean),
          queue: p.queue.map(clean),
          extra: p.extra && clean(p.extra),
          coach,
          focus: s.focus,
          draft:
            s.draft &&
            (s.draft.revealed
              ? {
                  ...s.draft,
                  answer: [
                    p.rows.find((q) => q.id === s.draft.questionId).answer,
                  ].flat(),
                  explanation: p.rows.find((q) => q.id === s.draft.questionId)
                    .explanation,
                }
              : { ...s.draft, correct: undefined }),
          records: coach ? s.records : undefined,
          notes: coach ? s.notes : undefined,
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
      if (coach && u.pathname === "/api/export") return json(read());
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
      if (
        post &&
        ["/api/note", "/api/draft", "/api/finish", "/api/reveal"].includes(
          u.pathname,
        )
      ) {
        let p = JSON.parse(await body(req)),
          s = read();
        if (u.pathname === "/api/note") {
          if (!coach || (p.focus && !groups.some((x) => x[0] === p.focus)))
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
        if (coach) return json({}, 403);
        const q = plan(s.questions, []).rows.find((x) => x.id === p.questionId);
        if (
          !q ||
          !p.id ||
          !Array.isArray(p.chat) ||
          !p.chat[0]?.content?.trim() ||
          !Array.isArray(p.sel) ||
          !Array.isArray(p.files)
        )
          return json({}, 400);
        if (s.records.some((r) => r.id === p.id))
          return json({ finished: true });
        if (s.draft && (s.draft.id !== p.id || s.draft.questionId !== q.id))
          return json({}, 409);
        let r = s.draft || {
          id: p.id,
          questionId: q.id,
          sel: p.sel,
          confidence: p.confidence,
          first: p.chat[0].content,
          createdAt: new Date().toISOString(),
        };
        if (
          q.options.length &&
          (!r.sel.length || !r.sel.every((x) => q.options.includes(x)))
        )
          return json({}, 400);
        if (
          p.chat.some(
            (c) =>
              !["user", "assistant"].includes(c.role) ||
              typeof c.content !== "string",
          ) ||
          p.files.some(
            (f) => typeof f !== "string" || !/^\d+-[a-f0-9-]+\.webm$/.test(f),
          )
        )
          return json({}, 400);
        if (s.draft && s.draft.chat.length > p.chat.length)
          return json({}, 409);
        r.chat = p.chat;
        r.files = p.files;
        const ans = [q.answer].flat();
        r.correct = q.options.length
          ? new Set(r.sel).size === ans.length &&
            ans.every((x) => r.sel.includes(x))
          : null;
        r.text = r.sel.join("、") || r.first;
        if (u.pathname === "/api/finish") {
          if (!r.revealed) return json({}, 400);
          r.grade =
            p.grade === "独立" && r.correct && r.confidence === "确定"
              ? "独立"
              : "再练";
          r.kind = "复盘";
          r.createdAt = new Date().toISOString();
          s.records.push(r);
          delete s.draft;
          s.progress.currentQuestionId = q.id;
          write(s);
          return json({ finished: true });
        }
        if (u.pathname === "/api/reveal") r.revealed = true;
        s.draft = r;
        write(s);
        return json(
          r.revealed
            ? { answer: ans, explanation: q.explanation, correct: r.correct }
            : {},
        );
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
    if (u.pathname === "/api/chat" && req.method === "POST") {
      const p = JSON.parse((await body(req)).toString());
      const q = plan(read().questions, []).rows.find(
        (x) => x.id === p.questionId,
      );
      if (!q) return json({}, 400);
      const history = (p.history || []).map((x) => ({
        role: x.role === "assistant" ? "assistant" : "user",
        content: x.content,
      }));
      const sys = `你是“物理做题台”中当前题目的专属学习 Agent。你正在做四件事：1）听懂学生正在讲什么；2）定位他最早出现的模型、对象、阶段或边界条件问题；3）用最少的提示帮助他自己重建；4）必要时安排一道只改变一个条件的相似题。当前阶段：${p.stage || "首次讲解"}。题型：${q.type || ""}。当前题目：${q.title || ""}\n题目内容：${q.prompt || ""}\n选项：${q.options.join("；")}。学生作答：${p.choice}。请用不超过130字的纯文本回应，若完全正确就追问一个变式。正确答案（仅供你核对，不要直接先报给学生）：${q.answer || ""}\n参考解释：${q.explanation || ""}\n反馈格式：先指出讲解中正确的部分；再指出最早出现的关键模糊或错误；说明涉及的研究对象、阶段、约束或定理适用边界；最后只提出一个针对性的追问，让学生重新讲这一点。语言简洁、具体、友好，不要一次讲完所有后续步骤。`;
      const content = await deepseek({
        messages: [
          { role: "system", content: sys },
          ...history,
          { role: "user", content: p.message || "" },
        ],
      });
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ content }));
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
