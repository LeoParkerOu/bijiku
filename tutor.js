const fs = require("fs"),
  { createHash } = require("crypto");
const branches = require("./branches.json");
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
  const assignments = { ...ref, ...entry?.teaching };
  return {
    策略: assignments.strategy,
    摸底: assignments.diagnostic,
    选讲: assignments.optional,
    环节: entry?.role,
    迁移检验: entry?.next,
    基础: p.general || "高三力学，训练从条件出发独立推理。",
    核验: assignments.verify,
    观察: assignments.facts,
    假设: assignments.hypothesis,
    目标: assignments.goal || entry?.goal,
    注意: entry?.watch,
    候选: entry?.role
      ? assignments.candidates || []
      : branches[q.id]
        ? [branches[q.id]]
        : assignments.candidates || [],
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
  '必须严格逐一返回所有讲解点，index从1开始，不得合并，不论学生有没有提到。不要说学生没说过的话。先找学生推理中最后一个成立的判断，再找从这里到结论缺的第一步。只评本人本次首次原话。先核算题目，结合所选选项，逐点独立对照。不得根据选项或历史补全理由。讲清包括等价推导。部分指提到但不完整。明确错误才判讲错。没说的判未提及。引用最短逐字连续原话，不能拼接。若纯试麦闲聊 valid=false。只有说不会时也给教学起点。输出 JSON {"valid":true,"issue":"完整|省略|关键错误|缺依据|求助","items":[{"index":1,"status":"讲清|部分|讲错|未提及","quote":"原话或空串","why":"判断依据"}],"summary":"给教研的简短证据和待验证点","feedback":"面向学生的自然点评","candidate":0,"ask":""}。候选编号从1开始，0表示不选。点评只说陈述句，问题单放ask。先独立拟一个贴合原话的追问放ask，仅在学生原话明确符合when且没有自行纠正时选编号并把ask留空。候选与原话冲突时自拟。已讲清、主动求解、试音时不追问。若学生部分推理正确但结论矛盾，用原话点出断点，让学生亲自补最短一步，不提前公布正确选项、完整推导或追问的答案。只有口诀就请用题中现象解释。学生说不太会就给一个具体起点，问一个能开口的小问题。总结写明独立讲到了哪、哪步仍无证据。';
const chatPrompt =
  '不要谈学生选了哪个字母，不重批初答。严禁编造学生说过的话或选择。遇到主动提问只回答，不在末尾另出题。当前是连续教学对话。只回应最新消息。若是提问先作答，不要把提问评成错误。优先让学生得到直接解释，示例须明确适用条件。若是回答，结合紧邻的问题，区分判断正确和理由充分，找不到依据不能断言掌握。若以前的AI说错了，明确纠正。先判断上一问在问什么，再解释最新一句。答对第一步但未回到原矛盾时，用这一步和他已经说对的事实问回原结论。已解决就收束，用一句日常语言归纳适用条件。只有当还缺关键边界且学生愿意继续才改变一个条件追问。不得仅因有候选就发问。简单答复控制在100字左右，必要时充分推导。换话题涉及其他物理概念时可以调用consult查阅相关技能。回复纯文本，面向学生，句末可以有一个具体引导问题。最后另起一行写§再写内部记录JSON {"kind":"主动提问|补充回答|求助|讨论","quote":"本次学生最短连续原话","finding":"基于这句话的理解证据，不能推断已独立掌握","check":"以后可换条件验证的点或空","repair":"自行纠正|引导后讲清|只答结论|仍有误解|未验证","human":false}。仅当反复解释仍卡住或需核实才标true。不要在正文中写内部记录。';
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
    guide = { ...(r.teaching || teaching(q, r.lesson)) };
  if (!turn && branches[q.id] && !guide.环节)
    guide.候选 = teaching(q, r.lesson).候选;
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
  if (!turn) {
    input.教学资料 = {
      ...guide,
      候选: (guide.候选 || []).map(({ when, question }, i) => ({
        编号: i + 1,
        when,
        question,
      })),
    };
    input.本轮要求 =
      "先审查原路线。只遗漏可由上下文明白的小步骤，issue填省略，简短补足后结束；不能因为缺术语或等价口语扣分。若错加条件、颠倒能量方向，即使选对也是关键错误。反馈指出具体原话和断点，先让他查自己的那一步，别直接带去做另一道小题。关键错误必须给一个可回答的问题，禁提前答出。候选不合适就自拟。";
  }
  if (!turn && /为什么|请讲|直接讲|怎么做|求解|[？?]/.test(r.first)) {
    input.本轮要求 =
      "学生有疑问。feedback直接回答，必要时给出分步推导。不要再出题，candidate为0，ask为空。";
  }
  const history = thread(r).filter((x) => x[0] === "老师");
  let count = 0;
  for (const [, text] of history.reverse()) {
    if (!/[？?]/.test(text)) break;
    count++;
  }
  const critical =
    r.analysis?.issue === "关键错误" ||
    r.correct === false ||
    r.analysis?.items?.some((i) => i.status === "讲错");
  const minor = r.analysis?.issue === "省略" && !critical;
  const close =
    turn &&
    (count >= 2 ||
      minor ||
      /^(懂了|明白了|知道了|好|好的|谢谢|先跳过|不懂|不会做|还是不会|直接讲)[。！!]*$/.test(
        turn.text.trim(),
      ));
  if (turn && !close)
    input.指令 +=
      "已修正且有理由就结束。只补对中间量时引导他自己回到原推理。简单省略不要重复追问。若他在提问，请先直接回答。";
  if (turn && critical && !close)
    input.指令 +=
      "若只说出结果，且还未解释原错因，用最后一次追问让他用一句话修正原来的推理。抓最关键的错误假设或过程方向，不提第二个问题。若已说明则收束。";
  if (turn)
    input.指令 +=
      "内部repair只依据他自己说出的内容。单词、数字、是非答复不证明能完整推导；你讲出的理由不算他的，check写清仍需验证的原始错误。";
  const missingFriction =
    turn &&
    critical &&
    !close &&
    count === 1 &&
    /减速带/.test(q.prompt) &&
    /位移相同|距离相同|等长/.test(r.first) &&
    /摩擦力/.test(r.first) &&
    !/摩擦因数|摩擦系数/.test(r.first) &&
    /位移|等长|距离|长度|一样长/.test(history[0]?.[1]) &&
    /^(没有|没说|没给|不知道|不一定|不能|没给出|没提到)[。！!]*$/.test(
      turn.text.trim(),
    );
  if (missingFriction)
    input.指令 +=
      "学生只否定了距离相同的依据，仍未检验另一假设。仅确认题中未给等长，再问：即使两条带一样长，单凭乙更重就能断定摩擦力更大吗？请他说理由。暂不解题。";
  if (close && /减速带/.test(q.prompt) && critical)
    input.指令 +=
      "若仍未澄清，点出两条带未保证等长，动摩擦因数也可能不同，然后解释初动能路线。";
  if (!turn && guide.环节 === "方法比较")
    input.本轮要求 +=
      "讲清后用一句话对照逐段受力与全程能量方法的优劣和时间限制。";
  if (close)
    input.指令 +=
      "本轮停止追问。直接解释卡点，若只是收到或结束就简短收束，不能认定掌握。正文不要问句。";
  if (r.kind === "小测")
    input.场合 =
      "已交卷的混合辨析。首次理由可以简略，不要把未要求的讲解细节当成错误。";
  if (!turn)
    input.本轮要求 +=
      "关键依据缺失不是普通省略。只说变量太多、根据题意、背口诀或仅报选项，必须追问具体所缺条件、能推断的量或依据，不得直接讲答案。先判断学生的式子是否等价，功可以与能量增量数值相等，区分措辞和重复计入。符号或转写含糊先确认。";
  if (guide.摸底) {
    if (!turn)
      input.本轮要求 +=
        "这是课前摸底。先记录他自主选了哪种方法，哪一步无证据。先问依据，禁止反馈中先给公式或答案。已讲清不问。主动求解、不懂时直接解释。";
    else
      input.指令 +=
        "这是课前摸底。若他明确不知道或再次答不出，立即把原先的缺口讲清楚，不连续套问。说明时核对正负号和单位，不能同时肯定与否定他的答案。区分仅跟随和自行解释。";
  }
  if (guide.策略) {
    const focus =
      guide.策略 === "dynamics"
        ? "按他自己的顺序检查研究对象、选择依据、力的归属与方向、运动变化。切换对象时能否说清哪个力作用在谁身上？允许等价方法和可推知的省略，不强制念术语。数值正确却无法辨认研究对象、只报结果、只说条件不足均属缺依据。无法确定时须说出缺失量或举有效反例。"
        : "辨别做功的力、对象、所取过程及始末能量去向。数值正确却只背公式、未解释转移方向或漏计重复经过的一段，不能算讲清。只检查本题所需的关系，接受不同的系统选择。涉及功必须明确正负，不能把减少量写成正功。摩擦生热是机械能转为内能，不代表能量离开系统。若仅有次要省略，一句话补足。";
    if (turn)
      input.指令 +=
        focus +
        "原话和后续解释分开记录。学生已解释原理则结束，仍卡住就示范关键步骤。";
    else
      input.本轮要求 +=
        focus +
        "summary记录他自己已经做到了哪一步、还缺什么。每个讲解点只引用他本人原话。确实缺关键依据才追问一个最小步骤，不把正确答案写进反馈。若学生明确求助则直接解答。";
  }
  const { answer, used } = await run({
    system: turn ? chatPrompt : firstPrompt,
    input,
    names: methods(q),
    sessionId,
    transport: send,
    json: !turn,
    progress: (text) => liveText.set(r.id, text),
  });
  const trace = { skills: used, engine: "dsh-0.3.0-rc.3", revision: 14 };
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
          repair: [
            "自行纠正",
            "引导后讲清",
            "只答结论",
            "仍有误解",
            "未验证",
          ].includes(o.repair)
            ? o.repair
            : "未验证",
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
    const short = turn.text.replace(/[，。？、！,.?!\s]/g, "");
    if (
      /^(懂了|好的?|明白了|知道了|谢谢|嗯|然后呢)$/.test(short) ||
      evidence.kind === "主动提问"
    )
      evidence.repair = "未验证";
    else if (
      short.length <= 6 &&
      ["自行纠正", "引导后讲清"].includes(evidence.repair)
    )
      evidence.repair = "只答结论";
    if (missingFriction) evidence.repair = "只答结论";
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
  const aligned = guide.候选?.find(
    (c) =>
      (r.correct === false || c.match?.allowCorrect) &&
      c.match?.all.every((word) => r.first.includes(word)) &&
      !(c.match.none || []).some((word) => r.first.includes(word)),
  );
  const selected = aligned || guide.候选?.[Number(out.candidate) - 1];
  const eligible = (c) =>
    (c.requires || []).every((i) => items[i - 1]?.status === "讲清");
  const candidate = selected && eligible(selected) ? selected : null;
  let ask =
    items.every((c) => c.status === "讲清") && r.correct !== false
      ? ""
      : String(candidate?.question || out.ask || "")
          .trim()
          .split(/(?<=[？?])/)[0]
          .slice(0, 130);
  if (/为什么|请讲|直接讲|怎么做|求解|[？?]/.test(r.first)) ask = "";
  let issue =
    r.correct === false || items.some((i) => i.status === "讲错")
      ? "关键错误"
      : out.issue;
  if (
    issue === "省略" &&
    items.every((i) => i.status === "讲清" || i.status === "部分") &&
    items.some((i) => i.quote)
  )
    ask = "";
  if (
    ask &&
    issue === "关键错误" &&
    /减速带/.test(q.prompt) &&
    /位移相同|距离相同/.test(r.first) &&
    !/不一定|假设|没说|没给|未给|没有|不能|如果|错误/.test(r.first)
  ) {
    out.feedback = "你想用摩擦力乘路程来算。先检查比较两辆车时用的第一个条件。";
    ask = "两辆车都停在各自出口，题里哪句话保证两段路一样长？";
  } else if (ask && candidate?.hint) out.feedback = candidate.hint;
  else if (ask && out.feedback.length > 68) {
    // Retain the first observation without also giving a full worked solution.
    const first = out.feedback.split(/(?<=[。！])/)[0];
    if (first.length >= 9 && first.length <= 68) out.feedback = first;
  }
  const missing = items.findIndex((i) => i.status === "讲错");
  const gap =
    missing >= 0
      ? missing
      : items.findIndex(
          (i, j) => i.status !== "讲清" && !guide.选讲?.includes(j + 1),
        );
  const emptyReason =
    /^(根据题目所解|根据题意|变量太多(无法确定)?|无法确定|条件不足|选?[A-D]+)$/.test(
      r.first.replace(/[，。！、,.\s]/g, ""),
    );
  const wantsHelp =
    /为什么|怎么|请讲|直接讲|求解|不懂|不会|不知道|没思路|[?？]/.test(r.first);
  if (
    guide.策略 &&
    out.valid !== false &&
    !/为什么|请讲|直接讲|怎么做|求解|不懂|不会做|没思路|[?？]/.test(r.first) &&
    issue !== "求助"
  ) {
    const omission =
      issue === "省略" &&
      items.every((x) => ["讲清", "部分"].includes(x.status)) &&
      items.some((x) => x.quote);
    if (emptyReason) {
      issue = r.correct === false ? "关键错误" : "缺依据";
      const point =
        /条件不足|无法确定|变量太多/.test(r.first) &&
        items.some((x) => x.skill === "判断边界")
          ? items.findIndex((x) => x.skill === "判断边界")
          : Math.max(0, gap);
      const target = guide.候选?.find((c) => c.point === point + 1);
      ask = target?.question || items[point].prompt;
      out.feedback = target?.cue || "还需要说明你判断的依据。";
      for (const x of items)
        if (x.status === "讲清") {
          x.status = "部分";
          x.why = "只给出结论，依据未说明";
        }
    } else if (gap >= 0 && !omission) {
      const branch = guide.候选?.find((c) => c.point === gap + 1);
      if (issue !== "关键错误") issue = "缺依据";
      if (
        guide.策略 === "energy" ||
        !ask ||
        (candidate && candidate.point !== gap + 1)
      ) {
        ask = branch?.question || items[gap].prompt;
        out.feedback =
          missing >= 0
            ? "再检查一下你说的“" + items[gap].quote + "”。"
            : branch?.cue || "这一步还缺少判断依据。";
      }
    } else if (omission || (gap < 0 && r.correct !== false)) ask = "";
  } else if (
    !guide.策略 &&
    out.valid !== false &&
    !wantsHelp &&
    r.kind !== "小测"
  ) {
    if (
      guide.摸底 &&
      guide.选讲 &&
      gap < 0 &&
      !emptyReason &&
      r.correct !== false
    ) {
      ask = "";
      out.feedback =
        "你已经说明了想研究的问题、采用的依据和能得到的结果。其他角度可以留到讨论时再试。";
    } else if (guide.摸底 && (gap >= 0 || r.correct === false || emptyReason)) {
      const point = gap >= 0 ? gap : 0;
      const branch = guide.候选?.find((c) => c.point === point + 1);
      ask = branch?.question || items[point].prompt;
      out.feedback =
        items[point].status === "讲错"
          ? "先检查你说的“" + items[point].quote + "”这一步。"
          : r.correct === false
            ? "先核对你作判断的依据。"
            : "还差一步，讲讲你的判断依据。";
    } else if (emptyReason || (!ask && issue === "缺依据" && gap >= 0)) {
      ask = /变量太多|条件不足|无法确定/.test(r.first)
        ? "具体缺少哪条能帮你作判断的条件？"
        : items[Math.max(gap, 0)].prompt;
      out.feedback = "先说说你是怎么判断的。";
    }
  }
  if (out.valid !== false && !out.feedback?.trim()) throw Error("feedback");
  return {
    state: out.valid === false ? "insufficient" : "ready",
    items,
    issue,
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
            target.kind === "小测"
              ? "待核对"
              : res.state === "ready" &&
                  res.items.every((c) => c.status === "讲清") &&
                  !res.ask &&
                  (target.correct === true ||
                    (target.teaching?.策略 &&
                      !target.snapshot.options.length &&
                      res.issue === "完整")) &&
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
