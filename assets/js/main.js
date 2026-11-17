// Page behaviour: navigation, motion control, typewriter, Scholar metrics, chart and 3D loading, chat.
const CHAT_ENDPOINT = "https://bright-donut-72d55d.netlify.app/.netlify/functions/claude";
const SCHOLAR_FALLBACK = {
  citations: 582, citations_since: 524, h_index: 13, h_index_since: 11, i10_index: 13, i10_index_since: 11, since_year: 2021,
  yearly: { 2016: 2, 2017: 9, 2018: 9, 2019: 17, 2020: 16, 2021: 53, 2022: 59, 2023: 79, 2024: 119, 2025: 118, 2026: 94 },
};
const MAX_HISTORY = 10;
const REQUEST_TIMEOUT_MS = 30000;

const $ = (selector) => document.querySelector(selector);
const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const motion = { paused: reducedMotionQuery.matches, listeners: new Set() };

/* ── Navigation ── */
(function navigation() {
  const toggle = $(".nav-toggle");
  const nav = $("#site-nav");
  const close = () => { nav.classList.remove("is-open"); toggle.setAttribute("aria-expanded", "false"); };
  toggle.addEventListener("click", () => {
    const open = nav.classList.toggle("is-open");
    toggle.setAttribute("aria-expanded", String(open));
  });
  nav.addEventListener("click", (event) => { if (event.target.closest("a")) close(); });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && nav.classList.contains("is-open")) { close(); toggle.focus(); }
  });

  // Highlight the section in view
  const links = new Map([...nav.querySelectorAll("a")].map((a) => [a.getAttribute("href").slice(1), a]));
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      links.forEach((a) => a.removeAttribute("aria-current"));
      links.get(entry.target.id)?.setAttribute("aria-current", "true");
    }
  }, { rootMargin: "-45% 0px -50% 0px" });
  links.forEach((_, id) => { const el = document.getElementById(id); if (el) observer.observe(el); });

  $("#year").textContent = new Date().getFullYear();
})();

/* ── Motion toggle (pauses the 3D scene, typewriter and pulsing dot) ── */
(function motionControl() {
  const button = $("#motion-toggle");
  const label = button.querySelector("span");
  const icon = button.querySelector("path");
  function render() {
    document.documentElement.classList.toggle("motion-paused", motion.paused);
    button.setAttribute("aria-pressed", String(motion.paused));
    label.textContent = motion.paused ? "Play motion" : "Pause motion";
    icon.setAttribute("d", motion.paused ? "M3 1l8 5-8 5z" : "M2 1h3v10H2zM7 1h3v10H7z");
    motion.listeners.forEach((fn) => fn(motion.paused));
  }
  button.addEventListener("click", () => { motion.paused = !motion.paused; render(); });
  render();
})();

/* ── Typewriter ── */
const typewriter = (function () {
  const el = $("#tw");
  const lines = ["Power Electronics Engineer", "Ph.D., Flinders University", "R&D Lead at Infusion Innovations", "Electric Machine Designer", "Open-Source Engineering Apps", "Medical Device Innovator"];
  let line = 0, char = lines[0].length, deleting = true, timer = 0;
  function tick() {
    const text = lines[line];
    let delay = deleting ? 35 : 65;
    if (deleting) {
      el.textContent = text.slice(0, --char);
      if (char === 0) { deleting = false; line = (line + 1) % lines.length; }
    } else {
      el.textContent = text.slice(0, ++char);
      if (char === text.length) { deleting = true; delay = 2200; }
    }
    timer = setTimeout(tick, delay);
  }
  function apply(paused) {
    clearTimeout(timer);
    if (paused) { el.textContent = lines[line]; char = lines[line].length; deleting = true; }
    else timer = setTimeout(tick, 2200);
  }
  motion.listeners.add(apply);
  apply(motion.paused);
  return { addLine: (text) => lines.splice(3, 0, text) };
})();

/* ── Scholar metrics ── */
let scholarStats = SCHOLAR_FALLBACK;
(async function scholar() {
  let data = SCHOLAR_FALLBACK;
  try {
    const response = await fetch("scholar.json", { cache: "no-cache" });
    if (response.ok) {
      const json = await response.json();
      if (json && Number(json.citations) > 0) data = { ...SCHOLAR_FALLBACK, ...json };
    }
  } catch { /* keep the fallback figures */ }
  scholarStats = data;

  const since = data.since_year || SCHOLAR_FALLBACK.since_year;
  const fields = [["#sc-cit", "#sc-cit2", data.citations, data.citations_since], ["#sc-h", "#sc-h2", data.h_index, data.h_index_since], ["#sc-i", "#sc-i2", data.i10_index, data.i10_index_since]];
  for (const [main, sub, value, sinceValue] of fields) {
    $(main).textContent = value;
    if (sinceValue) $(sub).textContent = `${sinceValue} since ${since}`;
  }
  if (data.updated) {
    const date = new Date(data.updated);
    if (!Number.isNaN(date.getTime())) $("#sc-updated").textContent = `Last changed ${date.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}`;
  }
  typewriter.addLine(`${data.citations} Citations · h-index ${data.h_index}`);

  // Load D3 and draw only when the chart is about to scroll into view
  const container = $("#citation-chart");
  const observer = new IntersectionObserver(async ([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    try {
      const { renderCitationChart } = await import("./chart.js");
      renderCitationChart(container, data.yearly || SCHOLAR_FALLBACK.yearly, {
        readout: $("#chart-readout"), note: $("#chart-note"), table: $("#chart-table"), reducedMotion: reducedMotionQuery.matches,
      });
    } catch (error) {
      console.error("Chart failed to load", error);
      $("#chart-note").textContent = "The chart could not be loaded. The figures are on Google Scholar.";
    }
  }, { rootMargin: "300px" });
  observer.observe(container);
})();

/* ── 3D hero (loaded after first paint, skipped on data-saver connections) ── */
(function hero() {
  const stage = $("#stage");
  const canvas = $("#hero-canvas");
  if (navigator.connection?.saveData) return;
  const start = async () => {
    try {
      const { initHero3D } = await import("./hero3d.js");
      const scene = initHero3D(canvas, { startPaused: motion.paused });
      if (!scene) return;
      stage.classList.add("is-ready");
      motion.listeners.add((paused) => scene.setPaused(paused));
      window.__hero3d = scene; // exposed for automated checks
    } catch (error) {
      console.error("3D scene failed to load", error);
    }
  };
  if ("requestIdleCallback" in window) requestIdleCallback(start, { timeout: 1500 });
  else setTimeout(start, 300);
})();

/* ── Assistant chat ── */
(function chat() {
  const log = $("#chat-log");
  const form = $("#chat-form");
  const input = $("#chat-input");
  const send = $("#chat-send");
  let history = [];
  let busy = false;

  function addMessage(role, text, isError = false) {
    const row = document.createElement("div");
    row.className = `msg ${role}${isError ? " error" : ""}`;
    const who = document.createElement("span");
    who.className = "msg-who";
    who.setAttribute("aria-hidden", "true");
    who.textContent = role === "ai" ? "AI" : "You";
    const body = document.createElement("p");
    body.className = "msg-text";
    const prefix = document.createElement("span");
    prefix.className = "sr-only";
    prefix.textContent = role === "ai" ? "Assistant: " : "You asked: ";
    body.append(prefix, text);
    row.append(who, body);
    log.append(row);
    log.scrollTop = log.scrollHeight;
    return row;
  }

  function addTyping() {
    const row = document.createElement("div");
    row.className = "msg ai";
    row.innerHTML = '<span class="msg-who" aria-hidden="true">AI</span><p class="msg-text"><span class="sr-only">Assistant is writing a reply</span><span class="typing" aria-hidden="true"><span></span><span></span><span></span></span></p>';
    log.append(row);
    log.scrollTop = log.scrollHeight;
    return row;
  }

  function setBusy(value) {
    busy = value;
    send.disabled = value;
    send.textContent = value ? "Sending…" : "Send";
    document.querySelectorAll(".suggestion").forEach((b) => { b.disabled = value; });
  }

  async function ask(question) {
    const q = question.trim();
    if (!q || busy) return;
    setBusy(true);
    addMessage("user", q);
    history.push({ role: "user", content: q });
    const typing = addTyping();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(CHAT_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: history,
          stats: { citations: scholarStats.citations, h_index: scholarStats.h_index, i10_index: scholarStats.i10_index },
        }),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => ({}));
      const reply = typeof data.reply === "string" ? data.reply.trim() : "";
      if (!response.ok || !reply || /^(No response|Server error)/.test(reply)) throw new Error(`Assistant unavailable (${response.status})`);
      typing.remove();
      addMessage("ai", reply);
      history.push({ role: "assistant", content: reply });
      history = history.slice(-MAX_HISTORY);
    } catch (error) {
      typing.remove();
      history.pop();
      const offline = !navigator.onLine;
      addMessage("ai", offline
        ? "You appear to be offline. Reconnect and try again."
        : "The assistant could not answer just now. Please try again in a moment, or find my publications on Google Scholar.", true);
    } finally {
      clearTimeout(timeout);
      setBusy(false);
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const q = input.value;
    input.value = "";
    ask(q);
  });
  document.querySelectorAll(".suggestion").forEach((button) => {
    button.addEventListener("click", () => ask(button.textContent));
  });
})();
