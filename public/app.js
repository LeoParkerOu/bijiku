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
  return '<h2>复习时间仅供参考</h2><p>先讲清概念，再换一个情境试试。独立答对、确定且讲清全部要点后，按期复习的间隔逐渐延长。</p><div class="steps">3 → 7 → 14 → 30 → 60 天</div><p>答错、没把握或讲解不完整时，明天到期。分析未完成和计算题暂按待复核安排。每天只计同题首次完成，提前做对不推迟复习。</p>';
}
const deskLink = new URLSearchParams(location.search).has("desk");
let tab = "past",
  dates = {},
  poll,
  followFiles = [];
const cn = (t) => new Date(+new Date(t) + 28800000).toISOString().slice(0, 10);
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
function review(a) {
  return (
    shown(a) +
    (a.ask
      ? section("再想一步 · 可跳过", a.ask) +
        (a.reply
          ? section("补充讲解", a.reply) +
            shown({ feedback: a.second, state: a.secondState })
          : '<textarea id="talk" aria-label="补充讲解" maxlength="2000" placeholder="想清楚了，可以补一句"></textarea><div class="actions">' +
            btn("record", mic + "录音") +
            btn("reply", "提交补充", "primary") +
            '</div><small id="status" role="status"></small>')
      : "")
  );
}
function monitor() {
  clearTimeout(poll);
  if (result.state !== "pending" && result.secondState !== "pending") return;
  const id = D.id;
  poll = setTimeout(async () => {
    if (view !== "study" || D.id !== id || !result) return;
    try {
      const x = await api("result?id=" + encodeURIComponent(id));
      if (view !== "study" || D.id !== id || !result) return;
      result = x;
      $("personal").innerHTML = review(x);
    } catch {
      if (view !== "study" || D.id !== id || !result) return;
    }
    monitor();
  }, 2200);
}
function end() {
  followFiles = [];
  monitor();
  const more = S.queue.some((q) => q.id !== Q.id);
  return (
    '<section id="end"><small>首次讲解 · ' +
    (result.correct === null
      ? "核对列式"
      : result.correct
        ? "选择正确"
        : "选择有误或漏选") +
    '</small><div id="personal" aria-live="polite">' +
    review(result) +
    '</div><details class="ref"><summary>我的讲解与讲解点</summary><p>' +
    e(D.first) +
    "</p>" +
    Q.criteria.map((c) => "<p>" + e(c.prompt) + "</p>").join("") +
    "</details>" +
    reference({ ...Q, ...result }) +
    btn("next", more ? "下一题 " + arrow : "回到今天", "primary wide") +
    "</section>"
  );
}
function home() {
  main.innerHTML =
    '<div class="spread"><section><small>' +
    dateline() +
    "</small><h1>" +
    (S.total
      ? S.queue.length
        ? "今日练习"
        : "今天的安排已完成"
      : "今天还没有安排") +
    "</h1><p>" +
    (S.total
      ? "已完成 " + S.done + " / " + S.total + " 题"
      : "想先练一题，可以从题库自由选择。") +
    "</p>" +
    S.queue.map(row).join("") +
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
                ? "看反馈"
                : "看解析") +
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
    e(r.confidence) +
    "　" +
    tag(
      r.correct === false ? "错选或漏选" : r.correct ? "选择正确" : "看推导",
    ) +
    "</small>" +
    section("他的选择", r.sel?.join("、") || r.text) +
    section("讲解原文", r.first || r.transcript) +
    play(r.files || [r.file].filter(Boolean)) +
    (r.snapshot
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
    btn("desk:plan", "今日推题", tab === "plan" ? "active" : "");
  const past = tab === "past",
    date = (dates[tab] ??= move(S.today, past ? -1 : 0)),
    l = S.lessons[date],
    list = past
      ? S.records.filter((r) => cn(r.createdAt) === date)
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
    "</div>";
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
      "<h3>讲解点" +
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
      (past ? "这天没有作答" : "这天还没有安排题目") +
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
  if (view === "study" && D && !result && $("talk")) {
    D.first = $("talk").value;
    sessionStorage.setItem("draft." + Q.id, JSON.stringify(D));
  }
}
addEventListener("pagehide", saveInput);
window.onpopstate = async (ev) => {
  if (!S || S.coach || !$("logout") || $("logout").hidden) return;
  if (busy || rec?.state === "recording") {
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
      ? "计算"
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
      pad(i + 1) +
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

function openQ(id, old) {
  history.pushState({ page: "study" }, "");
  Q = old
    ? { ...old.q, multi: Array.isArray(old.q.answer) }
    : S.rows.find((q) => q.id === id);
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
  else D = JSON.parse(sessionStorage.getItem("draft." + id)) || D;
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
function draw() {
  let locked = !!result,
    preview = S.coach;
  const choices = Q.options
    .map((o, i) => {
      const picked = D.sel.includes(o),
        right = result?.answer.includes(o);
      return (
        '<button data-a="opt:' +
        i +
        '" aria-pressed="' +
        picked +
        '" ' +
        (locked || preview ? "disabled" : "") +
        ' class="opt ' +
        (right ? "right" : picked ? (result ? "wrong" : "chosen") : "") +
        '"><b>' +
        String.fromCharCode(65 + i) +
        "</b><span>" +
        e(o) +
        "</span><i>" +
        (right
          ? picked
            ? "✓"
            : Q.multi
              ? "漏选"
              : "正确"
          : picked
            ? result
              ? "×"
              : "✓"
            : "") +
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
    "</div><h2>" +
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
      : prompts +
        '<div class="feel"><b>有把握吗？</b>' +
        ["确定", "没把握"]
          .map((t) => btn("feel:" + t, t, D.confidence === t ? "selected" : ""))
          .join("") +
        "</div>" +
        '<div class="writing"><textarea id="talk" aria-label="你的讲解" maxlength="4000" placeholder="录音或打字。卡住了也可以讲到哪一步。">' +
        e(D.first) +
        '</textarea><div class="actions">' +
        btn("record", mic + "录音") +
        btn("send", "提交讲解" + arrow, "primary") +
        '</div></div><small id="status" role="status">' +
        (D.first
          ? "已恢复之前的讲解，可修改后提交。"
          : "录音转写后可修改，教练可以回听。") +
        "</small>";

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
    (preview
      ? "预览 · 不计成绩"
      : !S.queue.some((x) => x.id === Q.id)
        ? "自主练习"
        : Q.last === S.today
          ? "同日加练 · 不影响复习日期"
          : "今日安排已完成 " + S.done + " 题") +
    '</span></div><div class="columns exercise">' +
    questions +
    "<aside>" +
    body +
    "</aside></div>";
  if (locked)
    (
      $("end") ||
      document.querySelector(".assistant:last-of-type") ||
      $("talk")
    ).scrollIntoView({ block: "center" });
}
let noticeTimer;
function notice(t) {
  $("toast").textContent = t;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => ($("toast").textContent = ""), 3400);
}

function audio() {
  if (rec?.state === "recording") {
    rec.stop();
    return;
  }
  return navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
    let chunks = [];
    let timer;
    try {
      rec = new MediaRecorder(stream);
      rec.ondataavailable = (x) => chunks.push(x.data);
      rec.onstop = async () => {
        busy = true;
        clearTimeout(stopTimer);
        clearInterval(timer);
        stream.getTracks().forEach((t) => t.stop());
        let blob = new Blob(chunks, { type: rec.mimeType });
        $("status").textContent = "转写中…";
        document.querySelector("[data-a=record]").innerHTML = mic + "录音";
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
      let seconds = 0;
      timer = setInterval(() => {
        if (rec.state !== "recording") {
          clearInterval(timer);
          return;
        }
        seconds++;
        $("status").textContent =
          "录音中　" +
          pad(Math.floor(seconds / 60)) +
          " : " +
          pad(seconds % 60) +
          " / 01 : 30";
      }, 1000);
      stopTimer = setTimeout(() => {
        if (rec.state === "recording") rec.stop();
      }, 90000);
      document.querySelector("[data-a=record]").textContent = "■ 停止录音";
      $("status").textContent = "录音中，最长 90 秒。转写后录音会留档。";
    } catch (x) {
      stream.getTracks().forEach((t) => t.stop());
      throw x;
    }
  });
}
async function act(a) {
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
      S.records.filter((x) => cn(x.createdAt) === dates.past).indexOf(r),
    );
    return coach();
  }
  if (k === "past") {
    const r = await api("result?id=" + encodeURIComponent(S.history[v].id));
    return openQ(r.q.id, r);
  }
  if (k === "reply") {
    const first = $("talk").value.trim();
    if (!first) return notice("先说说你的想法");
    result = await api("result", { id: D.id, first, files: followFiles });
    $("personal").innerHTML = review(result);
    return monitor();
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
      el.querySelector("i").textContent = on ? "✓" : "";
    });
    document.querySelectorAll(".feel button").forEach((el) => {
      let on = el.textContent === D.confidence;
      el.classList.toggle("selected", on);
      el.setAttribute("aria-pressed", on);
    });
    if (k === "feel" && (D.sel.length || !Q.options.length))
      document.querySelector(".writing").scrollIntoView({ block: "nearest" });
    return;
  }
  if (k === "send") {
    if (Q.options.length && !D.sel.length) throw Error("请先选择答案");
    if (!D.confidence) throw Error("选一下你有没有把握");
    const first = $("talk").value.trim();
    if (!first) throw Error("请先讲一句判断依据，或者说说哪里卡住了");
    $("talk").readOnly = true;
    D.first = first;
    result = await api("submit", { ...D, first });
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
    await start("home");
    if (view === "home" && S.queue[0]) openQ(S.queue[0].id);
    return;
  }
}
document.addEventListener("keydown", (ev) => {
  if (
    ev.target.id === "talk" &&
    ev.key === "Enter" &&
    (ev.ctrlKey || ev.metaKey)
  )
    document.querySelector("[data-a=send]")?.click();
});
document.addEventListener("click", async (ev) => {
  let b = ev.target.closest("button");
  if (!b || busy) return;
  const a = b.dataset.a || b.id;
  if (rec?.state === "recording" && a !== "record") {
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
    b.disabled = false;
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
