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
  return '<h2>隔多久再练？</h2><p>先讲清概念，再换一个情境试试。独立答对、确定且讲清全部要点后，按期复习的间隔逐渐延长。</p><div class="steps">3 → 7 → 14 → 30 → 60 天</div><p>答错、没把握或讲解不完整时，明天到期。分析未完成和计算题暂按待复核安排。每天只计同题首次完成，提前做对不推迟复习。</p>';
}
const issue = (r) =>
  r.analysis?.items?.find((c) => c.status === "讲错") ||
  r.analysis?.items?.find((c) => c.status === "部分") ||
  r.analysis?.items?.find((c) => c.status === "未提及");
function subjectReport(recent) {
  const skills = new Map();
  for (let r of recent) {
    if (r.verified === true || r.analysis?.state !== "ready") continue;
    for (let x of r.analysis.items)
      if (x.status === "讲错")
        skills.set(x.skill, (skills.get(x.skill) || 0) + 1);
  }
  let summary = [...skills]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([s, n]) => e(s) + " " + n + " 次")
    .join("　");
  let pending = recent.filter((r) => r.analysis?.state === "pending").length;
  return (
    (pending
      ? '<div class="rule">还有 ' +
        pending +
        " 份讲解在分析" +
        btn("coach", "刷新结果", "secondary") +
        "</div>"
      : "") +
    (summary
      ? '<p class="issues"><small>近七天明确讲错的要点 · 未提及单独记录</small>' +
        summary +
        "</p>"
      : "")
  );
}
function analysisView(r) {
  const a = r.analysis;
  if (!a) return "";
  if (a.state === "failed")
    return (
      "<p>已保存原话，分析暂未完成。</p>" +
      btn("retry:" + r.id, "重试分析", "secondary")
    );
  if (a.state === "pending") return "<p>正在分析，稍后刷新即可。</p>";
  return (
    '<div class="analysis"><small>AI 逐项核对 · 请结合原话判断</small>' +
    a.items
      .map(
        (c) =>
          '<section><b class="' +
          (c.status === "讲错"
            ? "mistake"
            : c.status === "讲清"
              ? "clear"
              : "") +
          '">' +
          e(c.status) +
          "</b>　" +
          e(c.skill) +
          "<p>" +
          e(c.prompt) +
          "</p>" +
          (c.quote ? "<blockquote>“" + e(c.quote) + "”</blockquote>" : "") +
          "<small>" +
          e(c.why) +
          "</small><details><summary>查看评价依据</summary>" +
          e(c.standard) +
          "</details></section>",
      )
      .join("") +
    "<p>" +
    e(a.summary) +
    "</p></div>"
  );
}

function login() {
  document.body.dataset.page = "login";
  nav.innerHTML = "<span>高中物理　/　力学</span>";
  $("logout").hidden = true;
  main.innerHTML =
    '<div class="gate"><figure>' +
    cradle() +
    '</figure><div class="join"><h1>物理练习册</h1><p>用学生或教练设备码进入</p><label for="key">设备码</label><div class="field"><input type="password" id="key" placeholder="粘贴设备码" autocomplete="current-password" spellcheck="false">' +
    btn("visible", "显示") +
    '</div><small id="error" role="alert"></small>' +
    btn("login", "进入" + arrow, "primary wide") +
    "<small>本设备可记住 180 天</small></div></div>";
  $("key").onkeydown = (x) => {
    if (x.key === "Enter") document.querySelector("[data-a=login]").click();
  };
}
async function start(page) {
  try {
    S = await api("state");
  } catch (x) {
    login();
    if (x.message !== "需要设备码") $("error").textContent = x.message;
    return;
  }
  $("logout").hidden = false;
  show(page || (S.coach ? "coach" : "home"));
}
function show(page) {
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
function home() {
  let d = S.coach ? null : S.draft,
    queue = S.queue.slice();
  if (d) {
    let x = S.rows.find((q) => q.id === d.questionId);
    queue = [
      { ...x, reason: "继续上次讲解" },
      ...queue.filter((q) => q.id !== x.id),
    ].slice(0, Math.max(1, 3 - S.done));
  }
  let q = queue[0],
    done = S.rows.filter((q) => q.last === S.today);
  let next = S.rows
    .filter((q) => q.due > S.today)
    .map((q) => q.due)
    .sort()[0];
  main.innerHTML =
    '<div class="spread hero"><div class="cover"><div class="meta">' +
    dateline() +
    "</div><h1>" +
    (S.coach ? "今日安排" : q ? "今日练习" : "今天练完了") +
    "</h1>" +
    cradle() +
    '</div><section class="contents"><div class="rule"><b>' +
    (q ? "练习目录" : "今日记录") +
    "</b><span>已完成　<strong>" +
    S.done +
    "</strong> / " +
    Math.max(3, S.done) +
    '</span></div><div class="ticks">' +
    [0, 1, 2]
      .map((i) => '<s class="' + (i < S.done ? "done" : "") + '"></s>')
      .join("") +
    "</div>" +
    (q
      ? queue.map((x, i) => row(x, i + S.done)).join("")
      : done
          .map(
            (x) => "<p>✓　" + e(x.title) + "<small>" + when(x) + "</small></p>",
          )
          .join("")) +
    (q
      ? btn(
          "q:" + q.id,
          (S.coach
            ? "预览题目"
            : d
              ? "继续讲解"
              : S.done
                ? "接着练"
                : "开始练习") + arrow,
          "light primary wide",
        )
      : S.extra
        ? btn("q:" + S.extra.id, "再练一题" + arrow, "light primary wide")
        : btn("bank", "浏览题库" + arrow, "primary wide")) +
    '<small class="caption">' +
    (S.focus
      ? "当前重点　" + e(S.focus)
      : q
        ? "到期 " + S.due + " 题　·　按作答情况调整顺序"
        : next
          ? "下次复习　" + dateLabel(next)
          : "") +
    "</small></section></div>";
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
    '<div class="pageHead"><h1>复习日历</h1><span>' +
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

function openQ(id) {
  Q = S.rows.find((q) => q.id === id);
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
  result = D.revealed ? D : null;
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
    '<section class="guide"><div><b>讲解点</b><small>按自己的顺序，一次讲完</small></div><ol>' +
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
      ? '<section id="end"><small>讲解已收好，分析会在后台完成</small><h2>' +
        (result.correct === null
          ? "对照你的列式"
          : result.correct
            ? "选对了"
            : "再看这个条件") +
        "</h2><b>" +
        e(result.answer.join("、")) +
        "</b><p>" +
        e(result.explanation) +
        "</p>" +
        btn(
          "next",
          S.done >= 2 ? "查看今日记录" : "下一题" + arrow,
          "primary wide",
        ) +
        btn("home", "回到今天", "wide") +
        "</section>"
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
      : Q.last === S.today
        ? "同日加练 · 不影响复习日期"
        : "今天已完成 " + S.done + " 题") +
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
            D.files.push((await api("audio", blob)).file);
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
  if (k === "outline") {
    let text =
      "这周你觉得哪次讲得最清楚？\n" +
      agenda +
      "\n最后一起选一个下次要验证的变化。";
    try {
      await navigator.clipboard.writeText(text);
      $("copyState").textContent = "已复制，可直接用来讨论";
    } catch {
      $("copyState").textContent = text;
    }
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
    location.reload();
    return;
  }
  if (["home", "progress", "bank", "coach"].includes(k)) {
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
    result = await api("submit", { ...D, first });
    if (result.test) {
      result = null;
      $("status").textContent =
        "这段像在试麦，未记入练习。可以重新录音或直接打字。";
      return;
    }
    draw();
    return;
  }
  if (k === "next") {
    let finished = S.done >= 2;
    await start("home");
    if (!finished && S.queue[0]) openQ(S.queue[0].id);
    return;
  }
  if (k === "retry") {
    await api("retry", { id: v });
    notice("已重新安排分析");
    return;
  }
  if (k === "verify") {
    if ($("note")?.value.trim() || $("focus").value !== (S.focus || ""))
      throw Error("请先保存刚才编辑的复盘与重点");
    await api("verify", { id: v });
    return start("coach");
  }
  if (k === "note") {
    if (!$("note").value.trim() && $("focus").value === (S.focus || ""))
      throw Error("写一句复盘，或调整练习重点");
    await api("note", { text: $("note").value, focus: $("focus").value });
    notice("复盘已保存");
    return start("coach");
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
  if (
    ["home", "progress", "bank", "coach", "logout", "back"].includes(a) &&
    ($("talk")?.value.trim() ||
      $("note")?.value.trim() ||
      ($("focus") && $("focus").value !== (S.focus || ""))) &&
    !confirm("离开会丢失还没发送的内容，继续吗？")
  )
    return;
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
var agenda;
function coach() {
  const all = S.records.slice().reverse(),
    recent = all.filter(
      (r) =>
        r.kind === "复盘" &&
        Date.parse(S.today) -
          Date.parse(
            new Date(+new Date(r.createdAt) + 28800000)
              .toISOString()
              .slice(0, 10),
          ) <
          604800000,
    );
  let q = (r) => S.rows.find((x) => x.id === r.questionId);
  let risk = (r) =>
    r.verified == null && issue(r)?.status === "讲错"
      ? 5
      : r.verified === true
        ? 0
        : r.verified === false
          ? 4
          : r.correct === false && r.confidence === "确定"
            ? 3
            : r.grade !== "独立"
              ? 2
              : 1;
  let picks = recent
    .slice()
    .sort((a, b) => risk(b) - risk(a))
    .filter((r, i, l) => l.findIndex((x) => q(x)?.topic === q(r)?.topic) === i)
    .slice(0, 3);
  agenda = picks.length
    ? picks
        .map(
          (r, i) =>
            i +
            1 +
            "．" +
            (q(r)?.topic || "物理") +
            " · " +
            (q(r)?.title || r.questionId) +
            "\n" +
            (issue(r)?.prompt || q(r)?.ask || "当时是怎么判断的？"),
        )
        .join("\n")
    : "小车匀速转过半圈后，速度和动能各有什么变化？";
  function metric(label, list, hint) {
    return (
      "<details><summary>" +
      label +
      "　<b>" +
      (list.length
        ? list.filter((x) => x.passed).length +
          " / " +
          list.length +
          " 次独立完成"
        : "暂无样本") +
      "</b></summary><p>" +
      hint +
      "</p>" +
      list.map((x) => entry(all.find((r) => r.id === x.id))).join("") +
      "</details>"
    );
  }
  function entry(r) {
    let x = q(r),
      label =
        r.verified === false
          ? "人工标记再练"
          : r.verified === true
            ? "人工通过"
            : r.correct === null
              ? r.verified
                ? "人工通过"
                : "核对列式"
              : r.correct
                ? r.grade === "独立"
                  ? "独立讲清"
                  : "答对待确认"
                : r.confidence === "确定"
                  ? "确定却答错"
                  : "答错";
    return (
      '<details class="record"><summary><small>' +
      new Date(r.createdAt).toLocaleDateString("zh-CN", {
        timeZone: "Asia/Shanghai",
      }) +
      " · " +
      e(x?.topic) +
      " · " +
      label +
      (r.verified == null && r.analysis
        ? " · " +
          e(
            {
              pending: "分析中",
              failed: "分析待重试",
              insufficient: "证据不足",
            }[r.analysis.state] ||
              (issue(r) ? issue(r).skill + " · " + issue(r).status : "已核对"),
          )
        : "") +
      "</small><b>" +
      e(x?.title || r.questionId) +
      "</b>" +
      (r.first
        ? "<span>“" +
          e(r.first.slice(0, 72)) +
          (r.first.length > 72 ? "…" : "") +
          "”</span>"
        : "") +
      "</summary>" +
      analysisView(r) +
      (r.analysis ? "<p>首次原话　" + e(r.first) + "</p>" : "") +
      "<p>" +
      e(x?.prompt) +
      diagram(x?.id) +
      (x?.options?.length
        ? "<br>" +
          x.options
            .map((o, i) => String.fromCharCode(65 + i) + "　" + e(o))
            .join("<br>")
        : "") +
      "</p>选择或列式　" +
      e(r.text) +
      (x?.answer
        ? "<p>参考答案　" + e([x.answer].flat().join("、")) + "</p>"
        : "") +
      (r.chat || [])
        .map(
          (c) =>
            '<p class="' +
            e(c.role) +
            '"><small>' +
            (c.role === "user" ? "学生" : "陪练") +
            "</small>" +
            e(c.content) +
            "</p>",
        )
        .join("") +
      (r.files || (r.file ? [r.file] : []))
        .map(
          (f) =>
            '<audio controls preload="none" src="/api/play/' +
            encodeURIComponent(f) +
            '"></audio>',
        )
        .join("") +
      (r.correct !== false && r.kind === "复盘"
        ? btn(
            "verify:" + r.id,
            typeof r.verified === "boolean"
              ? "撤销人工复核"
              : r.grade === "独立"
                ? "还没讲清 · 标为再练"
                : "确认独立完成",
            "primary wide",
          )
        : "") +
      "<p>可以问他　" +
      e(issue(r)?.prompt || x?.ask) +
      "</p></details>"
    );
  }
  const previous = (S.notes || [])[0];
  const due = S.rows.filter((x) => x.weak).length;
  main.innerHTML =
    '<div class="pageHead hero"><h1>每周复盘</h1><span>' +
    dateLabel(
      new Date(Date.parse(S.today) - 6 * 86400000).toISOString().slice(0, 10),
    ) +
    " — " +
    dateLabel(S.today) +
    "</span></div>" +
    subjectReport(recent) +
    '<div class="columns review"><div><div class="rule"><h2>这次聊什么</h2><span>近七天完成 ' +
    recent.length +
    " 次</span></div>" +
    (picks.length
      ? picks.map(entry).join("")
      : '<article class="paper"><small>纸卷　/　第 11、14 题</small><h3>小车匀速转过半圈后，<mark>速度和动能</mark>各发生了什么变化？</h3>' +
        diagram("circle") +
        "<p>他判断匀速圆周运动的动能不变，却又选了“速度改变，动能一定改变”。先听他怎么解释。</p><small>近七天还没有完整讲解，以上来自纸卷。</small></article>") +
    btn("outline", "复制讨论提纲" + arrow, "secondary") +
    '<small id="copyState"></small>' +
    '<h2 class="after">隔天还会吗？</h2>' +
    metric(
      "原题到期再做",
      S.evidence.repeat,
      "同题当天只统计第一次，提前做对不计。",
    ) +
    metric(
      "换一道同主题新题",
      S.evidence.transfer,
      "隔天以后，第一次做同主题的新题。结合题目难度和讲解判断。",
    ) +
    "<small>依据近七天作答、把握程度和讲解证据统计，人工复核优先。</small></div>" +
    "<aside><h2>下次练什么</h2>" +
    (previous
      ? '<p class="last"><small>上次复盘　' +
        e(previous.date) +
        "</small>" +
        e(previous.text || previous.focus || "自动推荐") +
        "</p>"
      : "") +
    '<label for="focus">练习重点</label><select id="focus"><option value="">根据作答自动推荐</option>' +
    S.topics
      .map(
        (t) =>
          '<option value="' +
          e(t.name) +
          '" ' +
          (S.focus === t.name ? "selected" : "") +
          ">" +
          subjectName(t.subject) +
          " · " +
          t.name +
          "</option>",
      )
      .join("") +
    '</select><label for="note">复盘笔记　<small>仅自己可见</small></label><textarea id="note" placeholder="今天卡在哪一步？下次怎么验证？"></textarea>' +
    btn("note", "保存复盘", "primary wide") +
    "</aside></div>" +
    '<details class="archive"><summary>各主题掌握情况<small>' +
    due +
    " 题待巩固</small></summary>" +
    S.topics
      .map(
        (t) =>
          '<div class="rule"><b>' +
          "" +
          "　" +
          t.name +
          "</b><small>待巩固 " +
          t.weak +
          "　间隔通过 " +
          t.stable +
          "</small></div>",
      )
      .join("") +
    "<p>间隔通过指至少两次按期独立答对。计算题需要人工核对。</p></details>" +
    "<details><summary>历次笔记<small>" +
    (S.notes || []).length +
    " 条</small></summary>" +
    (S.notes || [])
      .map(
        (n) =>
          "<p><small>" +
          e(n.date) +
          "　" +
          e(n.focus || "自动推荐") +
          "</small>" +
          e(n.text) +
          "</p>",
      )
      .join("") +
    "</details>" +
    "<details><summary>作答记录<small>" +
    all.length +
    " 条</small></summary>" +
    all.map(entry).join("") +
    '<a href="/api/export" download="知轨学习档案.json">导出学习档案 ↓</a></details>';
}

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
