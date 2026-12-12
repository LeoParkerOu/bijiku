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
const title = (t, s = "") =>
  '<div class="line"><h2>' + e(t) + "</h2><small>" + e(s) + "</small></div>";
const art =
  '<svg viewBox="0 0 300 230" aria-hidden="true"><g transform="rotate(-35 154 115)" fill="none" stroke="#95d5c4"><ellipse cx="154" cy="115" rx="141" ry="64"/><ellipse cx="154" cy="115" rx="105" ry="42" stroke-dasharray="3 5"/><circle cx="154" cy="115" r="30" fill="#ffbd73" stroke="none"/><circle cx="52" cy="71" r="9" fill="#c3f6db"/><circle cx="233" cy="143" r="6" fill="white"/></g></svg>';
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
function login() {
  nav.innerHTML = "";
  $("logout").hidden = true;
  main.innerHTML =
    '<section class="hero">' +
    art +
    "<small>PHYSICS　/　力学</small><h1>把思路讲清楚</h1><p>每天三题，隔几天再试一次。</p></section><section>" +
    title("连接学习档案") +
    '<input type="password" id="key" placeholder="输入个人设备码" autocomplete="current-password">' +
    btn("login", "进入练习室　→", "primary wide") +
    '<p id="error"></p></section>';
  $("key").onkeydown = (x) => {
    if (x.key === "Enter") $("key").nextElementSibling.click();
  };
}
async function start(page) {
  try {
    S = await api("state");
  } catch (x) {
    login();
    $("error").textContent = x.message;
    return;
  }
  $("logout").hidden = false;
  show(page || (S.coach ? "coach" : "home"));
}
function show(page) {
  view = page;
  nav.innerHTML = [
    ["home", "今日"],
    ["bank", "题库"],
    ...(S.coach ? [["coach", "复盘"]] : []),
  ]
    .map(([k, t]) => btn(k, t, k === page ? "active" : ""))
    .join("");
  window.scrollTo(0, 0);
  if (page === "home") home();
  if (page === "bank") bank();
  if (page === "coach") coach();
}
function row(q, i) {
  return btn(
    "q:" + q.id,
    '<span class="num">' +
      String(i + 1).padStart(2, "0") +
      "</span><span><small>" +
      e(q.reason || q.topic) +
      "　·　" +
      (q.multi ? "多选" : q.options.length ? q.type : "计算题") +
      "</small><b>" +
      e(q.title) +
      '</b></span><span class="arrow">›</span>',
    "row",
  );
}
function home() {
  let d = S.draft,
    q = d ? S.rows.find((x) => x.id === d.questionId) : S.queue[0];
  let next = S.rows
    .filter((x) => x.due > S.today)
    .map((x) => x.due)
    .sort()[0];
  main.innerHTML =
    '<section class="hero">' +
    art +
    "<small>" +
    S.today.replaceAll("-", " / ") +
    "　　今日进度 " +
    S.done +
    " / " +
    Math.max(S.done, 3) +
    "</small><h1>" +
    (d ? "接着讲上次的题" : q ? "今天练三题" : "今日安排已完成") +
    "</h1><p>" +
    (d
      ? e(q.title)
      : q
        ? "到期复习 " + S.due + " 题　·　先做，再讲给我听"
        : S.due
          ? "还有 " + S.due + " 题到期，可以明天继续"
          : next
            ? "下次复习 " + next
            : "给自己一点休息时间") +
    "</p>" +
    btn(
      q ? "q:" + q.id : S.extra ? "q:" + S.extra.id : "bank",
      q
        ? d
          ? "继续讲解　→"
          : "开始练习　→"
        : S.extra
          ? "加练一题　→"
          : "浏览题库",
      "light",
    ) +
    "</section>" +
    title("今日安排", S.focus ? "本周重点 · " + S.focus : "按学习记录更新") +
    '<section class="rows">' +
    (d
      ? row(q, 0)
      : S.queue.length
        ? S.queue.map(row).join("")
        : S.rows
            .filter((q) => q.last === S.today)
            .map(
              (q) =>
                "<p>✓　" +
                e(q.title) +
                "　<small>" +
                q.due +
                " 再练</small></p>",
            )
            .join("")) +
    "</section><details><summary>为什么推荐这些题？</summary><p>先复习到期题，再选薄弱主题和新情境。首次安排参考纸卷。答错、没把握、看提示才会或计算题，次日再练。独立答对并自评讲清后，间隔依次为 3、7、14、30、60 天。同一天重复练习只计首次。若积压多道薄弱题，会留一个位置换个场景练习。</p></details>";
}
function bank() {
  main.innerHTML =
    title("练习题库", S.rows.length + " 题") +
    S.topics
      .map(
        (t) =>
          "<details><summary>" +
          t.name +
          "　<small>练过 " +
          t.count +
          " 题</small></summary>" +
          S.rows
            .filter((q) => q.topic === t.name)
            .map((q, i) =>
              row({ ...q, reason: q.due ? "复习 " + q.due : "未练" }, i),
            )
            .join("") +
          "</details>",
      )
      .join("");
}
function openQ(id) {
  if (S.coach) {
    const q = S.rows.find((q) => q.id === id);
    show("preview");
    main.innerHTML =
      btn("coach", "‹ 返回复盘") +
      "<section><small>教练预览 · 不计入学习记录</small><h3>" +
      e(q.prompt) +
      "</h3>" +
      q.options
        .map(
          (x, i) => "<p>" + String.fromCharCode(65 + i) + "　" + e(x) + "</p>",
        )
        .join("") +
      "<p>可以问他　" +
      q.ask +
      "</p></section>";
    return;
  }
  if (S.draft && S.draft.questionId !== id)
    throw Error("请先回到今日，完成上次的讲解");
  Q = S.rows.find((q) => q.id === id);
  D = S.draft || {
    id: crypto.randomUUID(),
    questionId: id,
    confidence: "",
    sel: [],
    chat: [],
    files: [],
  };
  result = D.revealed ? D : null;
  show("study");
  draw();
}
function draw() {
  const locked = D.chat.length > 0;
  main.innerHTML =
    btn("home", "‹　返回今日") +
    "<section><small>" +
    Q.topic +
    "　/　" +
    (Q.multi ? "多选题" : Q.options.length ? Q.type : "计算题") +
    "</small><h3>" +
    e(Q.prompt) +
    "</h3>" +
    Q.options
      .map((o, i) =>
        btn(
          "opt:" + i,
          "<b>" + String.fromCharCode(65 + i) + "</b>" + e(o),
          "opt " +
            (result?.answer.includes(o)
              ? "right"
              : D.sel.includes(o)
                ? result
                  ? "wrong"
                  : "chosen"
                : ""),
        ),
      )
      .join("") +
    (!locked
      ? '<div class="choices">' +
        ["确定", "没把握"]
          .map((t) => btn("feel:" + t, t, D.confidence === t ? "active" : ""))
          .join("") +
        "</div>"
      : "") +
    "</section><section>" +
    title("讲讲你的思路", locked ? "已提交的思路会留档" : "先讲，再看答案") +
    D.chat
      .map(
        (c) =>
          '<p class="' +
          e(c.role) +
          '"><small>' +
          (c.role === "user" ? "我的讲解" : "陪练") +
          "</small>" +
          e(c.content) +
          "</p>",
      )
      .join("") +
    (result
      ? '<div id="end"><h3>' +
        (result.correct === null
          ? "对照列式"
          : result.correct
            ? "选择正确"
            : "再看一个关键点") +
        "</h3><b>" +
        e(result.answer.join("、")) +
        "</b><p>" +
        e(result.explanation) +
        "</p>" +
        (result.correct && D.confidence === "确定"
          ? btn("pass", "首次就能独立讲清", "primary wide")
          : "") +
        btn(
          "retry",
          result.correct ? "还需巩固 · 明天到期" : "完成 · 明天到期",
          "wide",
        ) +
        "</div>"
      : '<textarea id="talk" placeholder="' +
        (locked
          ? "试着回应上面的追问…"
          : "我选它，因为…  也可以写下卡住的地方") +
        '"></textarea><small id="status"></small><div class="line">' +
        btn("record", "●  录音") +
        btn("send", "发送讲解　↑", "primary") +
        "</div>" +
        (locked ? btn("reveal", "对照答案并完成", "wide") : "")) +
    "</section>";
  if (locked)
    (
      document.querySelector("#end") ||
      document.querySelector(".assistant:last-of-type") ||
      $("talk")
    ).scrollIntoView({ block: "center" });
}
function audio() {
  if (rec?.state === "recording") {
    rec.stop();
    return;
  }
  return navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
    let chunks = [];
    try {
      rec = new MediaRecorder(stream);
      rec.ondataavailable = (x) => chunks.push(x.data);
      rec.onstop = async () => {
        busy = true;
        clearTimeout(stopTimer);
        stream.getTracks().forEach((t) => t.stop());
        let blob = new Blob(chunks, { type: rec.mimeType });
        $("status").textContent = "转写中…";
        document.querySelector("[data-a=record]").textContent = "● 录音";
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
    await api("login", $("key").value);
    return start();
  }
  if (k === "logout") {
    await api("logout", {});
    location.reload();
    return;
  }
  if (["home", "bank", "coach"].includes(k)) return start(k);
  if (k === "q") return openQ(v);
  if (k === "record") return audio();
  if (k === "feel" || k === "opt") {
    if (D.chat.length) return;
    let t = $("talk").value;
    if (k === "feel") D.confidence = v;
    else {
      let o = Q.options[v];
      D.sel = !Q.multi
        ? [o]
        : D.sel.includes(o)
          ? D.sel.filter((x) => x !== o)
          : D.sel.concat(o);
    }
    let status = $("status").textContent;
    draw();
    $("status").textContent = status;
    $("talk").value = t;
    return;
  }
  if (k === "send") {
    if (Q.options.length && !D.sel.length) throw Error("先选出你的答案");
    if (!D.confidence) throw Error("选一下你有没有把握");
    let message = $("talk").value.trim();
    if (!message) throw Error("先讲一句你的想法，卡住也可以说");
    $("status").textContent = "正在听你的思路…";
    const history = D.chat.slice();
    let pending = {
      ...D,
      chat: history.concat({ role: "user", content: message }),
    };
    if ((await api("draft", pending)).finished) return start("home");
    D = pending;
    try {
      let { content } = await api("chat", {
        questionId: Q.id,
        choice: D.sel,
        stage: history.length ? "回应追问" : "首次讲解",
        message,
        history,
      });
      if (!content) throw Error();
      D.chat.push({ role: "assistant", content });
      await api("draft", D);
    } catch {
      D.chat.push({ role: "assistant", content: "暂时无法获取反馈。" + Q.ask });
    }
    draw();
    return;
  }
  if (k === "reveal") {
    if (
      $("talk").value.trim() &&
      !confirm("还有未发送的文字。放弃这段文字，查看答案？")
    )
      return;
    result = await api("reveal", D);
    if (result.finished) return start("home");
    draw();
    return;
  }
  if (k === "pass" || k === "retry") {
    await api("finish", { ...D, grade: k === "pass" ? "独立" : "再练" });
    return start("home");
  }
  if (k === "verify") {
    if ($("note").value.trim() || $("focus").value !== (S.focus || ""))
      throw Error("请先保存刚才编辑的复盘与重点");
    await api("verify", { id: v });
    return start("coach");
  }
  if (k === "note") {
    await api("note", { text: $("note").value, focus: $("focus").value });
    return start("coach");
  }
}
document.addEventListener("click", async (ev) => {
  let b = ev.target.closest("button");
  if (!b || busy) return;
  const a = b.dataset.a || b.id;
  if (rec?.state === "recording" && a !== "record") return;
  if (
    ["home", "bank", "coach", "logout"].includes(a) &&
    ($("talk")?.value.trim() || $("note")?.value.trim()) &&
    !confirm("离开会丢失还没发送的内容，继续吗？")
  )
    return;
  busy = true;
  b.disabled = true;
  try {
    await act(a);
  } catch (x) {
    alert(a === "record" ? "麦克风不可用，请允许录音或改用打字。" : x.message);
  } finally {
    busy = false;
    b.disabled = false;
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
    r.verified === true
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
        .map((r, i) => i + 1 + "．" + q(r)?.title + "\n" + q(r)?.ask)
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
                  ? "自评独立"
                  : "答对待确认"
                : r.confidence === "确定"
                  ? "确定却答错"
                  : "答错";
    return (
      "<details><summary><small>" +
      new Date(r.createdAt).toLocaleDateString("zh-CN", {
        timeZone: "Asia/Shanghai",
      }) +
      " · " +
      label +
      "</small><b>" +
      e(x?.title || r.questionId) +
      "</b>" +
      (r.first ? "<span>“" + e(r.first.slice(0, 72)) + "”</span>" : "") +
      "</summary><p>" +
      e(x?.prompt) +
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
      e(x?.ask) +
      "</p></details>"
    );
  }
  main.innerHTML =
    '<section class="hero">' +
    art +
    "<small>近 7 天　/　复盘</small><h1>完成 " +
    recent.length +
    " 次练习</h1><p>自评独立 " +
    recent.filter((r) => r.grade === "独立").length +
    " 次　·　今天待复习 " +
    S.due +
    " 题</p></section>" +
    title("这次聊什么", "优先看有把握却答错的题") +
    (picks.length
      ? picks.map(entry).join("")
      : "<section><b>纸卷第 11、14 题 · 等待口述验证</b><p>他判断匀速圆周运动的动能不变，又选了速度变化必然改变动能。先请他讲讲，小车转过半圈后，速度和动能各有什么变化？</p><small>过去一周还没有完整讲解。</small></section>") +
    btn("outline", "复制本周讨论提纲", "primary wide") +
    '<p id="copyState"></p>' +
    title("练习效果", "近 7 天 · 按首次作答统计") +
    metric(
      "到期原题",
      S.evidence.repeat,
      "只统计到了复习日期再做的题，提前练习不计入。",
    ) +
    metric(
      "同主题新题",
      S.evidence.transfer,
      "之前练过该主题，隔天或更晚第一次做的新题。题目难度不同，建议结合原话判断。",
    ) +
    "<small>独立完成依据答题结果和学生自评，人工复核优先。点开可查看原话。</small>" +
    title("下次练什么", "重点会影响新题顺序") +
    '<section><select id="focus"><option value="">按学习记录自动推荐</option>' +
    S.topics
      .map(
        (t) =>
          "<option " +
          (S.focus === t.name ? "selected" : "") +
          ">" +
          t.name +
          "</option>",
      )
      .join("") +
    '</select><textarea id="note" placeholder="只给自己看。今天发现了什么？下次怎样验证？"></textarea>' +
    btn("note", "保存复盘与重点", "primary wide") +
    (S.notes || [])
      .map(
        (n) =>
          "<p><small>" +
          n.date +
          "　" +
          e(n.focus || "自动推荐") +
          "</small>" +
          e(n.text) +
          "</p>",
      )
      .join("") +
    "</section>" +
    title("长期观察", "独立指首次讲清的自评") +
    "<section>" +
    S.topics
      .map(
        (t) =>
          '<div class="line"><b>' +
          t.name +
          "</b><small>待巩固 " +
          t.weak +
          "　间隔通过 " +
          t.stable +
          "</small></div>",
      )
      .join("") +
    "<p>间隔通过指至少两次按期独立答对。同题当天只取首次，计算题需人工核对。</p></section>" +
    title("全部记录", all.length + " 条") +
    all.map(entry).join("") +
    '<a href="/api/export" download="物理档案.json">导出学习档案 ↓</a>';
}
