"use strict";
const $ = (id) => document.getElementById(id),
  subject = new URLSearchParams(location.search).get("s"),
  root = "/api/journal/";
let coach = false,
  draft = fresh(),
  urls = [],
  busy = false,
  recording = null,
  timer,
  before = 0,
  version = 0;
function fresh() {
  return { id: crypto.randomUUID(), files: [], text: "" };
}
function el(tag, parent, text, cls) {
  const x = document.createElement(tag);
  if (text != null) x.textContent = text;
  if (cls) x.className = cls;
  parent.append(x);
  return x;
}
async function request(action, body) {
  const ctrl = new AbortController(),
    t = setTimeout(() => ctrl.abort(), 120000);
  try {
    const r = await fetch(
      root + action,
      body === undefined
        ? { signal: ctrl.signal }
        : {
            method: "POST",
            body,
            headers: { "X-Lab": "1" },
            signal: ctrl.signal,
          },
    );
    if (r.status === 401) {
      location.replace("/");
      throw Error("请先登录");
    }
    const data = await r.json();
    if (!r.ok) throw Error(data.error || "暂时无法处理，请重试");
    return data;
  } catch (e) {
    if (
      e.name === "AbortError" ||
      e.name === "TypeError" ||
      e.name === "SyntaxError"
    )
      throw Error("网络不稳，请重试");
    throw e;
  } finally {
    clearTimeout(t);
  }
}
function stamp(ms) {
  return new Date(ms).toLocaleString("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}
function error(e) {
  $("error").textContent = e?.message || "";
  $("reload").hidden = !e;
}
function status(t) {
  $("status").textContent = t;
}
function img(parent, src, full = src) {
  const i = el("img", parent);
  i.alt = "查看照片";
  i.loading = "lazy";
  i.src = src;
  i.onclick = () => {
    $("full").className = "";
    $("full").src = full;
    $("preview").showModal();
  };
}
$("full").onclick = () => $("full").classList.toggle("zoom");
$("close").onclick = () => $("preview").close();
$("preview").onclose = () => $("full").removeAttribute("src");
function sound(parent, src) {
  const a = el("audio", parent);
  a.controls = true;
  a.preload = "none";
  a.src = src;
}
let db;
async function local(mode, value) {
  if (!db)
    db = await new Promise((ok, no) => {
      const r = indexedDB.open("zhigui-notes", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("drafts");
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
  return new Promise((ok, no) => {
    const tx = db.transaction(
        "drafts",
        mode === "get" ? "readonly" : "readwrite",
      ),
      st = tx.objectStore("drafts"),
      r = mode === "put" ? st.put(value, subject) : st[mode](subject);
    tx.oncomplete = () => ok(r.result);
    tx.onabort = () => no(tx.error);
  });
}
function save() {
  local("put", draft).catch(() => status("本机无法保存草稿，请先发送再离开"));
}
function lock(v) {
  busy = v;
  for (const b of $("composer").querySelectorAll("button,textarea,input"))
    b.disabled = v;
  $("send").disabled = v || (!draft.files.length && !draft.text.trim());
}
function render() {
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls = [];
  $("tray").replaceChildren();
  draft.files.forEach(({ blob }, i) => {
    const url = URL.createObjectURL(blob);
    urls.push(url);
    const photo = blob.type.startsWith("image/"),
      box = el("div", $("tray"), null, photo ? "photo" : "sound");
    if (photo) img(box, url);
    else sound(box, url);
    const x = el("button", box, "×", "remove");
    x.type = "button";
    x.ariaLabel = "移除附件";
    x.onclick = () => {
      draft.files.splice(i, 1);
      draft.id = crypto.randomUUID();
      save();
      render();
      status("");
    };
  });
  $("words").value = draft.text;
  $("words").hidden = !draft.text;
  lock(false);
}
$("type").onclick = () => {
  $("words").hidden = false;
  $("words").focus();
};
$("words").oninput = () => {
  draft.text = $("words").value;
  draft.id = crypto.randomUUID();
  save();
  lock(false);
};
async function photoFile(file) {
  if (file.size > 25 * 1024 * 1024) throw Error("单张照片请控制在 25 MB 内");
  const convert =
    /^image\/(heic|heif)$/.test(file.type) || /\.hei[cf]$/i.test(file.name);
  if (
    !convert &&
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  )
    throw Error("请拍照或选择 JPG、PNG、WebP 图片");
  const u = URL.createObjectURL(file),
    i = new Image();
  try {
    i.src = u;
    await i.decode();
    const canvas = document.createElement("canvas"),
      scale = Math.min(1, 480 / Math.max(i.width, i.height));
    canvas.width = Math.max(1, Math.round(i.width * scale));
    canvas.height = Math.max(1, Math.round(i.height * scale));
    canvas.getContext("2d").drawImage(i, 0, 0, canvas.width, canvas.height);
    const thumb = await new Promise((ok) =>
      canvas.toBlob(ok, "image/jpeg", 0.8),
    );
    let blob = file.slice(0, file.size, file.type);
    if (convert) {
      canvas.width = i.naturalWidth;
      canvas.height = i.naturalHeight;
      canvas.getContext("2d").drawImage(i, 0, 0);
      blob = await new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.97));
      if (!blob || blob.size > 25 * 1024 * 1024)
        throw Error("请将照片导出为 JPG 后再试");
    }
    return { id: crypto.randomUUID(), blob, thumb };
  } finally {
    URL.revokeObjectURL(u);
  }
}
for (const b of document.querySelectorAll("[data-file]")) {
  const input = $(b.dataset.file);
  b.onclick = () => input.click();
  input.onchange = async () => {
    const files = Array.from(input.files);
    input.value = "";
    if (!files.length || busy) return;
    lock(true);
    let failures = [];
    for (const file of files) {
      if (draft.files.length >= 20) {
        failures.push("每条最多 20 个附件");
        break;
      }
      status("正在准备照片…");
      try {
        draft.files.push(await photoFile(file));
        draft.id = crypto.randomUUID();
        save();
      } catch (e) {
        failures.push(
          e.name === "EncodingError"
            ? "此照片无法读取，请改用 JPG 或直接拍照"
            : e.message,
        );
      }
    }
    render();
    status(
      failures.length
        ? failures.join(" ")
        : "可以继续拍照，或点下方按钮补充语音",
    );
  };
}
$("record").onclick = async () => {
  if (recording) {
    if (recording.state !== "inactive") recording.stop();
    return;
  }
  if (busy) return;
  if (draft.files.length >= 20) return status("每条最多 20 个附件");
  lock(true);
  let stream;
  try {
    status("正在打开麦克风…");
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const rec = new MediaRecorder(stream),
      parts = [];
    recording = rec;
    rec.ondataavailable = (e) => {
      if (e.data.size) parts.push(e.data);
    };
    rec.onstop = () => {
      clearInterval(timer);
      stream.getTracks().forEach((t) => t.stop());
      recording = null;
      $("record").className = "";
      $("record").textContent = "点击说话";
      const blob = new Blob(parts, {
        type: (parts[0]?.type || rec.mimeType || "audio/webm").split(";")[0],
      });
      if (blob.size > 20 && blob.size <= 25 * 1024 * 1024) {
        draft.files.push({ id: crypto.randomUUID(), blob });
        draft.id = crypto.randomUUID();
        save();
        status("录音已加入，可继续补充或发送");
      } else status("未能保存录音，请重新录制");
      render();
    };
    rec.onerror = () => {
      if (rec.state !== "inactive") rec.stop();
    };
    rec.start(1000);
    $("record").disabled = false;
    $("record").className = "live";
    const start = Date.now();
    status("每段最多 3 分钟，可以录多段");
    function tick() {
      const s = Math.floor((Date.now() - start) / 1000);
      $("record").textContent = "停止录音 · " + s + " 秒";
      if (s >= 180 && rec.state !== "inactive") rec.stop();
    }
    tick();
    timer = setInterval(tick, 500);
  } catch {
    stream?.getTracks().forEach((t) => t.stop());
    recording = null;
    lock(false);
    status("无法录音，请在浏览器允许使用麦克风，或改用文字");
  }
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden && recording?.state === "recording") recording.stop();
});
window.addEventListener("beforeunload", (e) => {
  if (busy) {
    e.preventDefault();
    e.returnValue = "";
  }
});
$("composer").onsubmit = async (e) => {
  e.preventDefault();
  if (busy || (!draft.files.length && !draft.text.trim())) return;
  lock(true);
  try {
    const ids = [];
    for (const { id, blob, thumb } of draft.files) {
      status("正在上传 " + (ids.length + 1) + " / " + draft.files.length);
      await request(
        "upload?" +
          new URLSearchParams({ id, mime: blob.type, thumb: thumb?.size || 0 }),
        thumb ? new Blob([thumb, blob]) : blob,
      );
      ids.push(id);
    }
    status("正在保存…");
    await request(
      "save?" + new URLSearchParams({ id: draft.id, subject }),
      JSON.stringify({ text: draft.text, ids }),
    );
    draft = fresh();
    await local("delete").catch(() => {});
    render();
    status("已保存到" + subject);
    $("date").value = "";
    await list();
  } catch (e) {
    status(e.message + "。草稿已保留，点发送重试");
    lock(false);
  }
};
function entry(r) {
  const box = el("article", $("feed"));
  el("time", box, stamp(r.created));
  let group;
  for (const m of r.media) {
    const src = root + "file?id=" + m.id;
    if (m.mime.startsWith("image/")) {
      group ??= el("div", box, null, "group");
      img(group, src + (m.thumb ? "&thumb" : ""), src);
    } else {
      group = null;
      sound(box, src);
      const t = el("p", box, "", "asr");
      t.dataset.clip = m.id;
      transcript(t, m);
    }
  }
  if (r.text) el("p", box, r.text);
}
function transcript(t, m) {
  t.textContent =
    m.status === "ready"
      ? "语音转写　" + m.transcript
      : m.status === "pending"
        ? "正在转写，原音已保存"
        : "暂未识别出文字，可播放原音";
  if (m.status === "failed" && !coach)
    el("button", t, "重新转写").onclick = async () => {
      try {
        await request("retry?id=" + m.id, "");
        await list();
      } catch (e) {
        error(e);
      }
    };
}
let poll;
async function list(append = false) {
  const n = ++version;
  clearTimeout(poll);
  error();
  $("more").disabled = true;
  const url =
    "list?" +
    new URLSearchParams({
      subject,
      date: $("date").value,
      before: append ? before : 0,
    });
  try {
    const data = await request(url);
    if (n !== version) return;
    if (!append) $("feed").replaceChildren();
    if (!data.items.length && !append)
      el(
        "p",
        $("feed"),
        $("date").value
          ? "这一天没有记录"
          : coach
            ? "还没有记录"
            : "拍下题目，说说卡在哪里。",
      );
    for (const r of data.items) {
      entry(r);
      before = r.seq;
    }
    $("more").hidden = !data.more;
    const watch = async (items) => {
      if (!items.some((r) => r.media.some((m) => m.status === "pending")))
        return;
      poll = setTimeout(async () => {
        if (n !== version) return;
        try {
          const next = await request(url);
          if (n !== version) return;
          for (const r of next.items)
            for (const m of r.media) {
              const t = document.querySelector('[data-clip="' + m.id + '"]');
              if (t) transcript(t, m);
            }
          watch(next.items);
        } catch {
          watch(items);
        }
      }, 5000);
    };
    watch(data.items);
  } catch (e) {
    error(e);
  } finally {
    $("more").disabled = false;
  }
}
$("more").onclick = () => list(true);
$("filter").onclick = () => ($("dates").hidden = !$("dates").hidden);
$("reset").onclick = () => {
  $("date").value = "";
  list();
};
$("date").onchange = () => list();
$("reload").onclick = () => location.reload();
async function init() {
  const data = await request("subjects");
  coach = data.coach;
  document.body.classList.toggle("coach", coach);
  if (!data.subjects.some((x) => x.subject === subject)) {
    $("back").href = coach ? "/?desk=1" : "/";
    $("back").textContent = coach ? "‹ 工作台" : "‹ 今日练习";
    $("title").hidden = true;
    $("hint").textContent = coach
      ? "选择学科查看原图、录音和转写。"
      : "选一个学科，拍照或说几句就能记下来。";
    for (const x of data.subjects) {
      const a = el("a", $("choices"));
      a.href = "?s=" + encodeURIComponent(x.subject);
      el("strong", a, x.subject);
      el(
        "small",
        a,
        coach
          ? "近 30 天 " + x.recent + " 条 · 共 " + x.total + " 条"
          : x.last
            ? stamp(x.last)
            : "还没有记录",
      );
    }
    return;
  }
  $("back").href = "/journal.html";
  $("back").textContent = "‹ 全部学科";
  $("title").textContent = subject;
  document.title = subject + " · 学习记录";
  $("subjects").hidden = true;
  $("room").hidden = false;
  $("filter").hidden = false;
  if (!coach) {
    try {
      const d = await local("get");
      if (d && (d.files.length || d.text)) {
        draft = d;
        status("已恢复未发送的草稿");
      }
    } catch {
      status("本机暂时无法保存草稿");
    }
    render();
    $("composer").hidden = false;
  }
  await list();
}
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
init().catch(error);
