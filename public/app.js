const $ = (id) => document.getElementById(id),
  main = $("main"),
  nav = $("nav");
const e = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const btn = (a, t, c = "") =>
  '<button data-a="' + a + '" class="' + c + '">' + t + "</button>";
let S,
  D,
  Q,
  result,
  busy = false,
  rec,
  stopTimer,
  view = "home";
async function api(name, p) {
  let r = await fetch(
    "/api/" + name,
    p === undefined
      ? {}
      : {
          method: "POST",
          headers: { "X-Lab": "1" },
          body:
            typeof p === "string" || p instanceof Blob ? p : JSON.stringify(p),
        },
  );
  if (!r.ok)
    throw Error(
      r.status === 401
        ? "需要设备码"
        : r.status === 409
          ? "另一台设备有未完成讲解，请刷新继续"
          : "暂时没连上，请重试",
    );
  return r.json();
}
const arrow =
  '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 12h17M13 5l7 7-7 7"/></svg>';
const mic =
  '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v4m-4 0h8"/></svg>';
// A five bob cradle. Angle is measured from vertical, positive to the right.
function cradle() {
  let balls = Array.from({ length: 5 }, (_, i) => {
    let x = 162 + i * 59,
      a = i === 4 ? -39 : 0;
    return (
      '<g class="bob" transform="rotate(' +
      a +
      " " +
      x +
      ' 30)"><path d="M' +
      x +
      ' 30v182" stroke="#192032" stroke-width="1.5"/><circle cx="' +
      x +
      '" cy="234" r="29.5" fill="url(#' +
      (i === 4 ? "red" : "ultra") +
      ')"/><circle cx="' +
      x +
      '" cy="234" r="29.5" fill="url(#dots)"/><ellipse cx="' +
      (x - 10) +
      '" cy="222" rx="9" ry="6" transform="rotate(-35 ' +
      (x - 10) +
      ' 222)" fill="#fff" opacity=".44"/></g>'
    );
  }).join("");
  return (
    '<button class="machine" data-a="swing" aria-label="让牛顿摆摆动"><svg viewBox="0 0 575 318" aria-hidden="true"><defs><radialGradient id="ultra" cx="28%" cy="23%" r="76%"><stop stop-color="#91b8ff"/><stop offset=".49" stop-color="#3156d9"/><stop offset=".9" stop-color="#112988"/><stop offset="1" stop-color="#294acc"/></radialGradient><radialGradient id="red" cx="28%" cy="23%" r="80%"><stop stop-color="#ffc376"/><stop offset=".54" stop-color="#ff5c21"/><stop offset="1" stop-color="#b02809"/></radialGradient><pattern id="dots" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(25)"><circle cx="1.4" cy="1.4" r=".72" fill="#111932" opacity=".42"/></pattern><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 6 6 0" stroke="#192032" stroke-width="1"/></pattern></defs><path d="M119 18h322v12H119z" fill="url(#hatch)"/><path d="M119 30h322" stroke="#172033" stroke-width="2.5"/><g fill="none" stroke="#888b9c" stroke-dasharray="5 5"><path d="M162 30 34 189A204 204 0 0 0 162 234H398A204 204 0 0 0 526 189M398 30V234"/><circle cx="398" cy="234" r="29"/><circle cx="34" cy="189" r="29"/></g><path d="M398 87a57 57 0 0 0 36-13" stroke="#d84d28" fill="none"/><g fill="#343a4a" font-family="Georgia" font-size="18" font-style="italic"><text x="417" y="106" fill="#cc3d16">θ</text><text x="147" y="126">ℓ</text><text x="154" y="289">m</text><text x="498" y="253">v</text></g><path d="m518 230-48 23 5-9m-5 9 11 1" fill="none" stroke="#192032" stroke-width="1.6"/>' +
    balls +
    "</svg></button>"
  );
}
function swing() {
  const bobs = document.querySelectorAll(".bob");
  if (
    !bobs.length ||
    swing.active ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;
  swing.active = true;
  let t0 = performance.now();
  function frame(t) {
    const u = Math.min((t - t0) / 3700, 1),
      a = Math.cos(u * 4 * Math.PI) * 39;
    bobs[0].setAttribute("transform", "rotate(" + Math.max(0, -a) + " 162 30)");
    bobs[4].setAttribute("transform", "rotate(" + Math.min(0, -a) + " 398 30)");
    if (u < 1 && bobs[0].isConnected) requestAnimationFrame(frame);
    else swing.active = false;
  }
  requestAnimationFrame(frame);
}
const visible = () => true;

const subjectName = () => "物理";
function instructions() {
  return '<h2>复习时间仅供参考</h2><p>这里的日期只作提醒，不会自动加进今天的任务。复习可以换个情境，不必重做原题。独立答对、确定且讲清全部要点后，按期复习的间隔逐渐延长。</p><div class="steps">3 → 7 → 14 → 30 → 60 天</div><p>答错、没把握或讲解不完整时，明天到期。分析未完成和计算题暂按待复核安排。每天只计同题首次完成，提前做对不推迟复习。</p>';
}
const deskLink = new URLSearchParams(location.search).has("desk");
let tab = "past",
  dates = {},
  poll,
  followFiles = [];
const cn = (t) => new Date(t).toISOString().slice(0, 10);
const move = (d, n) =>
  new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10);
const section = (title, value) =>
  value ? "<h3>" + title + "</h3><p>" + e(value) + "</p>" : "";
function reference(q) {
  return (
    '<details class="ref"><summary>标准答案与解析</summary><b>' +
    e([q.answer].flat().join("、")) +
    "</b><p>" +
    e(q.explanation) +
    '</p></details><details class="ref"><summary>' +
    (q.oral ? "示范讲解" : "逐点对照") +
    "</summary><p>" +
    e(q.oral || q.criteria.map((c) => c.standard).join("\n")) +
    "</p></details>"
  );
}
function shown(a) {
  if (a?.state === "sealed") return "<p>已保存，交卷后开放反馈。</p>";
  if (a?.state === "legacy") return "<p>之前的练习，可回看讲解和参考解析。</p>";
  if (a?.state === "pending")
    return '<p class="waiting">正在核对你的讲解，可以先做下一题，稍后从练习记录查看。</p>';
  if (a?.state === "failed") return "<p>暂时没能完成点评，请先看下方解析。</p>";
  if (a?.state === "insufficient")
    return "<p>这段话里还没找到足够的判断依据。可以先对照解析，再试着讲一遍。</p>";
  return (
    (a?.quote ? "<blockquote>“" + e(a.quote) + "”</blockquote>" : "") +
    "<p>" +
    e(a?.feedback) +
    "</p>"
  );
}
let turnId,
  zoom = 35;
function waiting(a) {
  return a.state === "pending" || a.turns?.at(-1)?.state === "pending";
}
function talkLine(text, me = false, label = "") {
  return (
    '<div class="line ' +
    (me ? "mine" : "") +
    '">' +
    (label ? "<small>" + e(label) + "</small>" : "") +
    "<div>" +
    e(text) +
    "</div></div>"
  );
}
function compose(first) {
  return (
    '<div class="studio"><textarea id="talk" aria-label="' +
    (first ? "你的讲解" : "提问或补充") +
    '" maxlength="4000" placeholder="' +
    (first
      ? Q.quiz
        ? "选填 · 可以说一句理由"
        : "说完后可核对文字，也可以直接打字"
      : "没听懂的地方，直接问吧") +
    '">' +
    e(first ? D.first : "") +
    '</textarea><div class="dictate">' +
    btn("record", mic + "点击说话", "speak") +
    '<meter id="volume" min="0" max="100" aria-label="音量"></meter>' +
    btn("pause", "暂停") +
    btn(
      first ? "send" : "reply",
      first
        ? Q.quiz
          ? S.queue.length === 1
            ? "保存并交卷"
            : "保存，下一题"
          : "提交讲解"
        : "发送",
      "post",
    ) +
    '</div><small id="status" role="status"></small></div>'
  );
}
function messages(a) {
  const failed = a.turns?.length
    ? a.turns.at(-1).state === "failed"
    : a.state === "failed";
  return (
    talkLine(
      D.first || D.sel.join("、"),
      true,
      (D.first ? "首次讲解" : "我的选择") +
        (a.correct != null
          ? a.correct
            ? " · 选择正确"
            : " · 错选或漏选"
          : ""),
    ) +
    (a.legacyOnly || a.state === "legacy"
      ? talkLine("旧版练习，可以从这里继续问。")
      : a.state === "ready" || a.state === "insufficient"
        ? talkLine(
            [a.feedback || "可以说说你卡在哪里。", a.ask]
              .filter(Boolean)
              .join("\n\n"),
          )
        : "") +
    (a.reply
      ? talkLine(a.reply, true) + talkLine(a.second || "可以继续讨论。")
      : "") +
    (a.turns || [])
      .map(
        (t, i) =>
          talkLine(t.text, true) +
          (t.state === "ready"
            ? talkLine(t.answer)
            : t.state === "pending" && a.partial
              ? talkLine(a.partial)
              : t.state === "failed" && i < a.turns.length - 1
                ? talkLine("这条消息没有收到回复。")
                : ""),
      )
      .join("") +
    (waiting(a) && !a.partial
      ? '<small class="thinking">正在思考… 可以先看参考讲解</small>'
      : "") +
    (failed ? btn("again", "暂时没有收到回复 · 重试", "ink") : "")
  );
}
function paint(a, force = false) {
  const box = $("personal");
  if (!box) return;
  const stick =
      force || box.scrollHeight - box.scrollTop - box.clientHeight < 55,
    top = box.scrollTop;
  result = a;
  box.innerHTML = messages(a);
  box.scrollTop = stick ? box.scrollHeight : top;
  document.querySelector("[data-a=reply]").disabled = waiting(a);
  monitor();
}
function monitor() {
  clearTimeout(poll);
  if (!waiting(result)) return;
  const id = D.id;
  poll = setTimeout(
    async () => {
      if (view !== "study" || D.id !== id || !result) return;
      try {
        const x = await api("result?id=" + encodeURIComponent(id));
        if (view === "study" && D.id === id && result) paint(x);
      } catch {
        if (view === "study" && D.id === id && result) monitor();
      }
    },
    result.state === "pending" ? 1500 : 650,
  );
}
function end() {
  followFiles = [];
  turnId = crypto.randomUUID();
  let more = S.queue.some((q) => q.id !== Q.id);
  return (
    '<section id="end"><button class="handle" id="handle" aria-label="调整题目高度" data-a="resize"><i></i><span>拖动调节</span></button><div id="personal" role="log"></div><div class="rail">' +
    btn("refs", "参考讲解") +
    btn("next", more ? "下一题 →" : "回到今天") +
    "</div>" +
    compose(false) +
    "</section>"
  );
}
function setupChat() {
  const area = document.querySelector(".exercise"),
    bar = $("handle");
  function height() {
    if (view === "study" && result)
      area.style.height =
        Math.max(265, (visualViewport?.height || innerHeight) - 74) + "px";
  }
  function size(n) {
    zoom = Math.min(56, Math.max(10, n));
    area.style.setProperty("--split", zoom + "%");
  }
  height();
  size(zoom);
  window.visualViewport?.addEventListener("resize", height);
  setupChat.off = () =>
    window.visualViewport?.removeEventListener("resize", height);
  let y,
    drag = false;
  bar.onpointerdown = (x) => {
    bar.setPointerCapture(x.pointerId);
    y = x.clientY;
    drag = false;
  };
  bar.onpointermove = (x) => {
    if (bar.hasPointerCapture(x.pointerId) && Math.abs(x.clientY - y) > 3) {
      bar.classList.add("adjusted");
      drag = true;
      size(
        ((x.clientY - area.getBoundingClientRect().top) * 100) /
          area.clientHeight,
      );
    }
  };
  bar.onclick = () => {
    bar.classList.add("adjusted");
    if (!drag) size(zoom < 20 ? 35 : zoom < 45 ? 55 : 10);
    drag = false;
  };
  const saved = JSON.parse(sessionStorage.getItem("chat." + D.id) || "null");
  if (saved) {
    $("talk").value = saved.text;
    followFiles = saved.files;
    turnId = saved.id;
  }
  paint(result, true);
}
function teachingView(a) {
  if (!a) return "";
  const cases = a.候选 || a.candidates || [];
  return (
    '<details class="ref"><summary>备课与候选追问 · ' +
    cases.length +
    "</summary>" +
    section("已有观察", a.观察 || a.facts) +
    section("待验证", a.假设 || a.hypothesis) +
    section("目标", a.目标 || a.goal) +
    cases
      .map((c) =>
        section(
          e(c.when),
          [c.hint, c.question, c.answer, c.ifStuck].filter(Boolean).join("\n"),
        ),
      )
      .join("") +
    "</details>"
  );
}
function extraRecord(r, play) {
  const ts = r.turns || [];
  if (!ts.length) return teachingView(r.teaching);
  return (
    "<h3>后续讨论 · " +
    ts.length +
    " 轮</h3>" +
    ts
      .map(
        (t) =>
          '<div class="exchange">' +
          section(
            e(t.evidence?.kind || "学生") +
              "　" +
              new Date(t.createdAt).toLocaleString("zh-CN", {
                timeZone: "Asia/Shanghai",
              }),
            t.text,
          ) +
          play(t.files) +
          section(
            "回复",
            t.answer || (t.state === "pending" ? "思考中" : "回复失败"),
          ) +
          (t.evidence
            ? '<details class="ref"><summary>诊断建议' +
              (t.evidence.repair ? " · " + e(t.evidence.repair) : "") +
              (t.evidence.human ? " · 建议人工看看" : "") +
              "</summary>" +
              section("依据", t.evidence.quote) +
              section("观察", t.evidence.finding) +
              section("待验证", t.evidence.check) +
              "</details>"
            : "") +
          "</div>",
      )
      .join("") +
    teachingView(r.teaching)
  );
}
function activeDay(r, d) {
  return (
    cn(r.createdAt) === d ||
    r.turns?.some((t) => cn(t.createdAt) === d) ||
    (r.follow?.createdAt && cn(r.follow.createdAt) === d)
  );
}

function home() {
  if (S.quiz && !S.closed) {
    main.innerHTML =
      '<div class="spread"><section><small>' +
      dateline() +
      "</small><h1>周末辨析</h1><p>已保存 " +
      S.done +
      " / " +
      S.total +
      " 题 · 周一早上 8 点前可以回来继续</p>" +
      S.queue.map(row).join("") +
      "</section><aside><h3>先自己判断</h3><p>选好答案和把握程度就能保存。想说理由，可以补一句。每题保存后不能改，交卷后一起看解析。</p>" +
      (S.done ? btn("finish", "提前交卷") : "") +
      "</aside></div>";
    return;
  }
  main.innerHTML =
    '<div class="spread"><section><small>' +
    dateline() +
    "</small><h1>" +
    (S.total
      ? S.queue.length
        ? S.carriedFrom && S.done
          ? "接着练"
          : "今日练习"
        : S.quiz
          ? "小测已交卷"
          : "这组练习已完成"
      : "今天还没有安排") +
    "</h1><p>" +
    (S.total
      ? (S.quiz ? "在练习记录中看解析 · 已答 " : "已完成 ") +
        S.done +
        " / " +
        S.total +
        " 题"
      : "想先练一题，可以从题库自由选择。") +
    "</p>" +
    S.queue
      .map((q, i) => {
        const group = q.group || Math.ceil(q.position / 3);
        return (
          (q.position &&
          (!i || group !== (S.queue[i - 1].group || Math.ceil(S.queue[i - 1].position / 3)))
            ? "<h3>第 " + group + " 组</h3>"
            : "") + row(q, i)
        );
      })
      .join("") +
    (!S.queue.length ? btn("bank", "打开题库 " + arrow, "primary") : "") +
    "</section><aside><figure>" +
    cradle() +
    '</figure><h3>一次讲清楚</h3><p>先看讲解点，再用自己的话串起来。说清楚你在研究谁、依据是什么、为什么能得出结论。卡住时，说说卡在哪一步就好。</p></aside></div><section class="log"><h2>练习记录</h2>' +
    (S.history
      .map((r, i) =>
        btn(
          "past:" + i,
          "<span>" +
            e(r.title) +
            "</span><small>" +
            dateLabel(cn(r.createdAt)) +
            "　" +
            (r.state === "pending"
              ? "分析中"
              : r.state === "ready"
                ? "继续讨论"
                : "查看讨论") +
            "</small>",
          "logrow",
        ),
      )
      .join("") || "<p>讲完一题后，可以回来查看反馈。</p>") +
    "</section>";
}
const tag = (s) => '<span class="ink">' + e(s) + "</span>";
function record(r, q) {
  const a = r.analysis || {};
  const audioList = (files) =>
    (files || [])
      .map(
        (f) =>
          '<audio controls preload="none" src="/api/play/' +
          encodeURIComponent(f) +
          '"></audio>',
      )
      .join("");
  const play = (files) =>
    files?.length
      ? '<details class="listen"><summary>回听录音 · ' +
        files.length +
        " 段</summary>" +
        audioList(files) +
        "</details>"
      : "";
  return (
    "<small>" +
    new Date(r.createdAt).toLocaleTimeString("zh-CN", {
      timeZone: "Asia/Shanghai",
    }) +
    "　" +
    (cn(r.createdAt) !== dates.past
      ? "原题 " + dateLabel(cn(r.createdAt)) + " · 本日续聊　"
      : "") +
    e(r.confidence) +
    (r.kind === "小测"
      ? " · 小测"
      : r.teaching?.环节
        ? " · " + e(r.teaching.环节)
        : "") +
    "　" +
    tag(
      r.correct === false
        ? "错选或漏选"
        : r.correct
          ? "选择正确"
          : r.sel?.length
            ? "看推导"
            : "未选答",
    ) +
    "</small>" +
    section("他的选择", r.sel?.join("、") || r.text) +
    section("讲解原文", r.first || r.transcript) +
    play(r.files || [r.file].filter(Boolean)) +
    (r.snapshot && !r.legacyOnly
      ? "<h3>学生端点评</h3>" +
        shown(a) +
        section("可选追问", a.ask) +
        (r.follow
          ? section("补充原文", r.follow.first) +
            play(r.follow.files) +
            "<h3>补充点评</h3>" +
            shown(r.follow.analysis)
          : "")
      : "<h3>旧版反馈</h3><p>当时提供对错和参考解析，未向学生展示逐项分析。</p>") +
    extraRecord(r, play) +
    (a.items
      ? '<details class="ref"><summary>后台逐点评价</summary>' +
        section("复盘提示", a.summary) +
        a.items
          .map((c) =>
            section(
              e(c.skill) + " · " + e(c.status),
              (c.quote ? "“" + c.quote + "”\n" : "") + c.why,
            ),
          )
          .join("") +
        "</details>"
      : "")
  );
}
function coach() {
  document.title = "知轨物理 · 阅题工作台";
  nav.innerHTML =
    btn("desk:past", "昨日作答", tab === "past" ? "active" : "") +
    btn("desk:plan", "今日推题", tab === "plan" ? "active" : "") + btn("journal","学习记录");
  const past = tab === "past",
    date = (dates[tab] ??= move(S.today, past ? -1 : 0)),
    prev = S.lessons[move(date, -1)],
    sourceDate = !past && date === S.today && S.carriedFrom,
    carry = sourceDate && S.lessons[sourceDate]?.live,
    showCarry = carry && !S.lessons[date]?.draft,
    l = showCarry
      ? { live: carry, remaining: true }
      : S.lessons[date] ||
        ((prev?.live || prev?.draft)?.kind === "quiz" ? prev : null),
    quizVersion = l?.live?.kind === "quiz" ? l.live.version : null,
    list = past
      ? S.records.filter(
          (r) =>
            activeDay(r, date) || (quizVersion && r.lesson === quizVersion),
        )
      : showCarry
        ? carry.items.filter((i) => S.queue.some((q) => q.id === i.q.id))
        : l?.live?.items || l?.draft?.items || [];
  const key = "desk." + tab + date;
  let n = Math.min(list.length - 1, Number(localStorage.getItem(key)) || 0);
  const item = list[n],
    q = past
      ? item?.snapshot || S.rows.find((x) => x.id === item?.questionId)
      : item?.q;
  const jump = (i) => {
    if (i >= 0 && i < list.length) {
      localStorage.setItem(key, i);
      coach();
      scrollTo(0, 0);
    }
  };
  coach.jump = (i) => jump(n + i);
  coach.goto = jump;
  let html =
    '<div class="toolbar">' +
    btn("day:-1", "‹ 前一天") +
    '<input type="date" aria-label="日期" id="date" value="' +
    date +
    '">' +
    btn("day:1", "后一天 ›") +
    tag(
      (past
        ? "作答"
        : showCarry
          ? dateLabel(sourceDate) + " 顺延 · 剩余"
          : l?.live
            ? "已发布"
            : l?.draft
              ? "待审阅 · 学生不可见"
              : "未安排") +
        "　" +
        list.length +
        " 题",
    ) +
    btn("refresh", "刷新") +
    (carry
      ? btn(
          "preview:" + sourceDate,
          (showCarry
            ? "查看原安排"
            : "学生仍在练 " + dateLabel(sourceDate) + " 的题") + " ›",
        )
      : "") +
    (!past
      ? Object.keys(S.lessons)
          .sort()
          .filter((d) => d > date && S.lessons[d].draft)
          .slice(0, 1)
          .map((d) => btn("preview:" + d, dateLabel(d) + " 草稿 ›"))
          .join("")
      : "") +
    "</div>";
  const batch = l?.live || l?.draft;
  if (!past && batch?.theme && item)
    html +=
      "<p>" +
      e(batch.theme) +
      " · " +
      e(item?.role) +
      "　" +
      e(item?.scene || "") +
      "</p>";
  if (!past && batch?.kind === "quiz")
    html += "<p>周末辨析 · 周六至周一早上 8 点 · 交卷前隐藏讲解点</p>";
  if (past && list.some((x) => x.kind === "小测")) {
    const qs = list.filter(
        (x) => x.kind === "小测" && (!quizVersion || x.lesson === quizVersion),
      ),
      trouble = qs.filter(
        (x) => x.correct === false && x.confidence === "确定",
      );
    html +=
      "<p>小测已答 " +
      qs.length +
      " 题 · 没把握 " +
      qs.filter((x) => x.confidence === "没把握").length +
      " 题 · 确定却选错 " +
      trouble.length +
      " 题　" +
      trouble
        .map((x) => btn("goto:" + list.indexOf(x), e(x.snapshot.title), "ink"))
        .join(" ") +
      "</p>";
  }
  if (past && quizVersion) {
    const weak = list.filter(
      (x) =>
        x.lesson === quizVersion &&
        (x.correct !== true || x.confidence !== "确定"),
    );
    if (weak.length)
      html +=
        "<p>待核实　" +
        [...new Set(weak.map((r) => r.model || r.topic))]
          .map((m) =>
            btn(
              "goto:" +
                list.indexOf(weak.find((r) => (r.model || r.topic) === m)),
              e(m),
              "ink",
            ),
          )
          .join(" ") +
        "</p>";
  }
  if (q) {
    const original = S.records.find((r) => r.id === item.source && item.source);
    const completed =
      !past &&
      S.records.find(
        (r) =>
          r.lesson === l.live?.version && r.lesson && r.questionId === q.id,
      );
    html +=
      '<div class="sheets"><article><small>' +
      pad(n + 1) +
      "　/　" +
      e(q.topic) +
      "　" +
      type({ ...q, multi: Array.isArray(q.answer) }) +
      "</small><h2>" +
      e(q.prompt) +
      "</h2>" +
      diagram(q.id) +
      q.options
        .map(
          (o, i) =>
            '<div class="option">' + tag("ABCD"[i]) + " " + e(o) + "</div>",
        )
        .join("") +
      (batch?.kind === "quiz" || item.kind === "小测"
        ? "<h3>交卷后可对照"
        : "<h3>讲解点") +
      (past && !item.snapshot && !item.analysis?.items
        ? " · 按现有题库还原"
        : "") +
      "</h3><ol>" +
      ((past && !item.snapshot && item.analysis?.items) || q.criteria)
        .map((c) => "<li>" + e(c.prompt) + "</li>")
        .join("") +
      "</ol>" +
      reference(q) +
      "</article><aside>" +
      (past
        ? record(item, q)
        : "<small>" +
          e(item.mode) +
          "</small><h2>" +
          e(q.title) +
          "</h2>" +
          section("为什么选这题", item.why) +
          section("回头看", q.review) +
          teachingView(item.teaching) +
          (original
            ? btn(
                "source:" + S.records.indexOf(original),
                "查看原作答 ↗",
                "ink",
              )
            : "") +
          section("希望听到什么", item.goal) +
          section("留意", item.watch) +
          section("后续安排", item.next) +
          '<details class="ref"><summary>评价依据</summary>' +
          q.criteria.map((c) => section(e(c.skill), c.standard)).join("") +
          "</details>" +
          (completed ? record(completed, q) : "")) +
      '</aside></div><div class="flip">' +
      btn("flip:-1", "← 上一题") +
      list
        .map((_, i) => btn("goto:" + i, pad(i + 1), i === n ? "here" : ""))
        .join("") +
      btn("flip:1", "下一题 →") +
      "</div>";
  } else
    html +=
      '<div class="blank">' +
      (past
        ? "这天没有作答"
        : showCarry
          ? "这组练习已完成"
          : "这天还没有安排题目") +
      "</div>";
  main.innerHTML = html;
  $("date").onchange = (ev) => {
    if (ev.target.value) {
      dates[tab] = ev.target.value;
      coach();
    }
  };
}
document.addEventListener("keydown", (ev) => {
  if (
    view === "coach" &&
    !ev.target.closest("input,audio") &&
    ["ArrowLeft", "ArrowRight"].includes(ev.key)
  ) {
    ev.preventDefault();
    coach.jump(ev.key === "ArrowLeft" ? -1 : 1);
  }
});
function saveInput() {
  if (view === "study" && result && $("talk"))
    sessionStorage.setItem(
      "chat." + D.id,
      JSON.stringify({ files: followFiles, id: turnId, text: $("talk").value }),
    );
  if (view === "study" && D && !result && $("talk")) {
    D.first = $("talk").value;
    sessionStorage.setItem("draft." + Q.id, JSON.stringify(D));
  }
}
addEventListener("pagehide", saveInput);
document.addEventListener("visibilitychange", () => {
  if (
    !document.hidden &&
    !busy &&
    view === "home" &&
    S &&
    !S.coach &&
    cn(Date.now()) !== S.today
  )
    start("home");
});
window.onpopstate = async (ev) => {
  if (!S || S.coach || !$("logout") || $("logout").hidden) return;
  if (busy || (rec && rec.state !== "inactive")) {
    history.pushState({ page: view }, "");
    notice("请先完成当前操作");
    return;
  }
  saveInput();
  if (view === "study") return act("back");
  start(["progress", "bank"].includes(ev.state?.page) ? ev.state.page : "home");
};

function login() {
  document.body.dataset.page = "login";
  nav.innerHTML = "<span>高中物理　/　力学</span>";
  $("logout").hidden = true;
  main.innerHTML =
    '<div class="gate"><figure>' +
    cradle() +
    '</figure><div class="join"><h1>物理练习册</h1><p>首次使用请输入设备码</p><label for="key">设备码</label><div class="field"><input type="password" id="key" placeholder="粘贴设备码" autocomplete="current-password" spellcheck="false">' +
    btn("visible", "显示") +
    '</div><small id="error" role="alert"></small>' +
    btn("login", "进入" + arrow, "primary wide") +
    "<small>本设备可记住 180 天</small></div></div>";
  if (deskLink) {
    document.querySelector(".join h1").textContent = "阅题工作台";
    document.querySelector(".join p").textContent =
      "请使用教练设备码，浏览器会记住这台电脑。";
  }
  $("key").onkeydown = (x) => {
    if (x.key === "Enter") document.querySelector("[data-a=login]").click();
  };
}
async function start(page) {
  try {
    S = await api("state");
    if (deskLink && !S.coach) return login();
  } catch (x) {
    if (x.message === "需要设备码") login();
    else if (S) notice("网络不稳，请稍后重试");
    else main.innerHTML = btn("refresh", "暂时没连上，点此重试");
    return;
  }
  $("logout").hidden = false;
  show(S.coach ? "coach" : page || "home");
  history.replaceState({ page: view }, "");
}
function show(page) {
  setupChat.off?.();
  document.body.classList.remove("conversation");
  clearTimeout(poll);
  view = page;
  document.body.dataset.page = page;
  nav.innerHTML = (
    S.coach
      ? [
          ["coach", "复盘"],
          ["home", "安排"],
          ["bank", "题库"],
        ]
      : [
          ["home", "今天"],
          ["bank", "题库"],
          ["progress", "复习"],
          ["journal", "记录"],
        ]
  )
    .map(([k, t]) => btn(k, t, k === page ? "active" : ""))
    .join("");
  window.scrollTo(0, 0);
  if (page === "home") home();
  if (page === "bank") bank();
  if (page === "coach") coach();
  if (page === "progress") progress();
}
const type = (q) =>
  q.multi
    ? "多选"
    : q.options.length === 0
      ? /用字母说出|三个 100 J|这趟运动/.test(q.prompt)
        ? "口述"
        : "计算"
      : q.options.length === 2
        ? "判断"
        : "单选";
const pad = (i) => String(i).padStart(2, "0");
const dateLabel = (d) =>
  Number(d.slice(5, 7)) + "月" + Number(d.slice(-2)) + "日";
const when = (q) =>
  !q.due ? "未练" : q.due <= S.today ? "已到期" : dateLabel(q.due) + "复习";
const dateline = () =>
  dateLabel(S.today) +
  "　星期" +
  "日一二三四五六"[new Date(S.today).getUTCDay()];
function row(q, i) {
  return btn(
    "q:" + q.id,
    "<i>" +
      pad(q.position || i + 1) +
      "</i><span><b>" +
      e(q.title.replace("摩擦力方向：", "")) +
      "</b><small>" +
      e(q.topic) +
      "　" +
      e(q.reason || when(q)) +
      " · " +
      type(q) +
      "</small></span>" +
      arrow,
    "row",
  );
}
function progress() {
  let dates = [
    ...new Set(
      S.rows
        .filter((q) => visible(q) && q.due)
        .map((q) => (q.due <= S.today ? S.today : q.due)),
    ),
  ].sort();
  main.innerHTML =
    '<div class="pageHead"><h1>复习参考</h1><span>' +
    dateline() +
    "</span></div>" +
    '<div class="columns"><div>' +
    week() +
    (dates.length
      ? dates
          .map(
            (d) =>
              "<h2>" +
              (d === S.today ? "今天到期" : dateLabel(d)) +
              "</h2>" +
              S.rows
                .filter(visible)
                .filter((q) => (d === S.today ? q.due <= d : q.due === d))
                .map(row)
                .join(""),
          )
          .join("")
      : "<p>完成第一题后，这里会显示下一次复习的日期。</p>" +
        btn("home", "去练习" + arrow, "primary")) +
    "</div><aside>" +
    instructions() +
    "</aside></div>";
}
function bank() {
  main.innerHTML =
    '<div class="pageHead"><h1>概念题库</h1><span>' +
    S.rows.filter(visible).length +
    " 题</span></div>" +
    '<div class="columns"><div><input type="search" id="search" aria-label="搜索题目" placeholder="搜题目、知识点或题干"><div id="matches"></div></div><aside><h2>练习进度</h2>' +
    stats() +
    "</aside></div>";
  function filter() {
    let term = $("search").value.trim().toLowerCase();
    $("matches").innerHTML =
      S.topics
        .map((t) => {
          let rows = S.rows.filter(
            (q) =>
              visible(q) &&
              q.topic === t.name &&
              (
                q.topic +
                q.title +
                q.prompt +
                q.criteria.map((c) => c.skill + c.prompt).join("")
              )
                .toLowerCase()
                .includes(term),
          );
          return rows.length
            ? "<details " +
                (term ? "open" : "") +
                "><summary>" +
                "" +
                t.name +
                "<small>" +
                rows.length +
                " 题</small></summary>" +
                rows.map(row).join("") +
                "</details>"
            : "";
        })
        .join("") || "<p>没有找到相关题目，换个关键词试试。</p>";
  }
  $("search").oninput = filter;
  filter();
}
function stats() {
  return S.topics
    .filter(visible)
    .map(
      (t) =>
        '<div class="stat"><span>' +
        t.name +
        '</span><meter min="0" max="' +
        S.rows.filter((q) => q.topic === t.name).length +
        '" value="' +
        t.count +
        '"></meter><small>' +
        t.count +
        " 题</small></div>",
    )
    .join("");
}

function openQ(id, old, replace = false) {
  if (replace) history.replaceState({ page: "study" }, "");
  else history.pushState({ page: "study" }, "");
  Q = old
    ? { ...old.q, multi: Array.isArray(old.q.answer) }
    : S.queue.find((q) => q.id === id) || S.rows.find((q) => q.id === id);
  D = (!S.coach &&
    S.draft?.questionId === id && {
      ...S.draft,
      chat: [],
      files: S.draft.files || [],
    }) || {
    id: crypto.randomUUID(),
    questionId: id,
    confidence: "",
    sel: [],
    chat: [],
    files: [],
  };
  result = old || null;
  if (old) D = { id: old.id, sel: old.sel, first: old.first, files: [] };
  else {
    const saved = JSON.parse(sessionStorage.getItem("draft." + id));
    if (saved && saved.quiz === (Q.quiz ? S.version : undefined)) D = saved;
    if (Q.quiz) D.quiz = S.version;
  }
  openQ.returnState = {
    y: scrollY,
    query: $("search")?.value,
    open: [...document.querySelectorAll("#matches details")].map(
      (el) => el.open,
    ),
  };
  openQ.from = view;
  show("study");
  draw();
}
function verdict() {
  if (!Q.options.length || result.correct == null || !D.sel.length)
    return "题目讨论";
  const answers = [result.answer].flat();
  const letters = (set) =>
    Q.options
      .map((o, i) => (set.includes(o) ? String.fromCharCode(65 + i) : ""))
      .join("");
  const ok = result.correct,
    miss = D.sel.every((o) => answers.includes(o));
  const label = ok ? "✓ 选对了" : miss ? "漏选" : "× 选错了";
  return (
    '<strong role="status" class="verdict ' +
    (ok ? "pass" : "fail") +
    '">' +
    label +
    " · " +
    (ok
      ? letters(answers)
      : "你选 " + letters(D.sel) + "，正确 " + letters(answers)) +
    "</strong>"
  );
}
function draw() {
  let locked = !!result,
    preview = S.coach;
  const choices = Q.options
    .map((o, i) => {
      const picked = D.sel.includes(o),
        graded = locked && result.correct != null && D.sel.length > 0,
        right = graded && [result.answer].flat().includes(o),
        selectedClass = right
          ? "right"
          : picked
            ? graded
              ? "wrong"
              : "chosen"
            : "",
        mark = right
          ? picked
            ? "✓ 正确"
            : Q.multi
              ? "漏选"
              : "✓ 正确答案"
          : picked
            ? graded
              ? "× 你选的"
              : "已选"
            : "";
      return (
        '<button data-a="opt:' +
        i +
        '" aria-pressed="' +
        picked +
        '" ' +
        (locked || preview ? "disabled" : "") +
        ' class="opt ' +
        selectedClass +
        '"><b>' +
        String.fromCharCode(65 + i) +
        "</b><span>" +
        e(o) +
        "</span><i>" +
        mark +
        "</i></button>"
      );
    })
    .join("");
  const questions =
    '<article><div class="meta">' +
    ["概念辨析", "基础应用", "综合迁移"][Q.stage] +
    "　" +
    type(Q) +
    "题　/　" +
    e(Q.topic) +
    "</div>" +
    (Q.review
      ? '<div class="recap"><b>回头看</b><p>' + e(Q.review) + "</p></div>"
      : "") +
    "<h2>" +
    e(Q.prompt).replaceAll("\n", "<br>") +
    "</h2>" +
    diagram(Q.id) +
    choices +
    "</article>";
  const prompts =
    '<section class="guide"><div><b>讲解点</b><small>说出依据，再讲因果，一次讲完</small></div><ol>' +
    Q.criteria
      .map(
        (c) =>
          "<li>" +
          e(c.prompt) +
          (preview ? "<small>评价依据　" + e(c.standard) + "</small>" : "") +
          "</li>",
      )
      .join("") +
    "</ol></section>";
  const body = preview
    ? prompts +
      "<h2>参考答案</h2><b>" +
      e([Q.answer].flat().join("、")) +
      "</b><p>" +
      e(Q.explanation) +
      "</p>"
    : result
      ? end()
      : (Q.quiz ? "<p>保存后不能修改，交卷后看解析。</p>" : prompts) +
        '<div class="feel"><b>有把握吗？</b>' +
        ["确定", "没把握"]
          .map((t) => btn("feel:" + t, t, D.confidence === t ? "selected" : ""))
          .join("") +
        "</div>" +
        compose(true) +
        (Q.options.length && !Q.quiz
          ? btn("stuck", "还选不出，先发我的疑问", "stuck")
          : "");
  main.innerHTML =
    '<div class="back">' +
    btn(
      "back",
      "‹　" +
        ({
          home: S.coach ? "今日安排" : "今日练习",
          bank: "题库",
          progress: "复习日历",
        }[openQ.from] || "返回"),
    ) +
    "<span>" +
    (locked
      ? verdict()
      : preview
        ? "预览 · 不计成绩"
        : !S.queue.some((x) => x.id === Q.id)
          ? "自主练习"
          : Q.last === S.today
            ? "同日加练 · 不影响复习日期"
            : "本组已完成 " + S.done + " 题") +
    '</span></div><div class="columns exercise">' +
    (locked
      ? questions.replace("</article>", prompts + "</article>")
      : questions) +
    "<aside>" +
    body +
    "</aside></div>";
  if (locked) {
    document.body.classList.add("conversation");
    window.scrollTo(0, 0);
    setupChat();
  }
}
let noticeTimer;
function notice(t) {
  $("toast").textContent = t;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => ($("toast").textContent = ""), 3400);
}

function audio() {
  if (rec && rec.state !== "inactive") {
    rec.stop();
    return;
  }
  return navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
    let chunks = [],
      context,
      level;
    let timer;
    try {
      rec = new MediaRecorder(stream);
      rec.ondataavailable = (x) => chunks.push(x.data);
      rec.onstop = async () => {
        busy = true;
        clearInterval(level);
        context?.close().catch(() => {});
        clearTimeout(stopTimer);
        clearInterval(timer);
        stream.getTracks().forEach((t) => t.stop());
        document.querySelector(".studio").classList.remove("recording");
        let blob = new Blob(chunks, { type: rec.mimeType });
        $("status").textContent = "转写中…";
        document.querySelector("[data-a=record]").innerHTML = mic + "点击说话";
        try {
          let { text } = await api("asr", blob);
          if (!text) throw Error();
          $("talk").value += text;
          $("status").textContent = "核对文字后发送";
          try {
            (result ? followFiles : D.files).push(
              (await api("audio", blob)).file,
            );
          } catch {
            $("status").textContent = "录音未留档，可发送文字";
          }
        } catch {
          $("status").textContent = "没能转写，请重录或打字";
        } finally {
          busy = false;
        }
      };
      rec.start();
      try {
        context = new AudioContext();
        const analyser = context.createAnalyser(),
          samples = new Uint8Array(256);
        analyser.fftSize = 256;
        context.createMediaStreamSource(stream).connect(analyser);
        level = setInterval(() => {
          analyser.getByteTimeDomainData(samples);
          if ($("volume"))
            $("volume").value = Math.min(
              100,
              2 * Math.max(...samples.map((n) => Math.abs(n - 128))),
            );
        }, 90);
      } catch {}
      document.querySelector(".studio").classList.add("recording");
      document.querySelector("[data-a=pause]").textContent = "暂停";
      let seconds = 0;
      timer = setInterval(() => {
        if (rec.state === "paused") return;
        if (rec.state !== "recording") {
          clearInterval(timer);
          return;
        }
        seconds++;
        if (seconds >= 120) {
          rec.stop();
          return;
        }
        $("status").textContent =
          "录音中　" +
          pad(Math.floor(seconds / 60)) +
          " : " +
          pad(seconds % 60) +
          " / 02 : 00";
      }, 1000);
      stopTimer = setTimeout(() => {
        if (rec.state !== "inactive") rec.stop();
      }, 300000);
      document.querySelector("[data-a=record]").textContent = "■ 停止录音";
      $("status").textContent = "录音中，最长 120 秒。转写后录音会留档。";
    } catch (x) {
      stream.getTracks().forEach((t) => t.stop());
      throw x;
    }
  });
}
async function act(a) {
  if(a==="journal") return location.assign("/journal.html");
  let [k, v] = a.split(":");
  $("toast").textContent = "";
  if (k === "back") {
    let state = openQ.returnState;
    await start(openQ.from);
    if ($("search")) {
      $("search").value = state.query || "";
      $("search").oninput();
      document
        .querySelectorAll("#matches details")
        .forEach((el, i) => (el.open = state.open[i]));
    }
    window.scrollTo(0, state.y);
    return;
  }
  if (k === "swing") return swing();
  if (k === "visible") {
    const key = $("key");
    key.type = key.type === "password" ? "text" : "password";
    document.querySelector("[data-a=visible]").textContent =
      key.type === "text" ? "隐藏" : "显示";
    return;
  }

  if (k === "preview") {
    dates.plan = v;
    return coach();
  }
  if (k === "finish") {
    if (confirm("交卷后不能继续答剩下的题。现在交卷吗？")) {
      await api("finish", { version: S.version });
      return start("home");
    }
    return;
  }
  if (k === "refresh") return start();
  if (k === "desk") {
    tab = v;
    delete dates[tab];
    return start();
  }
  if (k === "flip") return coach.jump(+v);
  if (k === "goto") return coach.goto(+v);
  if (k === "day") {
    dates[tab] = move(dates[tab], +v);
    return coach();
  }
  if (k === "source") {
    scrollTo(0, 0);
    tab = "past";
    let r = S.records[v];
    dates.past = cn(r.createdAt);
    localStorage.setItem(
      "desk.past" + dates.past,
      S.records.filter((x) => activeDay(x, dates.past)).indexOf(r),
    );
    return coach();
  }
  if (k === "past") {
    const r = await api("result?id=" + encodeURIComponent(S.history[v].id));
    return openQ(r.q.id, r);
  }

  if (k === "resize") return;
  if (k === "pause") {
    const b = document.querySelector("[data-a=pause]");
    if (rec.state === "paused") {
      rec.resume();
      b.textContent = "暂停";
    } else {
      rec.pause();
      b.textContent = "继续";
      $("status").textContent = "已暂停，可继续或停止录音";
    }
    return;
  }
  if (k === "refs") {
    const dialog = document.createElement("dialog");
    dialog.className = "reader";
    dialog.innerHTML = btn("close", "关闭 ×") + reference({ ...Q, ...result });
    dialog.querySelectorAll("details").forEach((d) => (d.open = true));
    dialog.onclose = () => dialog.remove();
    main.append(dialog);
    dialog.showModal();
    return;
  }
  if (k === "close") return document.querySelector("dialog").close();
  if (k === "again") {
    return paint(await api("result", { id: D.id, retry: true }), true);
  }
  if (k === "reply") {
    if (waiting(result)) return notice("等这条回复完成后再发");
    const first = $("talk").value.trim();
    if (!first) return notice("先说说你的想法");
    $("talk").readOnly = true;
    const x = await api("result", {
      id: D.id,
      turnId,
      first,
      files: followFiles,
    });
    $("talk").value = "";
    $("status").textContent = "";
    sessionStorage.removeItem("chat." + D.id);
    turnId = crypto.randomUUID();
    followFiles = [];
    paint(x, true);
    return;
  }
  if (k === "login") {
    try {
      await api("login", $("key").value);
    } catch (x) {
      $("error").textContent =
        x.message === "需要设备码" ? "设备码不匹配，请检查后再试" : x.message;
      return;
    }
    return start();
  }
  if (k === "logout") {
    await api("logout", {});
    sessionStorage.clear();
    location.reload();
    return;
  }
  if (["home", "progress", "bank", "coach"].includes(k)) {
    saveInput();
    if (view === "home" && k !== "home") history.pushState({ page: k }, "");
    if (k === "home" && ["progress", "bank"].includes(view)) {
      history.back();
      return;
    }
    return start(k);
  }
  if (k === "q") return openQ(v);
  if (k === "record") return audio();
  if (k === "feel" || k === "opt") {
    if (result) return;

    if (k === "feel") D.confidence = v;
    else {
      let o = Q.options[v];
      D.sel = !Q.multi
        ? [o]
        : D.sel.includes(o)
          ? D.sel.filter((x) => x !== o)
          : D.sel.concat(o);
    }
    document.querySelectorAll(".opt").forEach((el, i) => {
      const on = D.sel.includes(Q.options[i]);
      el.classList.toggle("chosen", on);
      el.setAttribute("aria-pressed", on);
      el.querySelector("i").textContent = on ? "已选" : "";
    });
    document.querySelectorAll(".feel button").forEach((el) => {
      let on = el.textContent === D.confidence;
      el.classList.toggle("selected", on);
      el.setAttribute("aria-pressed", on);
    });
    saveInput();
    if (k === "feel" && (D.sel.length || !Q.options.length))
      document.querySelector(".writing").scrollIntoView({ block: "nearest" });
    return;
  }
  if (k === "stuck") {
    if (!$("talk").value.trim()) return notice("可以先说一句卡在哪一步");
    D.confidence = "没把握";
    D.sel = [];
  }
  if (k === "send" || k === "stuck") {
    if (k === "send" && Q.options.length && !D.sel.length)
      throw Error("请先选择答案");
    if (!D.confidence) throw Error("选一下你有没有把握");
    const first = $("talk").value.trim();
    if (!first && !Q.quiz)
      throw Error("请先讲一句判断依据，或者说说哪里卡住了");
    $("talk").readOnly = true;
    D.first = first;
    saveInput();
    result = await api("submit", { ...D, first, stuck: k === "stuck" });
    if (result.saved) {
      sessionStorage.removeItem("draft." + Q.id);
      await start("home");
      if (S.quiz && S.queue.length) {
        openQ(S.queue[0].id, null, true);
      }
      return;
    }
    if (result.test) {
      result = null;
      $("status").textContent =
        "这段像在试麦，未记入练习。可以重新录音或直接打字。";
      return;
    }
    sessionStorage.removeItem("draft." + Q.id);
    draw();
    return;
  }
  if (k === "next") {
    const go = S.queue.some((q) => q.id !== Q.id);
    saveInput();
    await start("home");
    if (go && view === "home" && S.queue[0]) openQ(S.queue[0].id);
    return;
  }
}
document.addEventListener("keydown", (ev) => {
  if (
    ev.target.id === "talk" &&
    ev.key === "Enter" &&
    (ev.ctrlKey || ev.metaKey)
  )
    document
      .querySelector(result ? "[data-a=reply]" : "[data-a=send]")
      ?.click();
});
document.addEventListener("click", async (ev) => {
  let b = ev.target.closest("button");
  if (!b || busy) return;
  const a = b.dataset.a || b.id;
  if (rec && rec.state !== "inactive" && !["record", "pause"].includes(a)) {
    notice("先停止录音，再继续操作");
    return;
  }
  if (a === "back") {
    saveInput();
    history.back();
    return;
  }
  if (a === "logout" && !confirm("退出后需重新输入设备码，确认退出？")) return;
  busy = true;
  b.disabled = true;
  try {
    await act(a);
  } catch (x) {
    notice(a === "record" ? "麦克风不可用，请允许录音或改用打字。" : x.message);
  } finally {
    busy = false;
    b.disabled = a === "reply" && !!result && waiting(result);
    if ($("talk")) $("talk").readOnly = false;
  }
});
start();
function diagram(id) {
  const blue = "#2447c4",
    red = "#cf431d";
  function vector(x, y, dx, dy, color = blue) {
    let a = Math.atan2(dy, dx),
      l = Math.hypot(dx, dy);
    return (
      '<g transform="translate(' +
      x +
      " " +
      y +
      ") rotate(" +
      (a * 180) / Math.PI +
      ')" stroke="' +
      color +
      '" stroke-width="2"><path d="M0 0H' +
      l +
      'l-7-4m7 4-7 4" fill="none"/></g>'
    );
  }
  if (/^q-bridge1229-[1-7]$/.test(id)) {
    const line = (d, color="#35425a", width=1.6) =>
      `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round"/>`;
    const label = (x,y,t,c="#162544") =>
      `<text x="${x}" y="${y}" fill="${c}" font-weight="500" text-anchor="middle">${t}</text>`;
    const box = (x,y,w,h,t,fill="#e3ebfc") =>
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${fill}" stroke="#35425a" stroke-width="1.6"/>`+
      (t?label(x+w/2,y+h/2+5,t):"");
    const wheels = (x,y,w) => [x+10,x+w-10].map(cx=>
      `<circle cx="${cx}" cy="${y}" r="5" fill="#fff" stroke="#35425a" stroke-width="2"/>`).join("");
    const sand="#f8e6cf", floor=line("M7 83H313");
    const n=Number(id.at(-1));
    let svg,alt;
    switch(n){
      case 1:
        alt="A 放在长板 B 上，B 右端紧贴地面上的 C，18 N 的力向右推 B。";
        svg=floor+box(71,55,149,28,"B  2 kg")+box(100,22,81,33,"A  1 kg",sand)+box(220,36,77,47,"C  3 kg","#dbeee9")+vector(11,69,59,0,red)+label(39,58,"18 N",red);
        break;
      case 2:
        alt="刹车前，箱子放在平板车的水平车板上，两者一起向右运动。";
        svg=floor+wheels(39,77,229)+box(39,53,229,18,"")+box(78,17,65,36,"箱子",sand)+line("M45 58h217","#7386b2",1)+vector(165,39,99,0)+label(214,26,"初速 6 m/s",blue);
        break;
      case 3:
        alt="从左至右依次是 C、B、A，相邻两车用水平轻绳连接，向右拉 A。";
        svg=floor+line("M68 55H106 M161 55H199")+[13,106,199].map((x,i)=>box(x,39,55,32,"CBA"[i],i===1?sand:"#e3ebfc")+wheels(x,77,55)).join("")+vector(255,55,56,0,red)+label(282,43,"12 N",red)+label(91,22,"运动方向",blue)+vector(131,17,64,0);
        break;
      case 4:
        alt="工具箱由下方虚线位置竖直匀速上升三米。";
        svg=line("M145 4V16")+box(109,16,72,27,"工具箱",sand)+'<g stroke-dasharray="4 4" opacity=".6">'+box(109,72,72,27,"","#fff")+'</g>'+vector(78,85,0,-55)+label(45,62,"匀速",blue)+line("M189 30h20m-20 56h20m-7 0V30","#697794",1.2)+label(228,63,"3 m");
        break;
      case 5:
        alt="吊篮由上方绳子悬挂，沿竖直方向下降。";
        svg=box(68,5,118,27,"能量回收装置")+line("M127 32V53L89 71M127 53L165 71")+box(89,71,76,27,"吊篮",sand)+vector(210,35,0,52)+label(254,66,"竖直下降",blue);
        break;
      case 6:
        alt="刚放上时，小块相对地面静止，长木板向右运动。";
        svg=floor+box(19,60,277,23,"木板")+box(192,27,62,33,"小块",sand)+label(222,18,"对地静止")+vector(37,48,108,0)+label(90,34,"向右滑动",blue);
        break;
      case 7:
        alt="滑块从左侧高处滑下，经过水平粗糙带，在右侧光滑段压缩固定在墙上的弹簧。";
        svg=line("M34 28H58C91 28 81 78 130 78H302V29")+box(39,9,18,19,"",sand)+line("M22 28H33M22 78H92M26 28V78","#79889d",1)+label(51,58,"2 m")+line("M139 78H210",red,4)+label(174,99,"粗糙带",red)+line("M236 48V77M236 62H242l4-10 6 20 6-20 6 20 6-20 6 20 6-20 6 20 5-10H302")+label(268,38,"弹簧")+line("M302 36l8-8M302 47l8-8M302 58l8-8M302 69l8-8M302 80l8-8");
    }
    return `<svg class="diagram mechanics" role="img" aria-label="${alt}" viewBox="0 0 320 106" font-size="15">${svg}</svg>`;
  }

  const dot = (x, y, c = blue) =>
    '<circle cx="' +
    x +
    '" cy="' +
    y +
    '" r="11" fill="' +
    c +
    '"/><circle cx="' +
    (x - 3) +
    '" cy="' +
    (y - 4) +
    '" r="3" fill="white" opacity=".45"/>';
  const label = (x, y, t) =>
    '<text x="' + x + '" y="' + y + '">' + t + "</text>";
  const belt = id === "q-friction-001" || id === "q-limit" || id === "q-follow";
  let ink = "";
  if (belt)
    ink =
      '<g stroke="#1d2440" fill="none" stroke-width="1.5"><rect x="39" y="63" width="246" height="27" rx="13.5"/><circle cx="53" cy="76.5" r="9"/><circle cx="271" cy="76.5" r="9"/><path d="M65 76h193" stroke-dasharray="4 4" opacity=".5"/></g><rect x="103" y="33" width="52" height="29" fill="#2447c4"/>' +
      vector(183, 47, 81, 0, red) +
      label(
        198,
        36,
        id === "q-limit" ? "3 m/s²" : id === "q-follow" ? "1.5 m/s²" : "v",
      ) +
      label(108, 24, id === "q-friction-001" ? "v₀ = 0" : "2 kg");
  if (id === "q-turn")
    ink =
      '<path d="M262 4v98" stroke="#17192a" stroke-width="2"/>' +
      Array.from(
        { length: 12 },
        (_, i) => '<path stroke="#818487" d="M263 ' + (i * 8 + 11) + 'l9-8"/>',
      ).join("") +
      dot(105, 29) +
      dot(105, 80, red) +
      vector(122, 29, 100, 0) +
      vector(222, 80, -100, 0, red) +
      label(43, 34, "碰前") +
      label(43, 85, "碰后") +
      label(166, 20, "v") +
      label(166, 71, "v");
  if (id === "q-clay" || id === "q-rope")
    ink =
      '<path d="M26 78h270" stroke="#1d2440"/>' +
      dot(90, 66) +
      dot(232, 66, red) +
      (id === "q-rope"
        ? '<path d="M101 66q20 14 40 0t40 0t40 0" stroke="#545567" fill="none"/>' +
          vector(72, 66, -43, 0)
        : vector(108, 66, 72, 0)) +
      label(86, 42, "v") +
      label(215, 42, "v₀ = 0");
  if (id === "q-mass")
    ink =
      '<rect x="32" y="29" width="43" height="43" fill="#3154c4"/><rect x="194" y="42" width="30" height="30" fill="#d94d18"/>' +
      vector(85, 56, 58, 0) +
      vector(234, 56, 58, 0) +
      label(110, 42, "p") +
      label(259, 42, "p") +
      label(43, 92, "2m") +
      label(202, 92, "m");
  if (id === "q-edge-17")
    ink =
      '<path d="M20 94H300M48 22H225" stroke="#565863" stroke-dasharray="4 4"/>' +
      dot(58, 22) +
      dot(225, 22, red) +
      vector(75, 22, 53, 0) +
      vector(225, 38, 0, 53, red) +
      label(34, 49, "P") +
      label(244, 26, "Q") +
      label(111, 42, "v₀") +
      label(240, 71, "v₀");
  if (id === "q-edge-11" || id === "circle")
    ink =
      '<circle cx="160" cy="52" r="39" fill="none" stroke="#6f7482" stroke-dasharray="4 3"/>' +
      dot(121, 52) +
      dot(199, 52, red) +
      vector(121, 39, 0, -35) +
      vector(199, 65, 0, 35, red) +
      label(95, 57, "A") +
      label(219, 57, "B") +
      label(102, 20, "v") +
      label(210, 92, "v");
  return ink
    ? '<svg aria-hidden="true" class="diagram" viewBox="0 0 320 106" fill="#222843" font-size="14">' +
        ink +
        "</svg>"
    : "";
}
function week() {
  return (
    '<div class="week">' +
    Array.from({ length: 7 }, (_, i) => {
      let d = new Date(Date.parse(S.today) + i * 86400000),
        key = d.toISOString().slice(0, 10);
      let count = S.rows
        .filter(visible)
        .filter((q) => (i === 0 ? q.due <= key : q.due === key)).length;
      return (
        "<div><small>" +
        (i ? "周" + "日一二三四五六"[d.getUTCDay()] : "今天") +
        "</small><b>" +
        d.getUTCDate() +
        "</b><small>" +
        (count ? count + " 题" : "—") +
        "</small></div>"
      );
    }).join("") +
    "</div>"
  );
}
