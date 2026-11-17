// Citations-per-year bar chart (D3). Data -> scales -> axes -> marks, re-rendered on resize via joins.
import { select, scaleBand, scaleLinear, axisBottom, axisLeft, max } from "d3";

const HEIGHT = 280;
const MARGIN = { top: 28, right: 4, bottom: 34, left: 34 };
const NARROW_BAND_PX = 34;   // below this, year labels are shortened to two digits
const TRANSITION_MS = 500;

export function renderCitationChart(container, yearly, { readout, note, table, reducedMotion = false } = {}) {
  const currentYear = new Date().getFullYear();
  const data = Object.entries(yearly)
    .map(([year, citations]) => ({ year: Number(year), citations: Number(citations) }))
    .filter((d) => Number.isFinite(d.year) && Number.isFinite(d.citations))
    .sort((a, b) => a.year - b.year);
  if (!data.length) return;

  const hasPartial = data[data.length - 1].year === currentYear;
  const peak = data.reduce((best, d) => (d.citations > best.citations ? d : best), data[0]);
  const summary = `Citations per year from ${data[0].year} to ${data[data.length - 1].year}. ` +
    `The highest year is ${peak.year} with ${peak.citations} citations.` +
    (hasPartial ? ` ${currentYear} is the year to date.` : "");

  const svg = select(container).append("svg").attr("role", "img").attr("aria-label", summary);
  const defs = svg.append("defs");
  const hatch = defs.append("pattern").attr("id", "ytd-hatch").attr("patternUnits", "userSpaceOnUse")
    .attr("width", 6).attr("height", 6).attr("patternTransform", "rotate(45)");
  hatch.append("rect").attr("width", 6).attr("height", 6).attr("fill", "#1c3f6e");
  hatch.append("rect").attr("width", 3).attr("height", 6).attr("fill", "#3f8fdc");

  const root = svg.append("g").attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);
  const gridGroup = root.append("g").attr("class", "grid");
  const xGroup = root.append("g").attr("class", "axis");
  const yGroup = root.append("g").attr("class", "axis");
  const barGroup = root.append("g");
  const labelGroup = root.append("g");
  svg.append("text").attr("class", "axis-title").attr("x", 0).attr("y", 12).text("Citations");

  const x = scaleBand().domain(data.map((d) => d.year)).padding(0.28);
  const y = scaleLinear().domain([0, max(data, (d) => d.citations) ?? 0]).nice();
  let active = -1;
  let first = true;

  function setActive(index, announce = true) {
    active = index;
    barGroup.selectAll("rect").classed("is-active", (_, i) => i === active);
    if (!readout || !announce) return;
    if (index < 0) { readout.textContent = ""; return; }
    const d = data[index];
    const ytd = hasPartial && d.year === currentYear ? " (year to date)" : "";
    readout.innerHTML = "";
    const strong = document.createElement("strong");
    strong.textContent = `${d.year}: ${d.citations}`;
    readout.append(strong, ` citations${ytd}`);
  }

  function draw() {
    const width = Math.max(container.clientWidth, 260);
    const innerW = width - MARGIN.left - MARGIN.right;
    const innerH = HEIGHT - MARGIN.top - MARGIN.bottom;
    svg.attr("viewBox", `0 0 ${width} ${HEIGHT}`).attr("width", width).attr("height", HEIGHT);
    x.range([0, innerW]);
    y.range([innerH, 0]);

    const short = x.bandwidth() < NARROW_BAND_PX;
    svg.classed("is-narrow", short);
    xGroup.attr("transform", `translate(0,${innerH})`)
      .call(axisBottom(x).tickSizeOuter(0).tickFormat((yr) => (short ? `’${String(yr).slice(2)}` : yr)));
    yGroup.call(axisLeft(y).ticks(4).tickSizeOuter(0));
    gridGroup.call(axisLeft(y).ticks(4).tickSize(-innerW).tickFormat(""));

    const animate = first && !reducedMotion;
    const bars = barGroup.selectAll("rect").data(data, (d) => d.year).join("rect")
      .attr("class", "bar")
      .attr("rx", 3)
      .attr("x", (d) => x(d.year))
      .attr("width", x.bandwidth())
      .style("fill", (d) => (hasPartial && d.year === currentYear ? "url(#ytd-hatch)" : null))
      .on("pointerenter", (_, d) => setActive(data.indexOf(d)))
      .on("pointerleave", () => setActive(-1));
    if (animate) {
      bars.attr("y", innerH).attr("height", 0)
        .transition().duration(TRANSITION_MS).delay((_, i) => i * 30)
        .attr("y", (d) => y(d.citations)).attr("height", (d) => innerH - y(d.citations));
    } else {
      bars.interrupt().attr("y", (d) => y(d.citations)).attr("height", (d) => innerH - y(d.citations));
    }

    labelGroup.selectAll("text").data(data, (d) => d.year).join("text")
      .attr("class", "bar-label")
      .attr("x", (d) => x(d.year) + x.bandwidth() / 2)
      .attr("y", (d) => y(d.citations) - 6)
      .text((d) => d.citations);
    first = false;
  }

  draw();
  let frame = 0;
  new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(draw); }).observe(container);

  // Keyboard: the chart is one tab stop; arrow keys walk the bars and the readout announces them.
  container.addEventListener("keydown", (event) => {
    const moves = { ArrowRight: 1, ArrowLeft: -1 };
    let next = null;
    if (event.key in moves) next = Math.min(data.length - 1, Math.max(0, (active < 0 ? (moves[event.key] > 0 ? -1 : data.length) : active) + moves[event.key]));
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = data.length - 1;
    if (next === null) return;
    event.preventDefault();
    setActive(next);
  });
  container.addEventListener("blur", () => setActive(-1));

  if (note) {
    note.innerHTML = "";
    if (hasPartial) {
      const item = document.createElement("span");
      const swatch = document.createElement("span");
      swatch.className = "swatch";
      swatch.style.background = "repeating-linear-gradient(45deg,#3f8fdc 0 3px,#1c3f6e 3px 6px)";
      item.append(swatch, `${currentYear} is the year to date`);
      note.append(item);
    }
  }
  if (table) {
    table.innerHTML = "";
    for (const d of data) {
      const row = table.insertRow();
      const th = document.createElement("th");
      th.scope = "row";
      th.textContent = hasPartial && d.year === currentYear ? `${d.year} (to date)` : d.year;
      row.append(th);
      row.insertCell().textContent = d.citations;
    }
  }
}
