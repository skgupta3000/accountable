// Shared sample data and small SVG chart helpers for the mockups.
// "Today" is 2026-12-02. Figures follow the rules in docs/spec.md.

const TODAY = "2026-12-02";

const STAGES = [
  { id: "new", name: "New", color: "#06D6A0", text: "#037A5C", ink: "#073B4C", prob: 10, count: 22, value: 284000 },
  { id: "qualified", name: "Qualified", color: "#FFC145", text: "#8F5E00", ink: "#073B4C", prob: 25, count: 18, value: 356500 },
  { id: "proposal", name: "Proposal", color: "#F78C6B", text: "#B4492A", ink: "#073B4C", prob: 50, count: 14, value: 412000 },
  { id: "negotiation", name: "Negotiation", color: "#118AB2", text: "#118AB2", ink: "#FFFFFF", prob: 75, count: 9, value: 298000 },
  { id: "won", name: "Won", color: "#073B4C", text: "#073B4C", ink: "#FFFFFF", prob: 100, count: 5, value: 142600, closed: true },
  { id: "lost", name: "Lost", color: "#8A9EA5", text: "#5C7279", ink: "#073B4C", prob: 0, count: 3, value: 61000, closed: true },
];
STAGES.forEach(s => { s.expected = Math.round(s.value * s.prob / 100); });
const OPEN = STAGES.filter(s => !s.closed);
const OPEN_TOTAL = OPEN.reduce((a, s) => a + s.value, 0);
const OPEN_EXPECTED = OPEN.reduce((a, s) => a + s.expected, 0);
const OPEN_COUNT = OPEN.reduce((a, s) => a + s.count, 0);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const CHART_MONTHS = [...MONTHS.slice(0, 11), "Dec*"];
const REVENUE_WON = [48200, 61900, 55400, 71300, 66000, 84100, 78800, 92500, 88000, 104300, 97200, 18400];
const DEALS_WON = [4, 5, 4, 6, 5, 7, 6, 7, 6, 8, 7, 1];

// Value of deals created in the last 12 months that reached each stage.
const FUNNEL = [
  { stage: "New", value: 2480000, deals: 212 },
  { stage: "Qualified", value: 1860000, deals: 148 },
  { stage: "Proposal", value: 1320000, deals: 97 },
  { stage: "Negotiation", value: 1040000, deals: 71 },
  { stage: "Won", value: REVENUE_WON.reduce((a, b) => a + b, 0), deals: DEALS_WON.reduce((a, b) => a + b, 0) },
];

const KPIS = {
  wonThisMonth: 18400,
  wonLastMonth: 97200,
  winRate: 38,
  lateDeals: 6,
};

// A few cards per column; the column headers show the full counts.
const DEALS = {
  new: [
    { name: "Warehouse scanners", org: "Northwind Logistics", value: 24000, close: "2027-03-10", who: "DK" },
    { name: "Branch kiosks", org: "Pinecrest Bank", value: 31000, close: "2027-02-28", who: "AL" },
    { name: "Fleet tracking rollout", org: "Atlas Freight", value: 18000, close: "2027-02-15", who: "MR" },
    { name: "Menu analytics", org: "Verde Foods", value: 6800, close: "2026-11-20", who: "SB" },
    { name: "Clinic scheduling pilot", org: "Solace Clinics", value: 9500, close: "2027-01-30", who: "JP" },
  ],
  qualified: [
    { name: "Plant sensors phase 1", org: "Cobalt Manufacturing", value: 56000, close: "2027-03-01", who: "TN" },
    { name: "Annual support renewal", org: "Lumen Software", value: 42000, close: "2027-01-15", who: "JW" },
    { name: "Student portal", org: "Meridian Schools", value: 27500, close: "2026-11-28", who: "RC" },
    { name: "Claims dashboard", org: "Keystone Insurance", value: 38000, close: "2027-02-05", who: "EH" },
    { name: "Guest wifi upgrade", org: "Fernwood Hotels", value: 14200, close: "2027-01-22", who: "LM" },
  ],
  proposal: [
    { name: "Store POS refresh", org: "Harbor Retail Group", value: 88000, close: "2026-12-18", who: "GS" },
    { name: "Grid monitoring", org: "Tidewater Energy", value: 71000, close: "2027-01-31", who: "PO" },
    { name: "Data warehouse", org: "Orbit Analytics", value: 64000, close: "2027-01-10", who: "KV" },
    { name: "Patient intake forms", org: "Brightline Health", value: 22500, close: "2026-11-25", who: "AM" },
    { name: "Route optimisation", org: "Atlas Freight", value: 47000, close: "2026-12-30", who: "MR" },
  ],
  negotiation: [
    { name: "Enterprise licence", org: "Lumen Software", value: 120000, close: "2026-12-12", who: "JW" },
    { name: "Core banking add-on", org: "Pinecrest Bank", value: 54000, close: "2026-11-30", who: "AL" },
    { name: "Telehealth bundle", org: "Brightline Health", value: 41000, close: "2027-01-08", who: "AM" },
    { name: "Tooling ERP link", org: "Quarry Tools", value: 33000, close: "2026-12-20", who: "BF" },
  ],
  won: [
    { name: "Supplier portal", org: "Verde Foods", value: 18400, close: "2026-12-01", who: "SB" },
    { name: "Hotel booking engine", org: "Fernwood Hotels", value: 36000, close: "2026-11-27", who: "LM" },
    { name: "Fleet maintenance app", org: "Northwind Logistics", value: 28400, close: "2026-11-19", who: "DK" },
    { name: "Fraud alerts", org: "Keystone Insurance", value: 44000, close: "2026-11-12", who: "EH" },
    { name: "Campus wifi", org: "Meridian Schools", value: 15800, close: "2026-11-06", who: "RC" },
  ],
  lost: [
    { name: "Payroll module", org: "Cobalt Manufacturing", value: 22000, close: "2026-11-24", who: "TN" },
    { name: "Kiosk maintenance", org: "Harbor Retail Group", value: 12500, close: "2026-11-15", who: "GS" },
    { name: "Energy audit tool", org: "Tidewater Energy", value: 26500, close: "2026-11-08", who: "PO" },
  ],
};

const FOLLOW_UPS = [
  { what: "Send revised pricing", who: "Amira Malik", rec: "Patient intake forms", due: "2026-11-26" },
  { what: "Chase signed order form", who: "Alex Lindqvist", rec: "Core banking add-on", due: "2026-11-30" },
  { what: "Book demo with IT team", who: "Grace Sato", rec: "Store POS refresh", due: "2026-12-03" },
  { what: "Call about contract terms", who: "James Wu", rec: "Enterprise licence", due: "2026-12-05" },
  { what: "Share case study", who: "Ruth Clarke", rec: "Student portal", due: "2026-12-09" },
];

const RECENT = [
  { type: "stage", text: "Moved from Negotiation to Won", rec: "Supplier portal", when: "Yesterday, 4:12 pm" },
  { type: "call", text: "Call with James Wu about rollout dates", rec: "Enterprise licence", when: "Yesterday, 11:30 am" },
  { type: "email", text: "Sent proposal and pricing sheet", rec: "Store POS refresh", when: "30 Nov, 3:05 pm" },
  { type: "stage", text: "Moved from Qualified to Proposal", rec: "Grid monitoring", when: "30 Nov, 9:48 am" },
  { type: "note", text: "Budget approved for Q1, waiting on legal", rec: "Telehealth bundle", when: "28 Nov, 2:20 pm" },
  { type: "call", text: "Intro call with Tom Nguyen", rec: "Cobalt Manufacturing", when: "27 Nov, 10:00 am" },
];

// ---------- formatting ----------
function money(n, compact) {
  if (compact) {
    if (n >= 1e6) return "$" + (n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace(/\.?0+$/, "") + "M";
    if (n >= 1e3) return "$" + Math.round(n / 1e3) + "K";
  }
  return "$" + n.toLocaleString("en-US");
}
function shortDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return d + " " + MONTHS[m - 1] + (y !== 2026 ? " " + y : "");
}
function isLate(iso) { return iso < TODAY; }
function stageById(id) { return STAGES.find(s => s.id === id); }

// ---------- SVG charts ----------
function niceMax(v) { const p = Math.pow(10, Math.floor(Math.log10(v))); for (const m of [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p; }

function axisAndGrid(w, h, pad, max, fmt, ink) {
  let s = "";
  for (let i = 0; i <= 4; i++) {
    const y = pad.t + (h - pad.t - pad.b) * (1 - i / 4);
    s += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y}" y2="${y}" stroke="${ink}" stroke-opacity="0.08"/>`;
    s += `<text x="${pad.l - 8}" y="${y + 4}" text-anchor="end" font-family="JetBrains Mono" font-size="11" fill="${ink}" fill-opacity="0.55">${fmt(max * i / 4)}</text>`;
  }
  return s;
}
function xLabels(w, h, pad, labels, ink, center) {
  const n = labels.length, iw = w - pad.l - pad.r;
  return labels.map((l, i) => {
    const x = center ? pad.l + iw * (i + 0.5) / n : pad.l + iw * i / (n - 1);
    return `<text x="${x}" y="${h - 6}" text-anchor="middle" font-family="Instrument Sans" font-size="11" fill="${ink}" fill-opacity="0.6">${l}</text>`;
  }).join("");
}

function lineChart({ w = 640, h = 240, values, labels, color = "#06D6A0", stroke = "#04A87D", ink = "#073B4C", area = true, dots = true }) {
  const pad = { t: 12, r: 16, b: 26, l: 56 };
  const max = niceMax(Math.max(...values));
  const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
  const pts = values.map((v, i) => [pad.l + iw * i / (values.length - 1), pad.t + ih * (1 - v / max)]);
  const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
  const id = "g" + Math.random().toString(36).slice(2, 7);
  let s = `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img">`;
  s += axisAndGrid(w, h, pad, max, v => money(v, true), ink);
  if (area) {
    s += `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity="0.28"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>`;
    s += `<path d="${d} L${pts.at(-1)[0]} ${pad.t + ih} L${pts[0][0]} ${pad.t + ih} Z" fill="url(#${id})"/>`;
  }
  s += `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
  if (dots) pts.forEach((p, i) => { s += `<circle cx="${p[0]}" cy="${p[1]}" r="${i === pts.length - 1 ? 5 : 3}" fill="#fff" stroke="${stroke}" stroke-width="2"/>`; });
  s += xLabels(w, h, pad, labels, ink, false);
  return s + "</svg>";
}

function barChart({ w = 640, h = 240, values, labels, color = "#FFC145", ink = "#073B4C", fmt = v => Math.round(v), highlightLast = true, lastColor = "#F78C6B" }) {
  const pad = { t: 18, r: 16, b: 26, l: 40 };
  const max = niceMax(Math.max(...values));
  const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b, n = values.length;
  const bw = iw / n * 0.58;
  let s = `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img">`;
  s += axisAndGrid(w, h, pad, max, fmt, ink);
  values.forEach((v, i) => {
    const x = pad.l + iw * (i + 0.5) / n - bw / 2, bh = ih * v / max, y = pad.t + ih - bh;
    const c = highlightLast && i === n - 1 ? lastColor : color;
    s += `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="4" fill="${c}"/>`;
    s += `<text x="${x + bw / 2}" y="${y - 5}" text-anchor="middle" font-family="JetBrains Mono" font-size="10.5" fill="${ink}" fill-opacity="0.7">${v}</text>`;
  });
  s += xLabels(w, h, pad, labels, ink, true);
  return s + "</svg>";
}

// ---------- icons (Lucide paths) and nav ----------
const ICON = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
  organizations: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4M10 10h4M10 14h4M10 18h4"/>',
  contacts: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  deals: '<path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  pipeline: '<rect x="3" y="3" width="5" height="18" rx="1"/><rect x="10" y="3" width="5" height="12" rx="1"/><rect x="17" y="3" width="4" height="8" rx="1"/>',
  call: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
  email: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
  note: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8"/>',
  stage: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
};
function icon(name, size = 18, sw = 1.8) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name]}</svg>`;
}
const NAV = [
  ["dashboard", "Dashboard"], ["organizations", "Organizations"], ["contacts", "Contacts"], ["deals", "Deals"], ["pipeline", "Pipeline"],
];
function navItems(active, withIcons = true) {
  return NAV.map(([id, label]) =>
    `<a class="nav-item${id === active ? " active" : ""}" href="#">${withIcons ? icon(id) : ""}<span>${label}</span></a>`).join("");
}
function cardDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return d + " " + MONTHS[m - 1] + (y !== 2026 ? " ’" + String(y).slice(2) : "");
}
