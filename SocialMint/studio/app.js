"use strict";

const get = id => document.getElementById(id);
const api = "/dashboard/api/";
const form = get("intake");
const named = name => form.elements.namedItem(name);
let selected = "Kids";
let data = { youtube: [], tiktok: [], imports: [], processing: [], drive: [], catalog: {} };
const categories = item => (item.categories || []).map(name => ["Cartoons", "Kids Education"].includes(name) ? "Kids" : name);
const formatTime = seconds => Number.isFinite(seconds) ? `${Math.floor(seconds / 60)}m ${Math.floor(seconds % 60)}s` : "";
const labels = {uploading:"Uploading",uploaded:"Drive verified",imported:"Imported",processed:"Processed",
  duplicate:"Duplicate",retry:"Retry pending",rejected:"Non-Arabic",review:"Review",error:"Error",queued:"Queued",
  checking:"Checking",verifying:"Verifying",copying:"Copying",downloading:"Downloading",interrupted:"Interrupted",pending:"Waiting for Drive",arabic_check:"Checking Arabic",rendering:"Processing video"};

async function request(path, body) {
  const options = body === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  };
  let response = await fetch(api + path, options);
  if (response.status === 401) {
    const session = await fetch(api + "session");
    if (!session.ok) throw new Error("Local video worker is offline.");
    response = await fetch(api + path, options);
  }
  return read(response);
}

async function read(response) {
  const value = await response.json();
  if (!response.ok) throw new Error(value.error || (response.status === 401 ? "Reload SocialMint to reconnect." : "The worker could not complete this request."));
  return value;
}

function message(id, text, bad = false) {
  const field = get(id);
  field.textContent = text;
  field.classList.toggle("bad", bad);
}

function row(title, subtitle, url) {
  const item = document.createElement("li");
  item.className = "result";
  const main = document.createElement("div");
  const head = document.createElement(url ? "a" : "strong");
  if (url) { head.href = url; head.target = "_blank"; head.rel = "noopener noreferrer"; }
  head.textContent = title;
  const note = document.createElement("small");
  note.textContent = subtitle;
  main.append(head, note);
  item.append(main);
  return item;
}

function empty(text) {
  const li = document.createElement("li");
  li.className = "empty";
  li.textContent = text;
  return li;
}

function videoJob({ input = {}, process = {}, drive = {}, active = {} }) {
  const category = process.category || input.category || drive.category;
  const title = process.title || active.title || input.title
    || input.file?.split("/").pop()?.replace(/-[a-f0-9]{16}(?=\.[^.]+$)/, "") || category;
  const state = active.stage || drive.state || process.status || input.status;
  const detail = [category, labels[state] || state, drive.error || process.error || input.error];
  const platform = input.source_id?.split(":")[0];
  if (platform) detail.push(({youtube: "YouTube", tiktok: "TikTok", direct: "Direct MP4"})[platform] || platform);
  if (input.duration_seconds) detail.push(formatTime(input.duration_seconds));
  if (input.total_bytes) {
    const percent = Math.floor(100 * input.bytes_done / input.total_bytes);
    detail.push((input.bytes_done / 1e6).toFixed(1) + " / " +
      (input.total_bytes / 1e6).toFixed(1) + " MB · " + percent + "%");
  } else if (state === "downloading" && input.bytes_done) {
    detail.push((input.bytes_done / 1e6).toFixed(1) + " MB downloaded");
  }
  if (input.file) detail.push("data/inbox/" + input.file);
  if (process.width) detail.push(process.width + " × " + process.height);
  if (process.output_bytes) detail.push((process.output_bytes / 1000000).toFixed(1) + " MB");
  const item = document.createElement("li");
  item.className = "video-job";
  const header = document.createElement("div");
  header.className = "video-job-header";
  const preview = row(title, detail.filter(Boolean).join(" · "));
  header.append(...preview.childNodes);
  if (drive.drive_id) {
    const link = document.createElement("a");
    link.className = "badge uploaded";
    link.href = "https://drive.google.com/open?id=" + encodeURIComponent(drive.drive_id);
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Open in Drive";
    const download = document.createElement("a");
    download.className = "secondary";
    download.href = "https://drive.google.com/uc?export=download&id=" + encodeURIComponent(drive.drive_id);
    download.textContent = "Download MP4";
    header.append(download, link);
  }
  item.append(header);
  if (state === "downloading" && input.total_bytes) {
    const bar = document.createElement("progress");
    bar.max = input.total_bytes;
    bar.value = input.bytes_done;
    bar.setAttribute("aria-label", "Download progress");
    const download = document.createElement("div");
    download.className = "download-progress";
    const percent = document.createElement("span");
    percent.textContent = Math.floor(100 * bar.value / bar.max) + "%";
    download.append(bar, percent);
    item.append(download);
  }
  const ready = input.status === "imported" || process.status || drive.state;
  const arabic = process.language_detection?.decision || (active.stage === "rendering" ? "arabic" : "");
  const mark = active.watermark || process.watermark;
  const rendered = process.status === "processed";
  const uploaded = drive.state === "uploaded";
  const steps = [
    [ready ? "File ready" : "Download / import", ready, state === "downloading"],
    ...(input.method === "yt_dlp" || arabic === "not_required" ? [] : [[
      arabic === "arabic" ? "Arabic verified" : arabic === "non_arabic" ? "Non-Arabic rejected" :
      arabic ? "Arabic review" : "Arabic check",
      arabic === "arabic", active.stage === "arabic_check",
    ]]),
    [mark === "removed" ? "Watermark removed" : mark === "applying" ? "Removing watermark" :
      mark === "not_requested" ? "Watermark skipped" : "Watermark", mark === "removed", mark === "applying"],
    [rendered ? "Branded & compressed" : "SocialMint & quality", rendered, active.stage === "rendering"],
    [uploaded ? "Drive verified" : "Google Drive", uploaded, drive.state === "uploading"],
  ];
  const list = document.createElement("ol");
  list.className = "job-steps";
  for (const [label, done, current] of steps) {
    const step = document.createElement("li");
    if (done || current) step.className = done ? "done" : "current";
    step.textContent = label;
    list.append(step);
  }
  item.append(list);
  return item;
}

function render() {
  get("kids-count").textContent = data.youtube.filter(item => categories(item).includes("Kids")).length;
  get("approved-count").textContent = data.catalog.matches ?? 0;
  get("catalog-status").textContent = data.catalog.message || (data.catalog.status === "ready"
    ? "Catalog matched with discoveries" : "Source catalog needed");
  get("football-count").textContent = data.youtube.filter(item => categories(item).includes("Football")).length;
  get("drive-count").textContent = data.drive.filter(item => item.state === "uploaded").length;
  const tiktok = selected === "TikTok";
  get("tiktok-form").hidden = !tiktok;
  const list = get("results");
  const entries = tiktok ? data.tiktok.filter(item => ["Kids", "Football"].includes(item.category))
    : data.youtube.filter(item => categories(item).includes(selected));
  get("result-count").textContent = `${entries.length} results`;
  list.replaceChildren();
  for (const item of entries) {
    const url = item.url;
    const approved = tiktok ? data.catalog.tiktok_urls?.includes(url) : data.catalog.youtube_ids?.includes(item.id);
    const subtitle = [tiktok ? item.category : item.channel, formatTime(item.duration_seconds),
      approved ? "Approved original available" : "Original file needed"].filter(Boolean).join(" · ");
    const result = row(item.title || url, subtitle, url);
    const choose = document.createElement("button");
    choose.type = "button";
    choose.className = "secondary";
    choose.textContent = approved ? "Download" : "Add source";
    choose.addEventListener("click", async () => {
      choose.disabled = true;
      const category = tiktok ? item.category : selected;
      try {
        const reply = await request("download", {platform: tiktok ? "tiktok" : "youtube", source: url, category});
        if (reply.status !== "source_required") {
          const states = {queued:"Download queued.", duplicate:"This original was already imported.",
            already_attempted:"Check Transfers for the earlier attempt.", busy:"The worker is busy. Try again after the current transfer."};
          message("search-status", states[reply.status] || reply.status);
          await refresh();
          return;
        }
      } catch (error) {
        message("search-status", error.message, true);
        return;
      } finally {
        choose.disabled = false;
      }
      form.closest("details").open = true;
      named("title").value = (item.title || "").slice(0, 160);
      named("platform").value = tiktok ? "tiktok" : "youtube";
      named("source").value = url;
      named("category").value = category;
      named("intake").value = tiktok ? "link" : "youtube";
      named("intake").dispatchEvent(new Event("change"));
      named("media_url").value = "";
      named("permission_confirmed").checked = false;
      named("permission_notes").value = "";
      named("watermark_area").value = "";
      named("watermark_permission").checked = false;
      message("intake-status", tiktok ? "Add the creator-provided MP4 link or select a local file."
        : "Confirm the source details to download this video.");
      named("intake").focus();
    });
    result.append(choose);
    list.append(result);
  }
  if (!entries.length) list.append(empty(tiktok ? "No TikTok links saved." : "Run Arabic discovery or search any topic on YouTube."));

  const jobs = get("jobs");
  const merged = new Map();
  const add = (key, kind, entry) => merged.set(key, {...merged.get(key), [kind]: entry});
  for (const entry of [...data.imports].reverse()) add(entry.file || entry.job_id, "input", entry);
  for (const entry of [...data.processing].reverse()) add(entry.file, "process", entry);
  for (const entry of [...data.drive].reverse()) {
    const source = data.processing.find(job => job.output === "data/output/" + entry.file);
    add(source?.file || entry.file, "drive", entry);
  }
  if (data.active) add(data.active.file, "active", data.active);
  const jobsByPriority = [...merged.values()].reverse();
  const live = entry => Number(Boolean(entry.active || entry.input?.status === "downloading" || entry.drive?.state === "uploading"));
  jobsByPriority.sort((a, b) => live(b) - live(a));
  const tests = jobsByPriority.filter(entry => entry.process?.test_fixture);
  const videos = jobsByPriority.filter(entry => !entry.process?.test_fixture);
  get("test-history").hidden = !tests.length;
  get("test-count").textContent = tests.length;
  get("test-jobs").replaceChildren(...tests.map(videoJob));
  jobs.replaceChildren(...videos.slice(0, 12).map(videoJob));
  if (!videos.length) jobs.append(empty("No production transfers yet. Choose a discovery or add a source to get started."));
}

async function refresh() {
  try {
    const latest = await request("overview");
    if (JSON.stringify(latest) !== JSON.stringify(data) || !get("jobs").children.length) {
      data = latest;
      render();
    }
    get("connection").textContent = "Local worker ready";
    get("connection").classList.add("ready");
  } catch (error) {
    get("connection").textContent = error.message;
    get("connection").classList.remove("ready");
  }
}

get("filters").addEventListener("click", event => {
  const button = event.target.closest("button[data-category]");
  if (!button) return;
  selected = button.dataset.category;
  for (const choice of get("filters").querySelectorAll("button")) {
    choice.setAttribute("aria-pressed", String(choice === button));
  }
  render();
});
named("intake").addEventListener("change", () => {
  const method = named("intake").value;
  get("file-field").hidden = method !== "file";
  get("link-field").hidden = method !== "link";
  if (method === "youtube") named("platform").value = "youtube";
  named("platform").disabled = method === "youtube";
  named("source").required = method === "youtube";
});
get("refresh").addEventListener("click", refresh);
get("search").addEventListener("click", async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const result = await request("start", {});
    message("search-status", result.status === "already_started" ? "Discovery is already running." : result.queue === "awaiting_catalog"
      ? "Discovery started. Add a source before downloading."
      : "Discovery started. The worker is checking the download queue.");
  } catch (error) {
    message("search-status", error.message, true);
  } finally {
    button.disabled = false;
  }
});
get("tiktok-form").addEventListener("submit", async event => {
  event.preventDefault();
  const fields = Object.fromEntries(new FormData(event.currentTarget));
  try {
    const result = await request("tiktok", fields);
    message("search-status", result.status === "duplicate" ? "This link was already saved." : "TikTok link saved.");
    await refresh();
  } catch (error) {
    message("search-status", error.message, true);
  }
});
form.addEventListener("submit", async event => {
  event.preventDefault();
  const button = form.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    const method = named("intake").value;
    const file = method === "file" ? named("video").files[0] : null;
    const platform = named("platform").value;
    const rights = named("rights").value;
    const body = {
      platform, category: named("category").value, source: named("source").value.trim() || "local",
      rights, permission_notes: named("permission_notes").value.trim(),
      permission_confirmed: named("permission_confirmed").checked,
      title: named("title").value.trim(),
      method: platform === "local" && rights === "owner" ? "own_file" : "creator_file",
    };
    const area = named("watermark_area").value.trim();
    const discovered = data.youtube.find(item => item.url === body.source);
    if (discovered) body.expected_duration = discovered.duration_seconds;
    if (area) {
      if (!/^\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*\d+\s*$/.test(area)) throw new Error("Enter four numbers for the watermark area.");
      body.watermark_area = area.split(",").map(Number);
      body.watermark_permission = named("watermark_permission").checked;
    }
    if (method === "file" && !file) throw new Error("Select a video file first.");
    if (method === "link" && !named("media_url").value.trim()) throw new Error("Enter a direct HTTPS MP4 link.");
    message("intake-status", file ? "Sending the file to the worker…" : "Checking the transfer…");
    if (file) {
      body.original_filename = file.name;
      await request("overview");
    }
    const result = file ? await read(await fetch(api + "import/file", {
        method: "POST", headers: {"Content-Type": "application/octet-stream", "X-SocialMint-Video": encodeURIComponent(JSON.stringify(body))}, body: file,
      })) : method === "youtube" ? await request("import/youtube", body) :
        await request("import/link", {...body, media_url: named("media_url").value.trim()});
    message("intake-status", {
      queued:"Video queued for the next worker run.",
      busy:"A video is active. Try again after the current transfer.",
      duplicate:"This video is already imported.",
    }[result.status] || result.status);
    if (result.status === "queued") { named("video").value = ""; named("permission_confirmed").checked = false; }
    await refresh();
  } catch (error) {
    message("intake-status", error.message, true);
  } finally {
    button.disabled = false;
  }
});
render();
refresh();
setInterval(refresh, 5000);

const brief = get("brief");
const cover = get("cover");
const context = cover.getContext("2d");

function coverText(value, size, leading, top, color, weight) {
  context.font = `${weight} ${size}px "Segoe UI", sans-serif`;
  context.fillStyle = color;
  let line = "";
  let y = top;
  for (const word of value.trim().split(/\s+/)) {
    const next = line ? line + " " + word : word;
    if (line && context.measureText(next).width > 850) {
      context.fillText(line, 112, y, 850);
      y += leading;
      line = word;
    } else {
      line = next;
    }
  }
  context.fillText(line, 112, y, 850);
}

function drawCover() {
  const fields = Object.fromEntries(new FormData(brief));
  const background = context.createLinearGradient(0, 0, 1080, 1920);
  background.addColorStop(0, "#0b3931");
  background.addColorStop(1, "#0d1917");
  context.fillStyle = background;
  context.fillRect(0, 0, 1080, 1920);
  context.strokeStyle = "#56ad94";
  context.lineWidth = 3;
  for (const radius of [400, 475, 550]) {
    context.beginPath();
    context.arc(995, 1950, radius, 0, 2 * Math.PI);
    context.stroke();
  }
  context.fillStyle = "#b9f3cd";
  context.fillRect(112, 340, 105, 11);
  coverText(fields.brand, 46, 56, 290, "#b9f3cd", 700);
  coverText(fields.title, 103, 114, 565, "#ffffff", 750);
  coverText(fields.hook, 49, 63, 1230, "#b9f3cd", 500);
  coverText(fields.platform, 38, 47, 1600, "#ffffff", 600);
}

brief.addEventListener("input", drawCover);
brief.addEventListener("submit", event => {
  event.preventDefault();
  drawCover();
  const link = document.createElement("a");
  link.href = cover.toDataURL("image/png");
  link.download = "socialmint-cover.png";
  link.click();
  message("brief-status", "Cover exported at 1080 × 1920.");
});

get("copy-brief").addEventListener("click", async () => {
  const fields = Object.fromEntries(new FormData(brief));
  try {
    await navigator.clipboard.writeText([fields.title, fields.hook, fields.caption, fields.platform].join("\n\n"));
    message("brief-status", "Brief copied.");
  } catch {
    message("brief-status", "Clipboard access failed. You can copy the fields directly.", true);
  }
});

drawCover();
