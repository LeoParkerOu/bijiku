const fs = require("fs"),
  { createHash } = require("crypto");
const liveText = new Map();
function profile() {
  const f = __dirname + "/data/teaching.json";
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : {};
}
function teaching(q, version) {
  const p = profile(),
    ref = p.questions?.[q.id] || {},
    l = require("./lesson").load();
  const entry =
    version &&
    Object.values(l)
      .find((x) => x.live?.version === version)
      ?.live?.items.find((x) => x.q.id === q.id);
  const assignments = entry?.teaching || ref;
  return {
    基础: p.general || "高三力学，训练从条件出发独立推理。",
    核验: assignments.verify,
    观察: assignments.facts,
    假设: assignments.hypothesis,
    目标: assignments.goal || entry?.goal,
    注意: entry?.watch,
    候选: assignments.candidates || [],
  };
}
function methods(q) {
  let text = q.topic + q.prompt;
  return [
    "model",
    ...(/能量|动能|功|弹性|碰撞|势能/.test(text) ? ["energy"] : []),
    ...(/惯性|失重/.test(text) ? ["inertia"] : []),
    "guide",
  ];
}
async function transport({ messages, tools, json, progress }) {
  const resp = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    signal: AbortSignal.timeout(48000),
    headers: {
      Authorization: "Bearer " + process.env.DEEPSEEK_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.DEEPSEEK_MODEL || "deepseek-chat",
      temperature: 0.15,
      max_tokens: json ? 1750 : 1100,
      messages,
      tools,
      stream: !json,
      ...(json ? { response_format: { type: "json_object" } } : {}),
    }),
  });
  if (!resp.ok) throw Error("model " + resp.status);
  if (json || !resp.body) {
    const m = (await resp.json()).choices[0].message;
    return { text: m.content, call: m.tool_calls?.[0] };
  }
  let text = "",
    call,
    buf = "",
    done = false;
  for await (const chunk of resp.body.pipeThrough(new TextDecoderStream())) {
    buf += chunk;
    const lines = buf.split("\n");
    buf = lines.pop();
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const v = line.slice(5).trim();
      if (!v || v === "[DONE]") continue;
      const c = JSON.parse(v).choices?.[0];
      if (!c) continue;
      if (c.finish_reason === "stop" || c.finish_reason === "tool_calls")
        done = true;
      const f = c.delta?.tool_calls?.[0];
      if (f) {
        call ??= { id: f.id, function: { name: "", arguments: "" } };
        call.function.name += f.function?.name || "";
        call.function.arguments += f.function?.arguments || "";
      }
      if (c.delta?.content) {
        text += c.delta.content;
        progress?.(text.split("§")[0]);
      }
    }
  }
  if (!done) throw Error("incomplete");
  return { text, call };
}
const firstPrompt =
  '必须严格逐一返回所有讲解点，index从1开始，不得合并，不论学生有没有提到。不要说学生没说过的话。缺步骤时先定位、给一段关键解释，不要泛泛表扬。只评本人本次首次原话。先核算题目，结合所选选项，逐点独立对照。不得根据选项或历史补全理由。讲清包括等价推导。部分指提到但不完整。明确错误才判讲错。没说的判未提及。引用最短逐字连续原话，不能拼接。若纯试麦闲聊 valid=false。只有说不会时也给教学起点。输出 JSON {"valid":true,"items":[{"index":1,"status":"讲清|部分|讲错|未提及","quote":"原话或空串","why":"判断依据"}],"summary":"给教研的简短证据和待验证点","feedback":"面向学生的自然点评","candidate":0,"ask":""}。候选编号从1开始，0表示不选。若需要追问，优先选择适配的候选，只返回编号，不在点评泄露该问题答案。没有选择且主动求助时先给起点，不能把提问算成错误陈述。反馈中只用陈述句，禁止出现问号或布置思考任务。候选由系统另行展示，不展开举例，不得预先讲月球的例子。无候选时ask可写一个能验证概念的短问题。已讲清不问。先接住学生说对的部分，纠正首个关键错误并讲清为什么，特别是隐含的假设。一次最多一个追问。避免照搬全部解析或把选项逐个念一遍。';
const chatPrompt =
  '不要谈学生选了哪个字母，不重批初答。严禁编造学生说过的话或选择。遇到主动提问只回答，不在末尾另出题。当前是连续教学对话。只回应最新消息。若是提问先作答，不要把提问评成错误。优先让学生得到直接解释，示例须明确适用条件。若是回答，结合紧邻的问题，区分判断正确和理由充分，找不到依据不能断言掌握。若以前的AI说错了，明确纠正。优先使用合适的备课候选，不重复问。简单答复控制在100字左右，必要时充分推导。换话题涉及其他物理概念时可以调用consult查阅相关技能。回复纯文本，面向学生，句末可以有一个具体引导问题。最后另起一行写§再写内部记录JSON {"kind":"主动提问|补充回答|求助|讨论","quote":"本次学生最短连续原话","finding":"基于这句话的理解证据，不能推断已独立掌握","check":"以后可换条件验证的点或空","human":false}。仅当反复解释仍卡住或需核实才标true。不要在正文中写内部记录。';
function thread(r) {
  let a = r.analysis || {},
    f = r.follow;
  let h = [
    ["学生", r.first],
    ["老师", [a.feedback, a.ask].filter(Boolean).join("\n")],
  ];
  if (f) h.push(["学生", f.first], ["老师", f.analysis?.feedback]);
  for (const t of r.turns || [])
    if (t.state === "ready") h.push(["学生", t.text], ["老师", t.answer]);
  return h.filter((x) => x[1]);
}
async function call(r, turn, send = transport) {
  const { run } = await import("./runtime/run.mjs"),
    q = r.snapshot,
    guide = r.teaching || teaching(q, r.lesson);
  const sessionId = createHash("sha256")
    .update(r.id)
    .digest("hex")
    .slice(0, 32);
  const input = {
    题目: q.prompt,
    题前提示: q.review,
    选项: q.options,
    标准答案: q.answer,
    解析: q.explanation,
    示范: q.oral,
    讲解点: q.criteria.map((c, i) => ({ index: i + 1, ...c })),
    教学资料: guide,
    学生选择: r.sel.map(
      (o) => String.fromCharCode(65 + q.options.indexOf(o)) + " " + o,
    ),
    选择核定: r.correct,
    信心: r.confidence,
    首次讲解: r.first,
  };
  if (turn) {
    input.本题历史 = thread(r).slice(-30);
    input.最新学生消息 = turn.text;
    input.指令 =
      "仅回答这一条新消息，不重复点评。务必在正文后追加§和一行记录JSON。";
    if (
      /^不会[。！!]*$/.test(turn.text.trim()) &&
      /会.*[吗么？?]/.test(input.本题历史.at(-1)?.[1])
    )
      input.指令 +=
        "这可能是回答上句会不会的问题。先判断否定是否符合当前物理情境，理由另行核实，不推断学生不会做或已掌握。";
    if (/飞船.*地面.*重力变大/.test(input.本题历史.at(-1)?.[1]))
      input.指令 +=
        "先澄清上一问的预设，失重不代表重力变小，回到地面不一定重力增大。";
  }
  if (!turn)
    input.教学资料 = {
      ...guide,
      候选: guide.候选.map(({ when }, i) => ({ 编号: i + 1, 适用情况: when })),
    };
  const { answer, used } = await run({
    system: turn ? chatPrompt : firstPrompt,
    input,
    names: methods(q),
    sessionId,
    transport: send,
    json: !turn,
    progress: (text) => liveText.set(r.id, text),
  });
  const trace = { skills: used, engine: "dsh-0.3.0-rc.3", revision: 8 };
  if (turn) {
    const [body, raw] = answer.split("§");
    let evidence = {};
    try {
      const o = JSON.parse(
        raw.trim().replace(/^\x60{3}json\s*|\s*\x60{3}$/g, ""),
      );
      if (
        typeof o.quote === "string" &&
        o.quote.trim() &&
        turn.text.includes(o.quote)
      )
        evidence = {
          kind: ["主动提问", "补充回答", "求助"].includes(o.kind)
            ? o.kind
            : "讨论",
          quote: o.quote,
          finding: String(o.finding || "").slice(0, 180),
          check: String(o.check || "").slice(0, 140),
          human: o.human === true,
        };
    } catch {}
    if (!evidence.kind)
      evidence = {
        kind: /[?？]|为什么|怎么|为啥|什么意思/.test(turn.text)
          ? "疑问待核"
          : "讨论",
        quote: turn.text.slice(0, 120),
        finding: "待核实",
      };
    if (!body.trim()) throw Error("empty");
    return { state: "ready", answer: body.trim(), evidence, ...trace };
  }
  let out;
  try {
    out = JSON.parse(answer);
  } catch {
    try {
      out = JSON.parse(answer.replace(/\}\s*,\s*"feedback"/, ',"feedback"'));
    } catch {
      throw Error("format");
    }
  }
  const items = q.criteria.map((c, i) => {
    let it =
      out.items?.find((x) => Number(x.index) === i + 1) ||
      (out.items?.every((x) => x.index == null) && out.items?.[i]);
    if (
      out.valid !== false &&
      (!it || !["讲清", "讲错", "部分", "未提及"].includes(it.status))
    )
      throw Error(
        "items " + JSON.stringify(out.items?.map((x) => [x.index, x.status])),
      );
    const ok =
      it?.quote &&
      typeof it.quote === "string" &&
      r.first.includes(it.quote) &&
      it.status !== "未提及";
    return {
      ...c,
      status: ok ? it.status : "未提及",
      quote: ok ? it.quote : "",
      why: ok
        ? String(it.why).slice(0, 160)
        : it && it.status !== "未提及"
          ? "引文未核实，待复核"
          : "原话未涉及",
    };
  });
  out.feedback = String(out.feedback || "")
    .split(/(?<=[。！？?!])/)
    .filter((line) => !/[？?]/.test(line))
    .join("")
    .trim();
  const selected = guide.候选?.[Number(out.candidate) - 1];
  const eligible = (c) =>
    (c.requires || []).every((i) => items[i - 1]?.status === "讲清");
  const candidate =
    selected && (eligible(selected) ? selected : guide.候选.find(eligible));
  const ask =
    items.every((c) => c.status === "讲清") && r.correct !== false
      ? ""
      : candidate?.question ||
        (!guide.候选?.length ? String(out.ask || "").slice(0, 130) : "");
  if (out.valid !== false && !out.feedback?.trim()) throw Error("feedback");
  return {
    state: out.valid === false ? "insufficient" : "ready",
    items,
    summary: String(out.summary || "").slice(0, 220),
    feedback:
      out.valid === false
        ? "可以从你最没把握的一步讲起，或者直接问我。"
        : out.feedback,
    ask: out.valid === false ? "" : ask,
    ...trace,
  };
}
function start(read, write, plan) {
  let running = false;
  async function pump() {
    if (running) return;
    running = true;
    try {
      while (true) {
        const s = read(),
          r = s.records.find(
            (x) =>
              x.subject === "physics" &&
              (x.analysis?.state === "pending" ||
                x.turns?.at(-1)?.state === "pending"),
          );
        if (!r) break;
        const t = r.analysis?.state === "pending" ? null : r.turns.at(-1);
        let res;
        try {
          r.snapshot ??= plan(s.questions, []).rows.find(
            (q) => q.id === r.questionId,
          );
          try {
            res = await call(r, t);
          } catch {
            liveText.delete(r.id);
            res = await call(r, t);
          }
        } catch {
          res = { state: "failed" };
        } finally {
          liveText.delete(r.id);
        }
        const latest = read(),
          target = latest.records.find((x) => x.id === r.id);
        if (t) {
          const last = target?.turns?.at(-1);
          if (last?.id === t.id && last.state === "pending")
            Object.assign(last, res);
        } else if (target?.analysis?.state === "pending") {
          target.analysis = res;
          target.grade =
            res.state === "ready" &&
            res.items.every((c) => c.status === "讲清") &&
            target.correct === true &&
            target.confidence === "确定"
              ? "独立"
              : "再练";
        }
        write(latest);
      }
    } catch {
      console.error("tutor queue paused");
    } finally {
      running = false;
    }
  }
  setImmediate(pump);
  return () => setImmediate(pump);
}
module.exports = { teaching, call, start, liveText, profile };
