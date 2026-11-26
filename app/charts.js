const XML_ENTITIES = Object.freeze({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
});

const PALETTE = Object.freeze([
  "#2563eb",
  "#dc2626",
  "#16a34a",
  "#f59e0b",
  "#7c3aed",
  "#0891b2",
  "#db2777",
  "#65a30d",
  "#ea580c",
  "#4f46e5",
]);

const CHART_FONT = "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const INK = "#1e293b";
const MUTED = "#94a3b8";
const GRID = "#e2e8f0";

function escapeXml(value) {
  return String(value).replace(/[&<>"']/g, (char) => XML_ENTITIES[char]);
}

function toNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function formatTick(value) {
  const rounded = Math.round(value * 1000000) / 1000000;
  if (Number.isInteger(rounded)) return String(rounded);
  return String(Math.round(rounded * 100) / 100);
}

function niceScale(min, max, steps = 5) {
  min = toNumber(min);
  max = toNumber(max);

  if (min === max) {
    const spread = max === 0 ? 1 : Math.abs(max) * 0.1;
    min -= spread;
    max += spread;
  }

  if (min > max) {
    [min, max] = [max, min];
  }

  const rough = Math.max((max - min) / Math.max(1, steps), Number.EPSILON);
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const candidates = [1, 2, 2.5, 5, 10];
  let factor = candidates[candidates.length - 1];

  for (const candidate of candidates) {
    if (rough <= candidate * magnitude) {
      factor = candidate;
      break;
    }
  }

  const step = factor * magnitude;
  const axisMin = Math.floor(min / step) * step;
  const axisMax = Math.ceil(max / step) * step;
  const ticks = [];

  for (let current = axisMin; current <= axisMax + step * 0.000001; current += step) {
    ticks.push(Number(current.toFixed(10)));
  }

  return {
    min: axisMin,
    max: axisMax,
    step,
    ticks,
  };
}

function yPosition(value, min, max, top, height) {
  if (min === max) return top + height / 2;
  return top + height - ((value - min) / (max - min)) * height;
}

function toPoint(point, index) {
  if (typeof point === "number") {
    return { label: String(index + 1), value: point };
  }

  if (Array.isArray(point)) {
    return {
      label: String(point[1] ?? index + 1),
      value: toNumber(point[0]),
    };
  }

  return {
    label: String(point.label ?? point.name ?? point.x ?? point.month ?? index + 1),
    value: toNumber(point.value ?? point.y ?? point.amount ?? point.total),
  };
}

function toBarGroup(group, index) {
  if (Array.isArray(group)) {
    return {
      label: String(group[0] ?? index + 1),
      income: toNumber(group[1]),
      expense: toNumber(group[2]),
    };
  }

  return {
    label: String(group.label ?? group.name ?? group.month ?? index + 1),
    income: toNumber(group.income ?? group.revenue ?? group.income_amount),
    expense: toNumber(group.expense ?? group.spend ?? group.expense_amount),
  };
}

export function svgTextLabel(text, x, y, options = {}) {
  const size = options.size ?? 12;
  const anchor = options.anchor ?? "start";
  const fill = options.fill ?? INK;
  const weight = options.weight ?? 600;
  const baseline = options.baseline ? ` dominant-baseline="${escapeXml(options.baseline)}"` : "";
  const transform = options.transform ? ` transform="${escapeXml(options.transform)}"` : "";

  return `<text x="${x}" y="${y}" font-family="${CHART_FONT}" font-size="${size}" text-anchor="${anchor}" fill="${fill}" font-weight="${weight}"${baseline}${transform}>${escapeXml(text)}</text>`;
}

export function svgYAxis(plotWidth, plotHeight, min, max, options = {}) {
  const left = options.left ?? 0;
  const top = options.top ?? 0;
  const tickCount = options.tickCount ?? 5;
  const color = options.color ?? MUTED;
  const gridColor = options.gridColor ?? GRID;
  const labelSize = options.labelSize ?? 11;
  const scale = niceScale(min, max, tickCount);
  const parts = [];

  scale.ticks.forEach((tick) => {
    const y = yPosition(tick, scale.min, scale.max, top, plotHeight);

    parts.push(
      `<line x1="${left}" y1="${y.toFixed(2)}" x2="${left + plotWidth}" y2="${y.toFixed(2)}" stroke="${gridColor}" stroke-width="1"/>`
    );
    parts.push(
      `<text x="${Math.max(0, left - 8)}" y="${y.toFixed(2)}" font-family="${CHART_FONT}" font-size="${labelSize}" text-anchor="end" dominant-baseline="middle" fill="${color}">${escapeXml(formatTick(tick))}</text>`
    );
  });

  return `<g class="chart-y-axis">${parts.join("")}</g>`;
}

export function svgXAxis(plotWidth, plotHeight, labels, options = {}) {
  const left = options.left ?? 0;
  const top = options.top ?? 0;
  const mode = options.mode ?? "linear";
  const color = options.color ?? MUTED;
  const labelSize = options.labelSize ?? 11;
  const normalized = Array.isArray(labels) ? labels.map((label) => String(label)) : [];

  if (normalized.length === 0) return "";

  const bottom = top + plotHeight;
  const positions = normalized.length === 1
    ? [left + plotWidth / 2]
    : mode === "banded"
      ? normalized.map((_, index) => left + ((index + 0.5) * plotWidth) / normalized.length)
      : normalized.map((_, index) => left + (index * plotWidth) / (normalized.length - 1));

  const baseline = `<line x1="${left}" y1="${bottom.toFixed(2)}" x2="${left + plotWidth}" y2="${bottom.toFixed(2)}" stroke="${color}" stroke-width="1"/>`;
  const ticks = positions.map((x) =>
    `<line x1="${x.toFixed(2)}" y1="${(bottom - 4).toFixed(2)}" x2="${x.toFixed(2)}" y2="${bottom.toFixed(2)}" stroke="${color}" stroke-width="1"/>`
  ).join("");
  const labelsSvg = positions.map((x, index) =>
    `<text x="${x.toFixed(2)}" y="${bottom + 18}" font-family="${CHART_FONT}" font-size="${labelSize}" text-anchor="middle" fill="${color}">${escapeXml(normalized[index])}</text>`
  ).join("");

  return `<g class="chart-x-axis">${baseline}${ticks}${labelsSvg}</g>`;
}

function svgEmpty(width, height, message) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img"><text x="${width / 2}" y="${height / 2}" font-family="${CHART_FONT}" font-size="13" text-anchor="middle" fill="${MUTED}">${escapeXml(message)}</text></svg>`;
}

export function svgDonut(segments = []) {
  const width = 440;
  const height = 250;
  const cx = 110;
  const cy = 125;
  const radius = 86;
  const thickness = 32;

  const items = (Array.isArray(segments) ? segments : []).map((segment, index) => {
    if (Array.isArray(segment)) {
      return {
        label: String(segment[1] ?? `Segment ${index + 1}`),
        value: Math.max(0, toNumber(segment[0])),
        color: String(segment[2] ?? PALETTE[index % PALETTE.length]),
      };
    }

    return {
      label: String(segment.label ?? segment.name ?? `Segment ${index + 1}`),
      value: Math.max(0, toNumber(segment.value ?? segment.amount ?? segment.y)),
      color: String(segment.color ?? segment.colour ?? PALETTE[index % PALETTE.length]),
    };
  });

  const rawTotal = items.reduce((sum, item) => sum + item.value, 0);
  const displayItems = rawTotal > 0 ? items : [{ label: "No data", value: 1, color: "#e2e8f0" }];
  const total = displayItems.reduce((sum, item) => sum + item.value, 0);
  const circumference = 2 * Math.PI * radius;
  let dashOffset = 0;

  const rings = displayItems.map((item) => {
    const segmentLength = (item.value / total) * circumference;
    const dashArray = `${segmentLength.toFixed(2)} ${Math.max(0, circumference - segmentLength).toFixed(2)}`;
    const ring = `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="${escapeXml(item.color)}" stroke-width="${thickness}" stroke-dasharray="${dashArray}" stroke-dashoffset="${(-dashOffset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"/>`;
    dashOffset += segmentLength;
    return ring;
  }).join("");

  const legendX = cx + radius + thickness + 20;
  const legend = displayItems.map((item, index) => {
    const y = 46 + index * 30;
    const percentage = ((item.value / total) * 100).toFixed(1);
    const valueText = `${formatTick(item.value)} · ${percentage}%`;

    return `<g transform="translate(${legendX},${y})">
      <rect x="0" y="-8" width="12" height="12" rx="3" fill="${escapeXml(item.color)}"/>
      <text x="20" y="0" font-family="${CHART_FONT}" font-size="12" text-anchor="start" fill="${INK}">${escapeXml(item.label)}</text>
      <text x="170" y="0" font-family="${CHART_FONT}" font-size="11" text-anchor="end" fill="${MUTED}">${escapeXml(valueText)}</text>
    </g>`;
  }).join("");

  const centerMarkup = `<text x="${cx}" y="${cy - 5}" font-family="${CHART_FONT}" font-size="12" text-anchor="middle" dominant-baseline="middle" fill="${MUTED}">Total</text>
    <text x="${cx}" y="${cy + 16}" font-family="${CHART_FONT}" font-size="22" text-anchor="middle" dominant-baseline="middle" fill="${INK}" font-weight="700">${escapeXml(formatTick(total))}</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">${rings}${centerMarkup}${legend}</svg>`;
}

export function svgGroupedBars(series = []) {
  const width = 760;
  const height = 360;
  const left = 56;
  const top = 36;
  const right = 24;
  const bottom = 52;

  const groups = (Array.isArray(series) ? series : []).map(toBarGroup);
  if (groups.length === 0) return svgEmpty(width, height, "No data");

  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const dataMax = groups.reduce((maxValue, group) => Math.max(maxValue, group.income, group.expense), 0);
  const scale = niceScale(0, dataMax || 1, 5);
  const grid = svgYAxis(plotWidth, plotHeight, scale.min, scale.max, { left, top });
  const xAxis = svgXAxis(plotWidth, plotHeight, groups.map((group) => group.label), { left, top, mode: "banded" });

  const groupWidth = plotWidth / groups.length;
  const bandWidth = Math.min(groupWidth - 18, 92);
  const barWidth = Math.max(5, (bandWidth - 12) / 2);

  const bars = groups.map((group, index) => {
    const center = left + groupWidth * (index + 0.5);
    const incomeX = center - barWidth - 6;
    const expenseX = center + 6;
    const incomeY = yPosition(Math.max(0, group.income), scale.min, scale.max, top, plotHeight);
    const expenseY = yPosition(Math.max(0, group.expense), scale.min, scale.max, top, plotHeight);
    const incomeHeight = Math.max(0, top + plotHeight - incomeY);
    const expenseHeight = Math.max(0, top + plotHeight - expenseY);

    return `<g>
      <rect x="${incomeX.toFixed(2)}" y="${incomeY.toFixed(2)}" width="${barWidth.toFixed(2)}" height="${incomeHeight.toFixed(2)}" rx="3" fill="${PALETTE[0]}">
        <title>${escapeXml(`${group.label}: income ${formatTick(group.income)}`)}</title>
      </rect>
      <rect x="${expenseX.toFixed(2)}" y="${expenseY.toFixed(2)}" width="${barWidth.toFixed(2)}" height="${expenseHeight.toFixed(2)}" rx="3" fill="${PALETTE[1]}">
        <title>${escapeXml(`${group.label}: expense ${formatTick(group.expense)}`)}</title>
      </rect>
    </g>`;
  }).join("");

  const legendX = left + plotWidth - 170;
  const legend = `<g transform="translate(${legendX},12)">
    <rect x="0" y="0" width="12" height="12" rx="3" fill="${PALETTE[0]}"/>
    <text x="18" y="10" font-family="${CHART_FONT}" font-size="11" fill="${INK}">Income</text>
    <rect x="82" y="0" width="12" height="12" rx="3" fill="${PALETTE[1]}"/>
    <text x="100" y="10" font-family="${CHART_FONT}" font-size="11" fill="${INK}">Expense</text>
  </g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">${grid}${bars}${legend}${xAxis}</svg>`;
}

export function svgLine(points = []) {
  const width = 680;
  const height = 360;
  const left = 56;
  const top = 24;
  const right = 24;
  const bottom = 48;

  const normalized = (Array.isArray(points) ? points : []).map(toPoint);
  if (normalized.length === 0) return svgEmpty(width, height, "No data");

  const values = normalized.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const scale = niceScale(min, max, 5);
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;

  const grid = svgYAxis(plotWidth, plotHeight, scale.min, scale.max, { left, top });
  const xAxis = svgXAxis(plotWidth, plotHeight, normalized.map((point) => point.label), { left, top });
  const xFor = (index) => normalized.length === 1
    ? left + plotWidth / 2
    : left + (index * plotWidth) / (normalized.length - 1);

  const linePoints = normalized.map((point, index) => {
    const x = xFor(index);
    const y = yPosition(point.value, scale.min, scale.max, top, plotHeight);
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  }).join(" ");

  const dots = normalized.map((point, index) => {
    const x = xFor(index).toFixed(2);
    const y = yPosition(point.value, scale.min, scale.max, top, plotHeight).toFixed(2);
    return `<circle cx="${x}" cy="${y}" r="4" fill="#ffffff" stroke="#2563eb" stroke-width="2.5">
      <title>${escapeXml(`${point.label}: ${formatTick(point.value)}`)}</title>
    </circle>`;
  }).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">${grid}${xAxis}<polyline points="${linePoints}" fill="none" stroke="#2563eb" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>${dots}</svg>`;
}

export function svgSparkline(points = []) {
  const width = 140;
  const height = 48;
  const padding = 6;

  const values = (Array.isArray(points) ? points : []).map((point) => toPoint(point, 0).value);
  if (values.length === 0) return svgEmpty(width, height, "No data");

  let min = Math.min(...values);
  let max = Math.max(...values);

  if (min === max) {
    min -= 1;
    max += 1;
  }

  const innerWidth = width - padding * 2;
  const innerHeight = height - padding * 2;
  const coords = values.map((value, index) => {
    const x = values.length === 1
      ? padding + innerWidth / 2
      : padding + (index * innerWidth) / (values.length - 1);
    const y = yPosition(value, min, max, padding, innerHeight);
    return { x, y };
  });

  const pointsAttribute = coords.map((point) => `${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(" ");
  const first = coords[0];
  const last = coords[coords.length - 1];

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">
    <polyline points="${pointsAttribute}" fill="none" stroke="#2563eb" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="${first.x.toFixed(2)}" cy="${first.y.toFixed(2)}" r="2.5" fill="#2563eb"/>
    <circle cx="${last.x.toFixed(2)}" cy="${last.y.toFixed(2)}" r="3" fill="#2563eb" stroke="#ffffff" stroke-width="1.5"/>
  </svg>`;
}

export function svgProgressRing(pct, label = "Progress") {
  const value = clamp(toNumber(pct, 0), 0, 100);
  const size = 200;
  const cx = 100;
  const cy = 100;
  const radius = 80;
  const strokeWidth = 16;
  const circumference = 2 * Math.PI * radius;
  const dashLength = (circumference * value) / 100;
  const cap = value > 0 ? ` stroke-linecap="round"` : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${escapeXml(label)} ${value.toFixed(0)}%">
    <circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="#e2e8f0" stroke-width="${strokeWidth}"/>
    <circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="#2563eb" stroke-width="${strokeWidth}" stroke-dasharray="${dashLength.toFixed(2)} ${circumference.toFixed(2)}" stroke-dashoffset="0" transform="rotate(-90 ${cx} ${cy})"${cap}/>
    <text x="${cx}" y="${cy - 2}" font-family="${CHART_FONT}" font-size="30" text-anchor="middle" dominant-baseline="middle" fill="${INK}" font-weight="700">${value.toFixed(0)}%</text>
    <text x="${cx}" y="${cy + 22}" font-family="${CHART_FONT}" font-size="12" text-anchor="middle" fill="${MUTED}">${escapeXml(label)}</text>
  </svg>`;
}
