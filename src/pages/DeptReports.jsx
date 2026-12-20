import React, { useEffect, useMemo, useState, useCallback, useRef } from "react";
import supabase from "../lib/supabaseClient";
import * as XLSX from "xlsx";
import {
  BarChart2, TrendingUp, Users, Building2, Wallet, CreditCard, FileText,
  Download, RefreshCw, ChevronDown, ChevronUp, X, Loader2, AlertTriangle,
  Calendar, Cake, Landmark, ArrowUpRight, ArrowDownRight, CheckCircle,
  Activity, Lightbulb, Flag, Briefcase,
} from "lucide-react";
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ReferenceLine, ResponsiveContainer, PieChart, Pie, Cell, RadarChart, Radar,
  PolarGrid, PolarAngleAxis, PolarRadiusAxis, ComposedChart, AreaChart, Area,
} from "recharts";

// ═══════════════════════════════════════════════════════════════════════════
// CONFIG — easy knobs
// ═══════════════════════════════════════════════════════════════════════════
const TOP_OS_REVENUE_CLIENTS = 11; // B7  (you asked for 11)
const TOP_FEE_CLIENTS = 10;        // B8
const TOP_OUTSTANDING_CLIENTS = 10; // A7

const P = {
  steel: "#3D6A91", teal: "#2F8577", amber: "#C08A3E", brick: "#B14B3F",
  clay: "#C17F4E", plum: "#6E5E94", slate: "#5B6B82", sky: "#4A7FA6",
  trend: "#33415C", emerald: "#2F8577",
};

// ═══════════════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════════════
const num = (v) => Number(v) || 0;

const fmt = (v) => {
  const x = Number(v || 0);
  const a = Math.abs(x);
  const s = x < 0 ? "-" : "";
  if (a >= 1e7) return `${s}₹${(a / 1e7).toFixed(2)}Cr`;
  if (a >= 1e5) return `${s}₹${(a / 1e5).toFixed(2)}L`;
  if (a >= 1e3) return `${s}₹${(a / 1e3).toFixed(1)}K`;
  return `${s}₹${a.toLocaleString("en-IN")}`;
};
const fmtCount = (v) => Number(v || 0).toLocaleString("en-IN");
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN") : "");
const pctText = (v, d = 1) => `${Number(v || 0).toFixed(d)}%`;
const safeDivPct = (a, b) => (num(b) ? (num(a) / num(b)) * 100 : 0);
const axisMoney = (v) => {
  const a = Math.abs(v);
  const s = v < 0 ? "-" : "";
  if (a >= 1e7) return `${s}₹${(a / 1e7).toFixed(1)}Cr`;
  if (a >= 1e5) return `${s}₹${(a / 1e5).toFixed(1)}L`;
  if (a >= 1e3) return `${s}₹${(a / 1e3).toFixed(0)}K`;
  return `${s}₹${a}`;
};

// The RPCs return month as text like "Mar 2026" (profit also has month_sort).
const MONTH_IDX = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
const pad2 = (v) => String(v).padStart(2, "0");
const monthKeyOf = (row) => {
  if (row?.month_sort) return String(row.month_sort).slice(0, 7);
  const m = String(row?.month || "").trim();
  if (/^\d{4}-\d{2}/.test(m)) return m.slice(0, 7);
  const parts = m.split(/\s+/);
  if (parts.length === 2 && MONTH_IDX[parts[0]]) return `${parts[1]}-${pad2(MONTH_IDX[parts[0]])}`;
  return "";
};
const fmtMonthKey = (k) =>
  k ? new Date(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, 1)
        .toLocaleDateString("en-IN", { month: "short", year: "2-digit" }) : "";

const toISO = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const last24Range = () => {
  const now = new Date();
  return {
    start: toISO(new Date(now.getFullYear(), now.getMonth() - 23, 1)),
    end: toISO(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
  };
};
const fyRange = (startYear) => ({
  label: `FY ${String(startYear).slice(-2)}-${String(startYear + 1).slice(-2)}`,
  start: `${startYear}-04-01`,
  end: `${startYear + 1}-03-31`,
});
const currentFYStartYear = () => {
  const now = new Date();
  return now.getMonth() + 1 >= 4 ? now.getFullYear() : now.getFullYear() - 1;
};

const deptGroup = (name) => (name === "Operations" ? "ops" : name === "Recruitment" ? "rec" : "rest");
const clientGroupKey = (name) =>
  String(name || "").trim().toLowerCase().replace(/[^a-z0-9\s]/g, "").split(/\s+/)[0] || "other";

const cmp = (a, b) =>
  typeof a === "number" && typeof b === "number" ? a - b : String(a ?? "").localeCompare(String(b ?? ""));
const applySort = (rows, sort) =>
  [...rows].sort((a, b) => {
    const c = (sort.dir === "asc" ? 1 : -1) * cmp(a[sort.key], b[sort.key]);
    // tie-breaker: bigger fee first (keeps latest month blocks tidy)
    return c || num(b.fee) - num(a.fee);
  });
const useSortState = (key, dir = "desc") => {
  const [sort, setSort] = useState({ key, dir });
  const toggle = (k) => setSort((p) => ({ key: k, dir: p.key === k && p.dir === "desc" ? "asc" : "desc" }));
  return [sort, toggle];
};

const rpc = async (fn, params, errs) => {
  const { data, error } = await supabase.rpc(fn, params);
  if (error) {
    console.warn(`RPC ${fn} failed:`, error.message);
    errs.push(`${fn}: ${error.message}`);
    return [];
  }
  return Array.isArray(data) ? data : [];
};

// ═══════════════════════════════════════════════════════════════════════════
// UI PRIMITIVES
// ═══════════════════════════════════════════════════════════════════════════
const Chart = ({ height = 240, children }) => (
  <div style={{ width: "100%", height, minWidth: 0 }}>
    <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 480, height }}>
      {children}
    </ResponsiveContainer>
  </div>
);

const SH = ({ icon: Icon, title, color, count }) => (
  <div className="flex items-center gap-2.5 mb-4 mt-2">
    <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: color + "18" }}>
      <Icon className="w-4 h-4" style={{ color }} />
    </div>
    <h2 className="text-sm font-black text-slate-800 uppercase tracking-wider">{title}</h2>
    {count !== undefined && (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500">{count}</span>
    )}
    <div className="flex-1 h-px bg-slate-100" />
  </div>
);

const KpiCard = ({ label, value, sub, icon: Icon, color, trend, highlight, alert }) => (
  <div className={`bg-white rounded-2xl border p-4 shadow-sm hover:shadow-md transition-all duration-200 ${
    alert ? "border-amber-200 bg-amber-50/30"
      : trend != null ? (trend >= 0 ? "border-emerald-200" : "border-rose-200") : "border-slate-200"
  } ${highlight ? "ring-1 ring-blue-200/60" : ""}`}>
    <div className="flex items-start justify-between mb-3">
      <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: color + "18" }}>
        <Icon className="w-5 h-5" style={{ color }} />
      </div>
      {trend != null && (
        <span className={`flex items-center gap-1 text-[11px] font-semibold ${trend >= 0 ? "text-emerald-600" : "text-rose-500"}`}>
          {trend >= 0 ? "↑" : "↓"}{Math.abs(trend).toFixed(1)}%
        </span>
      )}
    </div>
    <p className="text-2xl font-bold text-slate-900 leading-tight">{value}</p>
    <p className="text-[11px] font-semibold text-slate-500 mt-1">{label}</p>
    {sub && <p className="text-[10px] text-slate-400 mt-0.5">{sub}</p>}
  </div>
);

const ChartCard = ({ title, subtitle, children, className = "", right }) => (
  <div className={`bg-white rounded-2xl border border-slate-200 shadow-sm ${className}`}>
    <div className="flex items-start justify-between px-5 pt-5 pb-0 mb-4 gap-3">
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-bold text-slate-800">{title}</h3>
        {subtitle && <p className="text-[11px] text-slate-400 mt-0.5">{subtitle}</p>}
      </div>
      {right && <div className="flex items-center gap-2 flex-shrink-0">{right}</div>}
    </div>
    <div className="px-5 pb-5">{children}</div>
  </div>
);

const Empty = ({ msg = "No data for selected filters" }) => (
  <div className="flex flex-col items-center justify-center py-12 text-slate-300">
    <BarChart2 className="w-8 h-8 mb-2 opacity-50" />
    <p className="text-xs font-medium">{msg}</p>
  </div>
);

const WcBadge = ({ overdue }) =>
  overdue
    ? <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-600">Overdue</span>
    : <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">Upcoming</span>;

const FYSelector = ({ startYear, onChange }) => {
  const { label } = fyRange(startYear);
  const minYear = 2015;
  const maxYear = currentFYStartYear() + 1;
  return (
    <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-full px-1.5 py-1">
      <button onClick={() => onChange(Math.max(minYear, startYear - 1))} disabled={startYear <= minYear}
        className="w-6 h-6 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-700 hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed transition-all">‹</button>
      <span className="text-xs font-bold text-slate-700 px-2 tracking-wide whitespace-nowrap">{label}</span>
      <button onClick={() => onChange(Math.min(maxYear, startYear + 1))} disabled={startYear >= maxYear}
        className="w-6 h-6 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-700 hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed transition-all">›</button>
    </div>
  );
};

// plain header cell / sortable header cell
const Th = ({ label, align = "left" }) => (
  <th className={`py-2 pr-3 text-slate-400 font-semibold whitespace-nowrap ${align === "right" ? "text-right" : "text-left"}`}>{label}</th>
);
const SortTh = ({ label, k, sort, onSort, align = "left" }) => (
  <th onClick={() => onSort(k)}
    className={`py-2 pr-3 text-slate-400 font-semibold whitespace-nowrap cursor-pointer select-none hover:text-slate-700 ${align === "right" ? "text-right" : "text-left"}`}>
    <span className="inline-flex items-center gap-1">
      {label}
      {sort.key === k
        ? (sort.dir === "asc" ? <ChevronUp className="w-3 h-3 text-blue-600" /> : <ChevronDown className="w-3 h-3 text-blue-600" />)
        : <ChevronDown className="w-3 h-3 opacity-20" />}
    </span>
  </th>
);

const DataTable = ({ columns, data, maxHeight = 320 }) => {
  if (!data?.length) return null;
  return (
    <div className="overflow-auto" style={{ maxHeight }}>
      <table className="w-full text-xs">
        <thead className="sticky top-0 bg-white border-b border-slate-100 z-10">
          <tr>{columns.map((c, i) => <Th key={i} label={c.header} align={c.align} />)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-50">
          {data.map((row, i) => (
            <tr key={i} className="hover:bg-slate-50/50 transition-colors">
              {columns.map((c, j) => (
                <td key={j} className={`py-2 pr-3 ${c.className || ""} ${c.align === "right" ? "text-right" : ""}`}>
                  {c.formatter ? c.formatter(row[c.key], row, i) : row[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const TABS = [
  { key: "A", label: "Management", icon: Briefcase },
  { key: "B", label: "Dept / Client", icon: Building2 },
  { key: "C", label: "Internal", icon: Users },
  { key: "D", label: "Finance", icon: Landmark },
];

const ForecastTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  const rows = [
    { label: "Opening Cash", value: d?.opening, color: "#94a3b8" },
    { label: "Inflow", value: d?.inflow, color: "#2F8577" },
    { label: "OS Outflow", value: d?.outflow_os, color: "#B14B3F" },
    { label: "Statutory", value: d?.outflow_statutory, color: "#C08A3E" },
    { label: "Net Movement", value: d?.net, color: d?.net >= 0 ? "#2F8577" : "#B14B3F" },
    { label: "Closing Cash", value: d?.cash, color: "#3D6A91" },
  ];
  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-lg p-3 text-xs min-w-[220px]">
      <p className="font-bold text-slate-800 mb-1">{label}</p>
      <p className="text-[10px] text-slate-400 mb-2">{d?.period}</p>
      <div className="space-y-1 border-t border-slate-100 pt-2">
        {rows.map((item, i) => (
          <div key={i} className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: item.color }} />
              <span className="text-slate-500">{item.label}</span>
            </div>
            <span className={`font-semibold tabular-nums ${item.value < 0 ? "text-rose-600" : "text-slate-800"}`}>
              {item.value ? axisMoney(item.value) : "—"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════════════════
const DeptReports = () => {
  // ── navigation / filters ──────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState("A");
  const [fyStartYear, setFyStartYear] = useState(currentFYStartYear());
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [deptId, setDeptId] = useState(null);
  const [nonce, setNonce] = useState(0);

  // ── auth ──────────────────────────────────────────────────────────────────
  const [isAdmin, setIsAdmin] = useState(false);
  const [userDeptId, setUserDeptId] = useState(null);
  const [userDeptName, setUserDeptName] = useState(null);
  const [authResolved, setAuthResolved] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [allDepts, setAllDepts] = useState([]);
  const [opsDeptId, setOpsDeptId] = useState(null);

  // ── per-tab load state ────────────────────────────────────────────────────
  const [tabState, setTabState] = useState({
    A: { loading: false, loaded: false, errors: [] },
    B: { loading: false, loaded: false, errors: [] },
    C: { loading: false, loaded: false, errors: [] },
    D: { loading: false, loaded: false, errors: [] },
  });
  const setTab = useCallback((t, v) => setTabState((p) => ({ ...p, [t]: { ...p[t], ...v } })), []);
  const seqRef = useRef({ A: 0, B: 0, C: 0, D: 0 });
  const loadedRef = useRef({ A: null, B: null, C: null, D: null });

  // ── Tab A data (last 24 months) ───────────────────────────────────────────
  const [aProfit, setAProfit] = useState([]);
  const [aManpower, setAManpower] = useState([]);
  const [aClientRev, setAClientRev] = useState([]);

  // ── Tab B data ────────────────────────────────────────────────────────────
  const [bProfit, setBProfit] = useState([]);
  const [bClientProfit, setBClientProfit] = useState([]);
  const [bPeriodRev, setBPeriodRev] = useState([]);
  const [bFyAll, setBFyAll] = useState([]);
  const [bPfyAll, setBPfyAll] = useState([]);
  const [bFyOps, setBFyOps] = useState([]);
  const [bPfyOps, setBPfyOps] = useState([]);
  const [bHeadcount, setBHeadcount] = useState([]);

  // ── Tab C data ────────────────────────────────────────────────────────────
  const [cProfit, setCProfit] = useState([]);
  const [cSalary, setCSalary] = useState([]);
  const [cNonSalary, setCNonSalary] = useState([]);
  const [cManpower, setCManpower] = useState([]);
  const [cAttrition, setCAttrition] = useState([]);
  const [cRatios, setCRatios] = useState([]);
  const [cBirthdays, setCBirthdays] = useState([]);
  const [cAnniv, setCAnniv] = useState([]);

  // ── Working capital / finance (shared by A, B, D) ─────────────────────────
  const [wcBalances, setWcBalances] = useState([]);
  const [bankOptions, setBankOptions] = useState([]);
  const [wcCollections, setWcCollections] = useState([]);
  const [wcPayables, setWcPayables] = useState([]);
  const [wcStatutory, setWcStatutory] = useState([]);
  const [wcForecast, setWcForecast] = useState([]);
  const [wcForecastLoading, setWcForecastLoading] = useState(false);
  const [wcForecastError, setWcForecastError] = useState(null);
  const [wcSelectedBank, setWcSelectedBank] = useState(null);
  const [dAdvances, setDAdvances] = useState([]);

  // ── small UI state ────────────────────────────────────────────────────────
  const [hrTab, setHrTab] = useState("birthdays");
  const [b1Dept, setB1Dept] = useState("");
  const [b1Month, setB1Month] = useState("");
  const [b1Sort, toggleB1Sort] = useSortState("mk", "desc");
  const [b2Sort, toggleB2Sort] = useSortState("mk", "desc");
  const [b9Sort, toggleB9Sort] = useSortState("profit", "desc");

  // ── derived basics ────────────────────────────────────────────────────────
  const fy = useMemo(() => fyRange(fyStartYear), [fyStartYear]);
  const pfy = useMemo(() => fyRange(fyStartYear - 1), [fyStartYear]);
  const a24 = useMemo(() => last24Range(), []);
  const pStart = customStart || fy.start;
  const pEnd = customEnd || fy.end;
  const effectiveDeptId = isAdmin ? deptId : userDeptId;
  const canSeeOps = Boolean(opsDeptId) && (isAdmin || userDeptId === opsDeptId);

  // ── auth ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data: { user }, error: authErr } = await supabase.auth.getUser();
        if (authErr) throw authErr;
        if (!user) throw new Error("Not logged in");
        const { data: roleData, error: roleErr } = await supabase.rpc("get_user_dept_and_role", { p_email: user.email });
        if (roleErr) throw roleErr;
        const info = roleData?.[0];
        const role = info?.role ?? "employee";
        if (cancelled) return;
        setIsAdmin(info?.is_admin ?? false);
        setUserDeptId(info?.dept_id ?? null);
        setUserDeptName(info?.dept_name ?? null);
        if (role === "employee" || role === "intern") {
          setAccessDenied(true);
          setAuthResolved(true);
          return;
        }
        const { data: depts } = await supabase.from("departments_master").select("id, dept_name").order("dept_name");
        if (cancelled) return;
        setAllDepts(depts || []);
        setOpsDeptId((depts || []).find((d) => d.dept_name === "Operations")?.id ?? null);
        setAuthResolved(true);
      } catch (e) {
        console.error("AUTH ERROR:", e);
        if (!cancelled) { setAuthError(e?.message || String(e)); setAuthResolved(true); }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // ── forecast loader (separate: it is the slow RPC, retries once) ─────────
  const loadForecast = useCallback(async (bankId, isStale) => {
    setWcForecastLoading(true);
    setWcForecastError(null);
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const { data, error } = await supabase.rpc("get_working_capital_weekly_forecast", { p_bank_id: bankId || null });
      if (isStale()) return;
      if (!error) {
        setWcForecast(Array.isArray(data) ? data : []);
        setWcForecastLoading(false);
        return;
      }
      lastErr = error.message;
      await new Promise((r) => setTimeout(r, 1500));
      if (isStale()) return;
    }
    setWcForecast([]);
    setWcForecastError(lastErr || "Forecast failed to load");
    setWcForecastLoading(false);
  }, []);

  // ── TAB A loader ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!authResolved || accessDenied || activeTab !== "A") return;
    const key = `${effectiveDeptId}|${a24.start}|${a24.end}|${nonce}`;
    if (loadedRef.current.A === key) return;
    loadedRef.current.A = key;
    const seq = ++seqRef.current.A;
    setTab("A", { loading: true, errors: [] });
    (async () => {
      const errs = [];
      try {
        const base = { p_start: a24.start, p_end: a24.end, p_dept_id: effectiveDeptId };
        const [prof, man, crev, bal, col] = await Promise.all([
          rpc("get_dept_report_profit", base, errs),
          rpc("get_dept_report_manpower", base, errs),
          rpc("get_analytics_client_revenue", { ...base, p_limit: 1000 }, errs),
          rpc("get_working_capital_bank_balances", { p_bank_id: null }, errs),
          rpc("get_working_capital_collections", { p_bank_id: null }, errs),
        ]);
        if (seq !== seqRef.current.A) return;
        setAProfit(prof); setAManpower(man); setAClientRev(crev);
        setWcBalances(bal); setBankOptions(bal); setWcCollections(col);
        setTab("A", { loading: false, loaded: true, errors: errs });
      } catch (e) {
        if (seq !== seqRef.current.A) return;
        loadedRef.current.A = null;
        setTab("A", { loading: false, errors: [e?.message || String(e)] });
      }
    })();
  }, [authResolved, accessDenied, activeTab, effectiveDeptId, a24.start, a24.end, nonce, setTab]);

  // ── TAB B loader ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!authResolved || accessDenied || activeTab !== "B") return;
    const key = `${effectiveDeptId}|${pStart}|${pEnd}|${fyStartYear}|${opsDeptId}|${canSeeOps}|${nonce}`;
    if (loadedRef.current.B === key) return;
    loadedRef.current.B = key;
    const seq = ++seqRef.current.B;
    setTab("B", { loading: true, errors: [] });
    (async () => {
      const errs = [];
      try {
        const period = { p_start: pStart, p_end: pEnd, p_dept_id: effectiveDeptId };
        const fyP = { p_start: fy.start, p_end: fy.end, p_dept_id: effectiveDeptId, p_limit: 1000 };
        const pfyP = { p_start: pfy.start, p_end: pfy.end, p_dept_id: effectiveDeptId, p_limit: 1000 };
        const customPeriod = Boolean(customStart || customEnd);
        const calls = [
          rpc("get_dept_report_profit", period, errs),
          rpc("get_dept_report_client_profit", { ...period, p_limit: 1000 }, errs),
          rpc("get_analytics_client_revenue", fyP, errs),
          rpc("get_analytics_client_revenue", pfyP, errs),
          rpc("get_working_capital_collections", { p_bank_id: null }, errs),
          customPeriod
            ? rpc("get_analytics_client_revenue", { ...period, p_limit: 1000 }, errs)
            : Promise.resolve(null),
          canSeeOps
            ? rpc("get_analytics_client_revenue", { p_start: fy.start, p_end: fy.end, p_dept_id: opsDeptId, p_limit: 1000 }, errs)
            : Promise.resolve([]),
          canSeeOps
            ? rpc("get_analytics_client_revenue", { p_start: pfy.start, p_end: pfy.end, p_dept_id: opsDeptId, p_limit: 1000 }, errs)
            : Promise.resolve([]),
        ];
        const [prof, cprof, fyAll, pfyAll, col, periodRev, fyOps, pfyOps] = await Promise.all(calls);

        // client headcount (OS only) from the new read-only view
        let hc = [];
        if (canSeeOps) {
          const { data, error } = await supabase
            .from("dept_report_client_headcount_view")
            .select("pl_month, client_id, client_name, headcount")
            .eq("department_id", opsDeptId)
            .gte("pl_month", pfy.start)
            .lte("pl_month", fy.end);
          if (error) errs.push(`dept_report_client_headcount_view: ${error.message}`);
          else hc = data || [];
        }
        if (seq !== seqRef.current.B) return;
        setBProfit(prof); setBClientProfit(cprof);
        setBFyAll(fyAll); setBPfyAll(pfyAll);
        setBPeriodRev(periodRev || fyAll);
        setBFyOps(fyOps); setBPfyOps(pfyOps); setBHeadcount(hc);
        setWcCollections(col);
        setTab("B", { loading: false, loaded: true, errors: errs });
      } catch (e) {
        if (seq !== seqRef.current.B) return;
        loadedRef.current.B = null;
        setTab("B", { loading: false, errors: [e?.message || String(e)] });
      }
    })();
  }, [authResolved, accessDenied, activeTab, effectiveDeptId, pStart, pEnd, fyStartYear, opsDeptId, canSeeOps, customStart, customEnd, nonce, fy.start, fy.end, pfy.start, pfy.end, setTab]);

  // ── TAB C loader ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!authResolved || accessDenied || activeTab !== "C") return;
    const key = `${effectiveDeptId}|${pStart}|${pEnd}|${nonce}`;
    if (loadedRef.current.C === key) return;
    loadedRef.current.C = key;
    const seq = ++seqRef.current.C;
    setTab("C", { loading: true, errors: [] });
    (async () => {
      const errs = [];
      try {
        const base = { p_start: pStart, p_end: pEnd, p_dept_id: effectiveDeptId };
        const [prof, sal, nonSal, man, attr, rat, bday, anniv] = await Promise.all([
          rpc("get_dept_report_profit", base, errs),
          rpc("get_dept_report_salary", base, errs),
          rpc("get_dept_report_non_salary", base, errs),
          rpc("get_dept_report_manpower", base, errs),
          rpc("get_dept_report_attrition", base, errs),
          rpc("get_dept_report_ratios", base, errs),
          rpc("get_dept_report_birthdays", { p_dept_id: effectiveDeptId, p_days_ahead: 30 }, errs),
          rpc("get_dept_report_anniversaries", { p_dept_id: effectiveDeptId, p_days_ahead: 30 }, errs),
        ]);
        if (seq !== seqRef.current.C) return;
        setCProfit(prof); setCSalary(sal); setCNonSalary(nonSal); setCManpower(man);
        setCAttrition(attr); setCRatios(rat); setCBirthdays(bday); setCAnniv(anniv);
        setTab("C", { loading: false, loaded: true, errors: errs });
      } catch (e) {
        if (seq !== seqRef.current.C) return;
        loadedRef.current.C = null;
        setTab("C", { loading: false, errors: [e?.message || String(e)] });
      }
    })();
  }, [authResolved, accessDenied, activeTab, effectiveDeptId, pStart, pEnd, nonce, setTab]);

  // ── TAB D loader ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!authResolved || accessDenied || activeTab !== "D") return;
    const key = `${pStart}|${pEnd}|${wcSelectedBank}|${nonce}`;
    if (loadedRef.current.D === key) return;
    loadedRef.current.D = key;
    const seq = ++seqRef.current.D;
    const isStale = () => seq !== seqRef.current.D;
    setTab("D", { loading: true, errors: [] });
    (async () => {
      const errs = [];
      try {
        const bank = { p_bank_id: wcSelectedBank || null };
        const [bal, col, pay, stat, adv] = await Promise.all([
          rpc("get_working_capital_bank_balances", bank, errs),
          rpc("get_working_capital_collections", bank, errs),
          rpc("get_working_capital_os_payables", bank, errs),
          rpc("get_working_capital_statutory", bank, errs),
          rpc("get_dept_report_client_advance", { p_start: pStart, p_end: pEnd }, errs),
        ]);
        if (isStale()) return;
        setWcBalances(bal);
        if (!wcSelectedBank) setBankOptions(bal);
        setWcCollections(col); setWcPayables(pay); setWcStatutory(stat); setDAdvances(adv);
        setTab("D", { loading: false, loaded: true, errors: errs });
        loadForecast(wcSelectedBank, isStale); // slow RPC runs on its own, after the rest
      } catch (e) {
        if (isStale()) return;
        loadedRef.current.D = null;
        setTab("D", { loading: false, errors: [e?.message || String(e)] });
      }
    })();
  }, [authResolved, accessDenied, activeTab, pStart, pEnd, wcSelectedBank, nonce, setTab, loadForecast]);

  // ═══════════════════════════════════════════════════════════════════════════
  // TAB A — derived data (last 24 months)
  // ═══════════════════════════════════════════════════════════════════════════
  const aMonthly = useMemo(() => {
    const m = new Map();
    aProfit.forEach((r) => {
      const key = monthKeyOf(r);
      if (!key) return;
      if (!m.has(key)) {
        m.set(key, { key, label: fmtMonthKey(key), revenue: 0, fee: 0, expense: 0, preTds: 0, postTds: 0, actual: 0, tds: 0, opsFee: 0, recFee: 0, restFee: 0 });
      }
      const e = m.get(key);
      const fee = num(r.verto_fee_earned);
      e.revenue += num(r.total_invoice);
      e.fee += fee;
      e.expense += num(r.monthly_expense);
      e.preTds += num(r.profit_pre_tds);
      e.postTds += num(r.profit_post_tds);
      e.actual += num(r.actual_profit);
      e.tds += num(r.tds);
      const g = deptGroup(r.dept_name);
      if (g === "ops") e.opsFee += fee; else if (g === "rec") e.recFee += fee; else e.restFee += fee;
    });
    return [...m.values()].sort((a, b) => a.key.localeCompare(b.key));
  }, [aProfit]);

  const aTotals = useMemo(() => {
    const s = (k) => aMonthly.reduce((t, m) => t + m[k], 0);
    return {
      revenue: s("revenue"), fee: s("fee"), expense: s("expense"),
      preTds: s("preTds"), postTds: s("postTds"), actual: s("actual"),
      opsFee: s("opsFee"), recFee: s("recFee"), restFee: s("restFee"),
      feeToRev: safeDivPct(s("fee"), s("revenue")),
    };
  }, [aMonthly]);

  const aHead = useMemo(() => {
    const m = new Map();
    aManpower.forEach((r) => {
      const key = monthKeyOf(r);
      if (!key) return;
      if (!m.has(key)) m.set(key, { key, internal: 0, external: 0 });
      m.get(key).internal += num(r.internal_headcount);
      m.get(key).external += num(r.external_headcount);
    });
    const rows = [...m.values()].sort((a, b) => a.key.localeCompare(b.key));
    const last = rows[rows.length - 1];
    return { internal: last?.internal || 0, external: last?.external || 0, monthLabel: last ? fmtMonthKey(last.key) : "" };
  }, [aManpower]);

  const wcFunds = useMemo(() => wcBalances.reduce((s, b) => s + num(b.current_balance), 0), [wcBalances]);

  const aGrowth = useMemo(() => {
    const last = aMonthly[aMonthly.length - 1];
    const prev = aMonthly[aMonthly.length - 2];
    return {
      last, prev,
      revMoM: prev?.revenue ? safeDivPct(last.revenue - prev.revenue, prev.revenue) : 0,
      feeMoM: prev?.fee ? safeDivPct(last.fee - prev.fee, prev.fee) : 0,
    };
  }, [aMonthly]);

  const aDeptComparison = useMemo(() => {
    const keys = [...new Set(aProfit.map(monthKeyOf).filter(Boolean))].sort();
    const lastK = keys[keys.length - 1];
    const prevK = keys[keys.length - 2];
    const m = new Map();
    aProfit.forEach((r) => {
      const d = r.dept_name;
      if (!d) return;
      if (!m.has(d)) m.set(d, { dept: d, revenue: 0, fee: 0, last: 0, prev: 0 });
      const e = m.get(d);
      e.revenue += num(r.total_invoice);
      e.fee += num(r.verto_fee_earned);
      const k = monthKeyOf(r);
      if (k === lastK) e.last += num(r.total_invoice);
      if (k === prevK) e.prev += num(r.total_invoice);
    });
    return [...m.values()]
      .map((e) => ({ ...e, feeToRev: safeDivPct(e.fee, e.revenue), growth: e.prev ? safeDivPct(e.last - e.prev, e.prev) : 0 }))
      .sort((a, b) => b.revenue - a.revenue);
  }, [aProfit]);

  const aOutstanding = useMemo(() => {
    const buckets = { "0-30": 0, "31-60": 0, "61-90": 0, "90+": 0 };
    const clients = new Map();
    wcCollections.forEach((c) => {
      const amt = num(c.outstanding);
      const days = Math.max(0, num(c.days_overdue));
      if (days <= 30) buckets["0-30"] += amt;
      else if (days <= 60) buckets["31-60"] += amt;
      else if (days <= 90) buckets["61-90"] += amt;
      else buckets["90+"] += amt;
      const key = c.client_name || "Unknown";
      if (!clients.has(key)) clients.set(key, { client: key, invoices: 0, outstanding: 0, age: 0 });
      const e = clients.get(key);
      e.invoices += 1;
      e.outstanding += amt;
      e.age = Math.max(e.age, days);
    });
    const revMap = new Map(aClientRev.map((r) => [r.client_name, r]));
    const rows = [...clients.values()]
      .map((e) => {
        const r = revMap.get(e.client);
        return { ...e, invoiceAmt: r ? num(r.invoice_value) : null, received: r ? num(r.amount_received) : null };
      })
      .sort((a, b) => b.outstanding - a.outstanding);
    const total = rows.reduce((s, r) => s + r.outstanding, 0);
    return {
      buckets, rows, total,
      top: rows.slice(0, TOP_OUTSTANDING_CLIENTS),
      clients: rows.length,
      avg: rows.length ? total / rows.length : 0,
      highest: rows[0] ? { client: rows[0].client, amt: rows[0].outstanding } : { client: "", amt: 0 },
    };
  }, [wcCollections, aClientRev]);

  const aForecasts = useMemo(() => {
    if (aMonthly.length < 2) return null;
    const last = aMonthly[aMonthly.length - 1];
    const prev = aMonthly[aMonthly.length - 2];
    const mk = (cur, pv) => {
      const t = pv ? (cur - pv) / Math.abs(pv) : 0;
      return { current: cur, nextMonth: cur * (1 + t), nextQuarter: cur * Math.pow(1 + t, 3) };
    };
    return { revenue: mk(last.revenue, prev.revenue), fee: mk(last.fee, prev.fee), profit: mk(last.preTds, prev.preTds) };
  }, [aMonthly]);

  const aGrowthInsights = useMemo(() => {
    const out = [];
    if (aMonthly.length >= 2) {
      const last = aMonthly[aMonthly.length - 1];
      const prev = aMonthly[aMonthly.length - 2];
      const rc = safeDivPct(last.revenue - prev.revenue, prev.revenue);
      const fc = safeDivPct(last.fee - prev.fee, prev.fee);
      out.push(`Revenue ${rc >= 0 ? "increased" : "decreased"} by ${Math.abs(rc).toFixed(1)}% compared to the previous month.`);
      out.push(`Fee ${fc >= 0 ? "increased" : "decreased"} by ${Math.abs(fc).toFixed(1)}% compared to the previous month.`);
      const top = [...aClientRev].sort((a, b) => num(b.verto_fee) - num(a.verto_fee)).slice(0, 3);
      if (top.length) out.push(`Largest fee contributors (24 months): ${top.map((c) => c.client_name).join(", ")}.`);
      let streak = 0;
      for (let i = aMonthly.length - 1; i > 0; i--) {
        if (aMonthly[i].revenue > aMonthly[i - 1].revenue) streak++; else break;
      }
      if (streak >= 2) out.push(`Revenue trend has been positive for ${streak} consecutive months.`);
    }
    return out;
  }, [aMonthly, aClientRev]);

  const aInsights = useMemo(() => {
    const out = [];
    if (aMonthly.length >= 2) {
      const last = aMonthly[aMonthly.length - 1];
      const prev = aMonthly[aMonthly.length - 2];
      const rc = safeDivPct(last.revenue - prev.revenue, prev.revenue);
      out.push(`Revenue ${rc >= 0 ? "increased" : "decreased"} ${Math.abs(rc).toFixed(1)}% MoM (${prev.label} → ${last.label}).`);
      const mLast = safeDivPct(last.preTds, last.fee);
      const mPrev = safeDivPct(prev.preTds, prev.fee);
      out.push(`Profit margin (pre-TDS / fee) moved from ${mPrev.toFixed(1)}% to ${mLast.toFixed(1)}%.`);
    }
    if (aOutstanding.total > 0) out.push(`Outstanding collection of ${fmt(aOutstanding.total)} across ${aOutstanding.clients} clients.`);
    if (wcFunds) out.push(`Funds in bank stand at ${fmt(wcFunds)}.`);
    if (aTotals.expense) out.push(`Total expense over the last 24 months is ${fmt(aTotals.expense)} (${pctText(safeDivPct(aTotals.expense, aTotals.fee))} of fee earned).`);
    return out;
  }, [aMonthly, aOutstanding, wcFunds, aTotals]);

  // ═══════════════════════════════════════════════════════════════════════════
  // TAB B — derived data (selected FY / custom range)
  // ═══════════════════════════════════════════════════════════════════════════
  const b1All = useMemo(
    () => bProfit.map((r) => {
      const mk = monthKeyOf(r);
      return {
        ...r, mk, monthLabel: fmtMonthKey(mk),
        invoice: num(r.total_invoice), fee: num(r.verto_fee_earned), tds: num(r.tds),
        expense: num(r.monthly_expense), pre: num(r.profit_pre_tds), post: num(r.profit_post_tds),
        actual: num(r.actual_profit), margin: num(r.margin_pct), pending: num(r.money_not_received),
      };
    }),
    [bProfit]
  );
  const b1DeptOptions = useMemo(() => [...new Set(b1All.map((r) => r.dept_name).filter(Boolean))].sort(), [b1All]);
  const b1MonthOptions = useMemo(() => [...new Set(b1All.map((r) => r.mk).filter(Boolean))].sort().reverse(), [b1All]);
  const b1Rows = useMemo(
    () => applySort(b1All.filter((r) => (!b1Dept || r.dept_name === b1Dept) && (!b1Month || r.mk === b1Month)), b1Sort),
    [b1All, b1Dept, b1Month, b1Sort]
  );

  const b2Rows = useMemo(
    () => applySort(
      bClientProfit.map((r) => {
        const mk = monthKeyOf(r);
        return {
          ...r, mk, monthLabel: fmtMonthKey(mk), client: r.client_name, dept: r.dept_name,
          invoice: num(r.total_invoice), fee: num(r.verto_fee_earned), tds: num(r.tds),
          expense: num(r.total_expense), pre: num(r.profit_pre_tds), post: num(r.profit_post_tds),
          pending: num(r.money_not_received),
        };
      }),
      b2Sort
    ),
    [bClientProfit, b2Sort]
  );

  const b3Groups = useMemo(() => {
    const g = new Map();
    bPeriodRev.forEach((r) => {
      const k = clientGroupKey(r.client_name);
      if (!g.has(k)) g.set(k, { key: k, clients: [], invoices: 0, invoiceValue: 0, fee: 0, tds: 0 });
      const e = g.get(k);
      e.clients.push(r.client_name);
      e.invoices += num(r.invoice_count);
      e.invoiceValue += num(r.invoice_value);
      e.fee += num(r.verto_fee);
      e.tds += num(r.tds);
    });
    return [...g.values()]
      .map((e) => ({ ...e, displayName: e.clients.length === 1 ? e.clients[0] : `${String(e.clients[0]).split(" ")[0]} (${e.clients.length} entities)` }))
      .sort((a, b) => b.fee - a.fee);
  }, [bPeriodRev]);

  const b4 = useMemo(() => {
    const byMonth = new Map();
    const tot = { ops: 0, rec: 0, rest: 0, invoiced: 0 };
    b1All.forEach((r) => {
      const g = deptGroup(r.dept_name);
      tot[g] += r.pending;
      tot.invoiced += r.invoice;
      if (!byMonth.has(r.mk)) byMonth.set(r.mk, { mk: r.mk, label: r.monthLabel, ops: 0, rec: 0, rest: 0 });
      byMonth.get(r.mk)[g] += r.pending;
    });
    const rows = [...byMonth.values()]
      .sort((a, b) => b.mk.localeCompare(a.mk))
      .map((r) => ({ ...r, total: r.ops + r.rec + r.rest }));
    return { rows, tot: { ...tot, total: tot.ops + tot.rec + tot.rest } };
  }, [b1All]);

  const b5 = useMemo(() => {
    const rows = b2Rows.filter((r) => r.pending > 0).sort((a, b) => b.pending - a.pending);
    const total = rows.reduce((s, r) => s + r.pending, 0);
    return { rows, total, clients: new Set(rows.map((r) => r.client)).size, top: rows[0] };
  }, [b2Rows]);

  const hcMap = useMemo(() => {
    const m = {};
    bHeadcount.forEach((r) => {
      const key = String(r.pl_month).slice(0, 10);
      const which = key >= fy.start && key <= fy.end ? "fy" : key >= pfy.start && key <= pfy.end ? "pfy" : null;
      if (!which) return;
      if (!m[r.client_id]) m[r.client_id] = {};
      if (!m[r.client_id][which] || key > m[r.client_id][which].key) m[r.client_id][which] = { key, hc: num(r.headcount) };
    });
    return m;
  }, [bHeadcount, fy, pfy]);

  const b7 = useMemo(() => {
    const pfyMap = new Map(bPfyOps.map((r) => [r.client_id, r]));
    const totalFy = bFyOps.reduce((s, r) => s + num(r.invoice_value), 0);
    const rows = [...bFyOps]
      .sort((a, b) => num(b.invoice_value) - num(a.invoice_value))
      .slice(0, TOP_OS_REVENUE_CLIENTS)
      .map((r) => {
        const p = pfyMap.get(r.client_id);
        const h = hcMap[r.client_id] || {};
        return {
          client: r.client_name,
          fyRevenue: num(r.invoice_value), fyFee: num(r.verto_fee), fyHc: h.fy ? h.fy.hc : null,
          pfyRevenue: p ? num(p.invoice_value) : 0, pfyFee: p ? num(p.verto_fee) : 0, pfyHc: h.pfy ? h.pfy.hc : null,
          contribution: safeDivPct(r.invoice_value, totalFy),
        };
      });
    return { rows, totalFy };
  }, [bFyOps, bPfyOps, hcMap]);

  const b8 = useMemo(() => {
    const pfyMap = new Map(bPfyAll.map((r) => [r.client_id, r]));
    const totalFee = bFyAll.reduce((s, r) => s + num(r.verto_fee), 0);
    return [...bFyAll]
      .sort((a, b) => num(b.verto_fee) - num(a.verto_fee))
      .slice(0, TOP_FEE_CLIENTS)
      .map((r) => {
        const p = pfyMap.get(r.client_id);
        const pf = p ? num(p.verto_fee) : 0;
        return {
          client: r.client_name,
          fyFee: num(r.verto_fee), fyRevenue: num(r.invoice_value),
          contribution: safeDivPct(r.verto_fee, totalFee),
          pfyFee: pf, pfyRevenue: p ? num(p.invoice_value) : 0,
          growth: pf ? safeDivPct(num(r.verto_fee) - pf, pf) : null,
        };
      });
  }, [bFyAll, bPfyAll]);

  const b9Rows = useMemo(() => {
    const m = new Map();
    bClientProfit.filter((r) => r.dept_name === "Operations").forEach((r) => {
      const k = r.client_name;
      if (!m.has(k)) m.set(k, { client: k, invoice: 0, fee: 0, tds: 0, expense: 0, profit: 0, post: 0 });
      const e = m.get(k);
      e.invoice += num(r.total_invoice);
      e.fee += num(r.verto_fee_earned);
      e.tds += num(r.tds);
      e.expense += num(r.total_expense);
      e.profit += num(r.profit_pre_tds);
      e.post += num(r.profit_post_tds);
    });
    return applySort([...m.values()].map((e) => ({ ...e, margin: safeDivPct(e.profit, e.fee) })), b9Sort);
  }, [bClientProfit, b9Sort]);

  // ═══════════════════════════════════════════════════════════════════════════
  // TAB C — derived data (Internal)
  // ═══════════════════════════════════════════════════════════════════════════
  const cTotals = useMemo(() => {
    const s = (k) => cProfit.reduce((t, r) => t + num(r[k]), 0);
    return { revenue: s("total_invoice"), fee: s("verto_fee_earned"), preTds: s("profit_pre_tds") };
  }, [cProfit]);

  const cManSorted = useMemo(() => {
    const m = new Map();
    cManpower.forEach((r) => {
      const key = monthKeyOf(r);
      if (!key) return;
      if (!m.has(key)) m.set(key, { key, label: fmtMonthKey(key), internal: 0, external: 0 });
      m.get(key).internal += num(r.internal_headcount);
      m.get(key).external += num(r.external_headcount);
    });
    return [...m.values()].sort((a, b) => a.key.localeCompare(b.key)).map((r, i, arr) => {
      const p = arr[i - 1];
      return {
        ...r,
        intMoM: p?.internal ? safeDivPct(r.internal - p.internal, p.internal) : null,
        extMoM: p?.external ? safeDivPct(r.external - p.external, p.external) : null,
      };
    });
  }, [cManpower]);

  const cHead = useMemo(() => {
    const last = cManSorted[cManSorted.length - 1];
    const internal = last?.internal || 0;
    const external = last?.external || 0;
    const total = internal + external;
    return {
      internal, external, total,
      intMoM: last?.intMoM ?? 0, extMoM: last?.extMoM ?? 0,
      ratio: external ? internal / external : 0,
      revPerEmp: total ? cTotals.revenue / total : 0,
      feePerEmp: total ? cTotals.fee / total : 0,
      profitPerEmp: total ? cTotals.preTds / total : 0,
    };
  }, [cManSorted, cTotals]);

  const cSalaryByMonth = useMemo(() => {
    const m = new Map();
    cSalary.forEach((r) => {
      const key = monthKeyOf(r);
      if (!key) return;
      if (!m.has(key)) m.set(key, { key, label: fmtMonthKey(key), fixed: 0, variable: 0, reimb: 0, total: 0 });
      const e = m.get(key);
      const v = num(r.net_payment);
      e.total += v;
      if (r.pay_head === "Fixed Salary") e.fixed += v;
      if (r.pay_head === "Variable Salary" || r.pay_head === "Incentive") e.variable += v;
      if (r.pay_head === "Reimbursement") e.reimb += v;
    });
    return [...m.values()].sort((a, b) => a.key.localeCompare(b.key));
  }, [cSalary]);

  const cSalaryDonut = useMemo(() => {
    const t = cSalaryByMonth.reduce((a, r) => ({ fixed: a.fixed + r.fixed, variable: a.variable + r.variable, reimb: a.reimb + r.reimb }), { fixed: 0, variable: 0, reimb: 0 });
    return [
      { name: "Fixed Salary", value: t.fixed, color: P.steel },
      { name: "Variable/Incentive", value: t.variable, color: P.amber },
      { name: "Reimbursement", value: t.reimb, color: P.clay },
    ].filter((d) => d.value > 0);
  }, [cSalaryByMonth]);

  const cNonSal = useMemo(() => {
    const heads = [...new Set(cNonSalary.map((r) => r.pay_head).filter(Boolean))].sort();
    const byMonth = new Map();
    const cats = new Map();
    cNonSalary.forEach((r) => {
      const key = monthKeyOf(r);
      if (!key) return;
      if (!byMonth.has(key)) byMonth.set(key, { key, label: fmtMonthKey(key), total: 0 });
      const e = byMonth.get(key);
      const v = num(r.total_amount);
      e[r.pay_head] = (e[r.pay_head] || 0) + v;
      e.total += v;
      cats.set(r.pay_head || "Miscellaneous", (cats.get(r.pay_head || "Miscellaneous") || 0) + v);
    });
    const rows = [...byMonth.values()].sort((a, b) => a.key.localeCompare(b.key));
    return {
      heads, rows,
      grand: rows.reduce((s, r) => s + r.total, 0),
      categories: [...cats.entries()].map(([head, amount]) => ({ head, amount })).sort((a, b) => b.amount - a.amount),
    };
  }, [cNonSalary]);

  const cHr = useMemo(() => {
    const active = cAttrition.reduce((s, r) => s + num(r.total_active), 0);
    const inactive = cAttrition.reduce((s, r) => s + num(r.total_inactive), 0);
    const avgTenure = cAttrition.length ? cAttrition.reduce((s, r) => s + num(r.avg_tenure_months), 0) / cAttrition.length : 0;
    const weightedAge = cAttrition.reduce((s, r) => s + num(r.avg_age_years) * num(r.total_active), 0);
    return {
      active, inactive, total: active + inactive, avgTenure,
      avgAge: active ? weightedAge / active : 0,
      week: cBirthdays.filter((b) => num(b.days_until) <= 7).length + cAnniv.filter((a) => num(a.days_until) <= 7).length,
    };
  }, [cAttrition, cBirthdays, cAnniv]);

  const cAgeDist = useMemo(() => {
    const buckets = [
      { name: "18-25", min: 18, max: 25, value: 0 }, { name: "26-30", min: 26, max: 30, value: 0 },
      { name: "31-35", min: 31, max: 35, value: 0 }, { name: "36-40", min: 36, max: 40, value: 0 },
      { name: "40+", min: 41, max: 100, value: 0 },
    ];
    cAttrition.forEach((r) => {
      const age = num(r.avg_age_years); const cnt = num(r.total_active);
      if (age > 0 && cnt > 0) (buckets.find((b) => age >= b.min && age <= b.max) || buckets[buckets.length - 1]).value += cnt;
    });
    return buckets.filter((b) => b.value > 0);
  }, [cAttrition]);

  const cTenureDist = useMemo(() => {
    const buckets = [
      { name: "0-1 Year", min: 0, max: 12, value: 0, color: P.teal }, { name: "1-3 Years", min: 12, max: 36, value: 0, color: P.sky },
      { name: "3-5 Years", min: 36, max: 60, value: 0, color: P.amber }, { name: "5+ Years", min: 60, max: 9999, value: 0, color: P.clay },
    ];
    cAttrition.forEach((r) => {
      const t = num(r.avg_tenure_months); const cnt = num(r.total_active);
      if (t > 0 && cnt > 0) (buckets.find((b) => t >= b.min && t < b.max) || buckets[buckets.length - 1]).value += cnt;
    });
    return buckets.filter((b) => b.value > 0);
  }, [cAttrition]);

  const cRatioRows = useMemo(() => {
    const revDepts = ["Operations", "Recruitment", "Temporary", "Projects"];
    const profByDept = {};
    cProfit.forEach((r) => { profByDept[r.dept_name] = (profByDept[r.dept_name] || 0) + num(r.profit_pre_tds); });
    return cRatios.filter((r) => revDepts.includes(r.dept_name)).map((r) => {
      const hc = num(r.internal_headcount) + num(r.external_headcount);
      return {
        dept: r.dept_name,
        feeToRev: num(r.fee_to_revenue), deptSalToFee: num(r.dept_salary_to_dept_fee), intTeamToFee: num(r.internal_team_to_fee),
        varToFixed: num(r.variable_to_fixed), reimbToFixed: num(r.reimbursement_to_fixed), salToIntExp: num(r.salary_to_internal_exp),
        intCostPerHead: num(r.internal_cost_per_head), revPerExtHead: num(r.revenue_per_ext_head), mgmtCostRatio: num(r.mgmt_cost_ratio),
        profitToRev: safeDivPct(profByDept[r.dept_name], r.total_revenue),
        revPerEmp: hc ? num(r.total_revenue) / hc : 0,
        feePerEmp: hc ? num(r.total_fee) / hc : 0,
        profitPerEmp: hc ? (profByDept[r.dept_name] || 0) / hc : 0,
        _raw: r,
      };
    });
  }, [cRatios, cProfit]);

  const cMgmt = useMemo(() => {
    const first = cRatios[0] || {};
    const bd = cRatios.find((r) => r.dept_name === "Business Development" || r.dept_name === "BD");
    const totalMgmt = num(first.total_mgmt_cost);
    const totalEmp = num(first.total_emp_cost);
    return { totalMgmt, totalEmp, ratio: safeDivPct(totalMgmt, totalEmp), bdCost: num(bd?.total_internal_salary) };
  }, [cRatios]);

  const cDeptCosts = useMemo(
    () => cRatios
      .filter((r) => r.dept_name)
      .map((r) => ({ dept: r.dept_name, cost: num(r.total_internal_salary) + num(r.total_external_cost) + num(r.total_non_salary) }))
      .sort((a, b) => b.cost - a.cost)
      .slice(0, 10),
    [cRatios]
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // TAB D — derived data (Finance)
  // ═══════════════════════════════════════════════════════════════════════════
  const wcSummary = useMemo(() => {
    const totalCash = wcBalances.reduce((s, b) => s + num(b.current_balance), 0);
    const totalCollections = wcCollections.reduce((s, c) => s + num(c.outstanding), 0);
    const totalPayables = wcPayables.reduce((s, p) => s + num(p.os_amt_difference), 0);
    const totalStatutory = wcStatutory.reduce((s, x) => s + num(x.pending_due), 0);
    const overdueCol = wcCollections.filter((c) => c.is_overdue);
    const overdueOS = wcPayables.filter((p) => p.is_overdue);
    const overdueStat = wcStatutory.filter((s) => s.is_overdue);
    return {
      totalCash, totalCollections, totalPayables, totalStatutory,
      projectedWC: totalCash + totalCollections - totalPayables - totalStatutory,
      overdueColItems: overdueCol, overdueOSItems: overdueOS, overdueStatItems: overdueStat,
      overdueColAmt: overdueCol.reduce((s, c) => s + num(c.outstanding), 0),
      overdueOSAmt: overdueOS.reduce((s, p) => s + num(p.os_amt_difference), 0),
      overdueStatAmt: overdueStat.reduce((s, x) => s + num(x.pending_due), 0),
    };
  }, [wcBalances, wcCollections, wcPayables, wcStatutory]);

  const wcHealth = useMemo(() => {
    const nwc = wcSummary.projectedWC;
    if (nwc < 0) return { status: "Critical", color: "text-rose-600", bg: "bg-rose-50 border-rose-200", nwc };
    if (nwc < wcSummary.totalCash * 0.2) return { status: "Warning", color: "text-amber-600", bg: "bg-amber-50 border-amber-200", nwc };
    return { status: "Healthy", color: "text-emerald-600", bg: "bg-emerald-50 border-emerald-200", nwc };
  }, [wcSummary]);

  const forecastRows = useMemo(
    () => wcForecast.filter((w) => w.week_offset >= 0 || w.week_offset < -5),
    [wcForecast]
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // EXPORT (active tab)
  // ═══════════════════════════════════════════════════════════════════════════
  const exportExcel = () => {
    const wb = XLSX.utils.book_new();
    let rows = [];
    let sheet = "Report";
    if (activeTab === "A") {
      sheet = "Revenue by Month";
      rows = [...aMonthly].reverse().map((m) => ({
        Month: m.label, "Total Revenue": m.revenue, "Total Fee": m.fee, "Total Expense": m.expense,
        "Profit (Pre-TDS)": m.preTds, "Ops Fee": m.opsFee, "Rec Fee": m.recFee, "Rest Fee": m.restFee,
      }));
    } else if (activeTab === "B") {
      sheet = "Department P&L";
      rows = b1Rows.map((r) => ({
        Month: r.monthLabel, Department: r.dept_name, Invoice: r.invoice, "Fee Earned": r.fee, TDS: r.tds,
        Expense: r.expense, "Profit Pre-TDS": r.pre, "Profit Post-TDS": r.post, "Actual Profit": r.actual, "Margin %": r.margin,
      }));
    }
    if (!rows.length) return;
    const ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = Object.keys(rows[0]).map(() => ({ wch: 18 }));
    XLSX.utils.book_append_sheet(wb, ws, sheet);
    XLSX.writeFile(wb, `DeptReports_${activeTab}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };
  const canExport = (activeTab === "A" && aMonthly.length > 0) || (activeTab === "B" && b1Rows.length > 0);

  // ═══════════════════════════════════════════════════════════════════════════
  // EARLY STATES (all hooks are above this line)
  // ═══════════════════════════════════════════════════════════════════════════
  if (!authResolved) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-slate-600 to-slate-800 flex items-center justify-center animate-pulse">
            <BarChart2 className="w-5 h-5 text-white" />
          </div>
          <p className="text-sm text-slate-400 font-medium">Checking access…</p>
        </div>
      </div>
    );
  }
  if (authError) {
    return (
      <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl p-4">
        <div className="font-bold text-sm flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> Error</div>
        <div className="text-xs mt-2">{authError}</div>
      </div>
    );
  }
  if (accessDenied) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center gap-4 bg-gray-50/60">
        <div className="w-16 h-16 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center">
          <AlertTriangle className="w-8 h-8 text-rose-400" />
        </div>
        <div>
          <h2 className="text-base font-bold text-gray-800">Access Restricted</h2>
          <p className="text-sm text-gray-500 mt-1">
            This page is only available to <span className="font-semibold text-gray-700">Admins</span> and{" "}
            <span className="font-semibold text-gray-700">Managers</span>.
          </p>
          <p className="text-xs text-gray-400 mt-1">Contact your administrator to request access.</p>
        </div>
      </div>
    );
  }

  const ts = tabState[activeTab] || {};
  const ttStyle = { fontSize: 11, borderRadius: 10, border: "1px solid #e2e8f0", boxShadow: "0 4px 12px rgba(0,0,0,0.06)" };
  const legendFmt = (v) => <span style={{ color: "#64748b" }}>{v}</span>;
  const tooltipMoney = (v, name) => [fmt(v), name];

  // ═══════════════════════════════════════════════════════════════════════════
  // TAB A — MANAGEMENT (last 24 months)
  // ═══════════════════════════════════════════════════════════════════════════
  const renderTabA = () => (
    <>
      {/* A1(a) */}
      <SH icon={Briefcase} title="A1 · Verto P&L Overview" color={P.steel} count="Last 24 months" />
      <div className="grid grid-cols-2 xl:grid-cols-5 gap-3">
        <KpiCard label="Total Expense" value={fmt(aTotals.expense)} sub="Non-billable costs · 24 months" icon={CreditCard} color={P.clay} />
        <KpiCard label="Fee / Revenue %" value={pctText(aTotals.feeToRev)} sub="Verto fee ÷ invoice value" icon={Wallet} color={P.sky} />
        <KpiCard label="Internal Manpower" value={fmtCount(aHead.internal)} sub={aHead.monthLabel ? `As of ${aHead.monthLabel}` : "Active employees"} icon={Users} color={P.slate} />
        <KpiCard label="OS Manpower" value={fmtCount(aHead.external)} sub={aHead.monthLabel ? `As of ${aHead.monthLabel}` : "OS payout employees"} icon={Users} color={P.clay} />
        <KpiCard label="Funds in Bank" value={fmt(wcFunds)} sub={`${wcBalances.length} bank accounts · live`} icon={Landmark} color={P.steel} highlight />
      </div>

      {/* A1(b) */}
      <SH icon={TrendingUp} title="A1 · Revenue & Fee Growth" color={P.teal} />
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <KpiCard label="Revenue Growth % (MoM)" value={pctText(aGrowth.revMoM)} sub="latest vs previous month" icon={TrendingUp} color={P.steel} trend={aGrowth.revMoM} />
        <KpiCard label="Fee Growth % (MoM)" value={pctText(aGrowth.feeMoM)} sub="latest vs previous month" icon={TrendingUp} color={P.trend} trend={aGrowth.feeMoM} />
        <KpiCard label="Revenue (Latest Month)" value={fmt(aGrowth.last?.revenue)} sub={aGrowth.last?.label || "—"} icon={FileText} color={P.steel} />
        <KpiCard label="Fee (Latest Month)" value={fmt(aGrowth.last?.fee)} sub={aGrowth.last?.label || "—"} icon={Wallet} color={P.trend} />
      </div>

      <ChartCard title="Monthly Revenue vs Fee" subtitle="Last 24 months — Revenue (blue) vs Verto Fee (teal)">
        {aMonthly.length === 0 ? <Empty msg="No revenue data" /> : (
          <Chart height={260}>
            <BarChart data={aMonthly} margin={{ top: 5, right: 10, left: 0, bottom: 5 }} barCategoryGap="30%">
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} />
              <YAxis tickFormatter={axisMoney} tick={{ fontSize: 9, fill: "#94a3b8" }} tickLine={false} axisLine={false} width={60} />
              <Tooltip formatter={tooltipMoney} contentStyle={ttStyle} />
              <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} formatter={legendFmt} />
              <Bar dataKey="revenue" name="Revenue" fill={P.steel} radius={[4, 4, 0, 0]} maxBarSize={32} />
              <Bar dataKey="fee" name="Verto Fee" fill={P.teal} radius={[4, 4, 0, 0]} maxBarSize={32} />
            </BarChart>
          </Chart>
        )}
      </ChartCard>

      {!effectiveDeptId && aDeptComparison.length > 1 && (
        <ChartCard title="Department Comparison" subtitle="24 months · Revenue · Fee · Fee/Revenue % · Latest-month growth %">
          <div className="overflow-auto" style={{ maxHeight: 320 }}>
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white border-b border-slate-100 z-10">
                <tr><Th label="Department" /><Th label="Revenue" align="right" /><Th label="Fee" align="right" /><Th label="Fee/Revenue %" align="right" /><Th label="Growth %" align="right" /></tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {aDeptComparison.map((d) => (
                  <tr key={d.dept} className="hover:bg-slate-50/50">
                    <td className="py-2 pr-3 font-semibold text-slate-800">{d.dept}</td>
                    <td className="py-2 pr-3 text-right tabular-nums font-semibold text-slate-700">{fmt(d.revenue)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums font-semibold text-slate-700">{fmt(d.fee)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums"><span className={`font-bold ${d.feeToRev >= 50 ? "text-emerald-600" : d.feeToRev >= 30 ? "text-amber-600" : "text-rose-600"}`}>{pctText(d.feeToRev)}</span></td>
                    <td className="py-2 pr-3 text-right tabular-nums"><span className={`font-bold ${d.growth >= 0 ? "text-emerald-600" : "text-rose-500"}`}>{d.growth >= 0 ? "↑" : "↓"}{Math.abs(d.growth).toFixed(1)}%</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ChartCard>
      )}

      {/* A2 */}
      <SH icon={TrendingUp} title="A2 · Profit P&L" color={P.emerald} count="Last 24 months" />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <KpiCard label="Profit Pre-TDS" value={fmt(aTotals.preTds)} sub="Fee − Expenses" icon={TrendingUp} color={P.teal} trend={aTotals.preTds >= 0 ? 1 : -1} />
        <KpiCard label="Profit Post-TDS" value={fmt(aTotals.postTds)} sub="Pre-TDS − TDS" icon={TrendingUp} color={P.emerald} trend={aTotals.postTds >= 0 ? 1 : -1} />
        <KpiCard label="Actual Cash Profit" value={fmt(aTotals.actual)} sub="Based on amount received" icon={CheckCircle} color={P.sky} trend={aTotals.actual >= 0 ? 1 : -1} />
      </div>

      {/* A3 */}
      <SH icon={FileText} title="A3 · Revenue Details by Month" color={P.steel} count={`${aMonthly.length} months`} />
      <ChartCard title="Monthly Summary" subtitle="Latest month on top · Profit = Profit Pre-TDS · Rest Fee = all departments other than Ops and Rec">
        {aMonthly.length === 0 ? <Empty /> : (
          <div className="overflow-auto" style={{ maxHeight: 460 }}>
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white border-b border-slate-100 z-10">
                <tr>
                  <Th label="Month" /><Th label="Total Revenue" align="right" /><Th label="Total Fee" align="right" />
                  <Th label="Total Expense" align="right" /><Th label="Profit" align="right" />
                  <Th label="Ops Fee" align="right" /><Th label="Rec Fee" align="right" /><Th label="Rest Fee" align="right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {[...aMonthly].reverse().map((m) => (
                  <tr key={m.key} className="hover:bg-slate-50/50">
                    <td className="py-2 pr-3 font-semibold text-slate-700">{m.label}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-700">{fmt(m.revenue)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums font-semibold text-slate-800">{fmt(m.fee)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-amber-600">{fmt(m.expense)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums"><span className={`font-bold ${m.preTds >= 0 ? "text-emerald-600" : "text-rose-600"}`}>{fmt(m.preTds)}</span></td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-600">{fmt(m.opsFee)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-600">{fmt(m.recFee)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-600">{fmt(m.restFee)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-slate-200 bg-slate-50/60 sticky bottom-0">
                <tr className="font-bold text-slate-800">
                  <td className="py-2 pr-3">Total</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{fmt(aTotals.revenue)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{fmt(aTotals.fee)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums text-amber-600">{fmt(aTotals.expense)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{fmt(aTotals.preTds)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{fmt(aTotals.opsFee)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{fmt(aTotals.recFee)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{fmt(aTotals.restFee)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </ChartCard>

      {/* A4 */}
      <SH icon={Activity} title="A4 · Profit Trend" color={P.emerald} />
      {aMonthly.length > 0 ? (
        <ChartCard title="Profit Trend" subtitle="Pre-TDS (teal) · Post-TDS (blue) · Actual Cash Profit (dashed)">
          <Chart height={260}>
            <LineChart data={aMonthly} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} />
              <YAxis tickFormatter={axisMoney} tick={{ fontSize: 9, fill: "#94a3b8" }} tickLine={false} axisLine={false} width={65} />
              <ReferenceLine y={0} stroke="#e2e8f0" strokeWidth={1.5} />
              <Tooltip formatter={tooltipMoney} contentStyle={ttStyle} />
              <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} formatter={legendFmt} />
              <Line type="monotone" dataKey="preTds" name="Profit Pre-TDS" stroke={P.teal} strokeWidth={2.5} dot={{ r: 3, fill: P.teal, stroke: "#fff", strokeWidth: 2 }} activeDot={{ r: 6 }} />
              <Line type="monotone" dataKey="postTds" name="Profit Post-TDS" stroke={P.sky} strokeWidth={2} dot={{ r: 3, fill: P.sky, stroke: "#fff", strokeWidth: 2 }} activeDot={{ r: 5 }} />
              <Line type="monotone" dataKey="actual" name="Actual Cash Profit" stroke={P.steel} strokeWidth={2} strokeDasharray="5 3" dot={{ r: 3, fill: P.steel, stroke: "#fff", strokeWidth: 2 }} activeDot={{ r: 5 }} />
            </LineChart>
          </Chart>
          {aGrowth.last && (
            <div className="flex items-center gap-6 mt-3 pt-3 border-t border-slate-100">
              <div className="text-center"><p className="text-[10px] text-slate-400">{aGrowth.last.label} Pre-TDS</p><p className={`text-sm font-bold ${aGrowth.last.preTds >= 0 ? "text-emerald-600" : "text-rose-600"}`}>{fmt(aGrowth.last.preTds)}</p></div>
              <div className="text-center"><p className="text-[10px] text-slate-400">Post-TDS</p><p className={`text-sm font-bold ${aGrowth.last.postTds >= 0 ? "text-sky-600" : "text-rose-600"}`}>{fmt(aGrowth.last.postTds)}</p></div>
              <div className="text-center"><p className="text-[10px] text-slate-400">Actual Cash</p><p className={`text-sm font-bold ${aGrowth.last.actual >= 0 ? "text-sky-700" : "text-rose-600"}`}>{fmt(aGrowth.last.actual)}</p></div>
            </div>
          )}
        </ChartCard>
      ) : <ChartCard title="Profit Trend"><Empty /></ChartCard>}

      {/* A5 */}
      <SH icon={AlertTriangle} title="A5 · Outstanding Collection" color={P.brick} />
      {wcCollections.length === 0 ? (
        <ChartCard title="Outstanding Collection"><Empty msg="No outstanding collections" /></ChartCard>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <KpiCard label="Total Outstanding" value={fmt(aOutstanding.total)} sub="Across all clients" icon={AlertTriangle} color={P.brick} alert />
          <KpiCard label="Clients Outstanding" value={String(aOutstanding.clients)} sub="With pending amounts" icon={Users} color={P.amber} />
          <KpiCard label="Average Outstanding" value={fmt(aOutstanding.avg)} sub="Per client" icon={Wallet} color={P.slate} />
          <KpiCard label="Highest Outstanding" value={fmt(aOutstanding.highest.amt)} sub={aOutstanding.highest.client || "—"} icon={Flag} color={P.plum} />
        </div>
      )}

      {/* A6 */}
      <SH icon={Activity} title="A6 · Outstanding Aging" color={P.brick} />
      {Object.values(aOutstanding.buckets).some((v) => v > 0) ? (
        <ChartCard title="Outstanding Aging" subtitle="0-30 · 31-60 · 61-90 · 90+ days overdue (not-yet-due invoices sit in 0-30)">
          <Chart height={230}>
            <BarChart data={[
              { bucket: "0-30 Days", amount: aOutstanding.buckets["0-30"] },
              { bucket: "31-60 Days", amount: aOutstanding.buckets["31-60"] },
              { bucket: "61-90 Days", amount: aOutstanding.buckets["61-90"] },
              { bucket: "90+ Days", amount: aOutstanding.buckets["90+"] },
            ]} margin={{ top: 5, right: 10, left: 0, bottom: 5 }} barCategoryGap="20%">
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="bucket" tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} />
              <YAxis tickFormatter={axisMoney} tick={{ fontSize: 9, fill: "#94a3b8" }} tickLine={false} axisLine={false} width={55} />
              <Tooltip formatter={(v) => [fmt(v), "Outstanding"]} contentStyle={ttStyle} />
              <Bar dataKey="amount" name="Outstanding" fill={P.brick} radius={[4, 4, 0, 0]} maxBarSize={44} />
            </BarChart>
          </Chart>
        </ChartCard>
      ) : <ChartCard title="Outstanding Aging"><Empty msg="Nothing outstanding" /></ChartCard>}

      {/* A7 */}
      <SH icon={Users} title="A7 · Top Outstanding Clients" color={P.brick} count={`Top ${TOP_OUTSTANDING_CLIENTS}`} />
      <ChartCard title="Top Outstanding Clients" subtitle="Invoice amount & received are 24-month totals · outstanding & age are live">
        {aOutstanding.top.length === 0 ? <Empty /> : (
          <div className="overflow-auto" style={{ maxHeight: 340 }}>
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white border-b border-slate-100 z-10">
                <tr><Th label="Client" /><Th label="Invoices" align="right" /><Th label="Invoice Amount" align="right" /><Th label="Received" align="right" /><Th label="Outstanding" align="right" /><Th label="Age (Days)" align="right" /></tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {aOutstanding.top.map((c) => (
                  <tr key={c.client} className="hover:bg-rose-50/30">
                    <td className="py-2 pr-3 font-medium text-slate-800 max-w-[220px] truncate">{c.client}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-500">{c.invoices}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-600">{c.invoiceAmt == null ? "—" : fmt(c.invoiceAmt)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-emerald-600 font-semibold">{c.received == null ? "—" : fmt(c.received)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums font-bold text-rose-600">{fmt(c.outstanding)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums"><span className={`font-bold ${c.age > 90 ? "text-rose-600" : c.age > 60 ? "text-amber-600" : "text-emerald-600"}`}>{c.age}d</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ChartCard>

      {/* A8 */}
      <SH icon={TrendingUp} title="A8 · Trends & Future Projection" color={P.steel} />
      {aForecasts ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { title: "Revenue Forecast", f: aForecasts.revenue },
            { title: "Fee Forecast", f: aForecasts.fee },
            { title: "Profit Pre-TDS Forecast", f: aForecasts.profit },
          ].map(({ title, f }) => (
            <ChartCard key={title} title={title} subtitle="Based on latest month-on-month trend">
              <div className="space-y-3">
                <div className="flex items-center justify-between py-2 border-b border-slate-50"><span className="text-xs text-slate-500">Latest Month</span><span className="text-sm font-bold text-slate-800">{fmt(f.current)}</span></div>
                <div className="flex items-center justify-between py-2 border-b border-slate-50"><span className="text-xs text-slate-500">Next Month</span><span className="text-sm font-bold text-emerald-600">{fmt(f.nextMonth)}</span></div>
                <div className="flex items-center justify-between py-2"><span className="text-xs text-slate-500">Next Quarter</span><span className="text-sm font-bold text-sky-600">{fmt(f.nextQuarter)}</span></div>
              </div>
            </ChartCard>
          ))}
        </div>
      ) : <ChartCard title="Forecast"><Empty msg="Need at least 2 months of data" /></ChartCard>}

      {aGrowthInsights.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
          <div className="flex items-center gap-2 mb-3"><Lightbulb className="w-4 h-4 text-amber-500" /><h3 className="text-sm font-bold text-slate-800">Growth Insights</h3></div>
          <div className="space-y-2">
            {aGrowthInsights.map((t, i) => (
              <div key={i} className="flex items-start gap-2 text-xs"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 flex-shrink-0" /><span className="text-slate-600">{t}</span></div>
            ))}
          </div>
        </div>
      )}

      {/* Management insights (carried over from the old page) */}
      {aInsights.length > 0 && (
        <>
          <SH icon={Lightbulb} title="Management Insights" color={P.amber} count={`${aInsights.length}`} />
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-2">
            {aInsights.map((t, i) => (
              <div key={i} className="flex items-start gap-3 text-xs p-2 rounded-lg hover:bg-slate-50/50">
                <div className="w-6 h-6 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0 mt-0.5"><span className="text-[10px] font-bold text-amber-600">{i + 1}</span></div>
                <span className="text-slate-600 leading-relaxed pt-0.5">{t}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // TAB B — DEPT / CLIENT
  // ═══════════════════════════════════════════════════════════════════════════
  const renderTabB = () => (
    <>
      {/* B1 */}
      <SH icon={Building2} title="B1 · Department-wise P&L" color={P.emerald} count={`${b1Rows.length} rows`} />
      <ChartCard
        title="Department-wise P&L"
        subtitle="Latest month on top · click a column header to sort"
        right={
          <>
            <select value={b1Dept} onChange={(e) => setB1Dept(e.target.value)}
              className="border border-slate-200 bg-white rounded-lg px-2 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-200">
              <option value="">All departments</option>
              {b1DeptOptions.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <select value={b1Month} onChange={(e) => setB1Month(e.target.value)}
              className="border border-slate-200 bg-white rounded-lg px-2 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-200">
              <option value="">All months</option>
              {b1MonthOptions.map((m) => <option key={m} value={m}>{fmtMonthKey(m)}</option>)}
            </select>
            {(b1Dept || b1Month) && (
              <button onClick={() => { setB1Dept(""); setB1Month(""); }} className="text-xs text-slate-400 hover:text-slate-700 flex items-center gap-1"><X className="w-3 h-3" />Clear</button>
            )}
          </>
        }
      >
        {b1Rows.length === 0 ? <Empty /> : (
          <div className="overflow-auto" style={{ maxHeight: 480 }}>
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white border-b border-slate-100 z-10">
                <tr>
                  <SortTh label="Month" k="mk" sort={b1Sort} onSort={toggleB1Sort} />
                  <SortTh label="Dept" k="dept_name" sort={b1Sort} onSort={toggleB1Sort} />
                  <SortTh label="Invoice" k="invoice" sort={b1Sort} onSort={toggleB1Sort} align="right" />
                  <SortTh label="Fee Earned" k="fee" sort={b1Sort} onSort={toggleB1Sort} align="right" />
                  <SortTh label="TDS" k="tds" sort={b1Sort} onSort={toggleB1Sort} align="right" />
                  <SortTh label="Expense" k="expense" sort={b1Sort} onSort={toggleB1Sort} align="right" />
                  <SortTh label="Profit Pre-TDS" k="pre" sort={b1Sort} onSort={toggleB1Sort} align="right" />
                  <SortTh label="Profit Post-TDS" k="post" sort={b1Sort} onSort={toggleB1Sort} align="right" />
                  <SortTh label="Actual Profit" k="actual" sort={b1Sort} onSort={toggleB1Sort} align="right" />
                  <SortTh label="Margin%" k="margin" sort={b1Sort} onSort={toggleB1Sort} align="right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {b1Rows.map((r, i) => (
                  <tr key={`${r.mk}-${r.dept_name}-${i}`} className="hover:bg-slate-50/50">
                    <td className="py-2 pr-3 text-slate-500">{r.monthLabel}</td>
                    <td className="py-2 pr-3 font-semibold text-slate-800">{r.dept_name}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-600">{fmt(r.invoice)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums font-semibold text-slate-700">{fmt(r.fee)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-rose-500">{fmt(r.tds)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-amber-600">{fmt(r.expense)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums"><span className={r.pre >= 0 ? "text-emerald-600 font-bold" : "text-rose-600 font-bold"}>{fmt(r.pre)}</span></td>
                    <td className="py-2 pr-3 text-right tabular-nums"><span className={r.post >= 0 ? "text-emerald-600 font-semibold" : "text-rose-500 font-semibold"}>{fmt(r.post)}</span></td>
                    <td className="py-2 pr-3 text-right tabular-nums"><span className={r.actual >= 0 ? "text-sky-600 font-semibold" : "text-slate-400"}>{fmt(r.actual)}</span></td>
                    <td className="py-2 pr-3 text-right tabular-nums"><span className={`font-bold ${r.margin >= 30 ? "text-emerald-600" : r.margin >= 0 ? "text-amber-600" : "text-rose-600"}`}>{pctText(r.margin)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ChartCard>

      {/* B2 */}
      <SH icon={Users} title="B2 · Client P&L" color={P.sky} count={`${b2Rows.length} rows`} />
      <ChartCard title="Client P&L" subtitle="Fee earned, expenses and profit per client per month · latest month on top">
        {b2Rows.length === 0 ? <Empty /> : (
          <div className="overflow-auto" style={{ maxHeight: 440 }}>
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white border-b border-slate-100 z-10">
                <tr>
                  <SortTh label="Client" k="client" sort={b2Sort} onSort={toggleB2Sort} />
                  <SortTh label="Dept" k="dept" sort={b2Sort} onSort={toggleB2Sort} />
                  <SortTh label="Month" k="mk" sort={b2Sort} onSort={toggleB2Sort} />
                  <SortTh label="Invoice" k="invoice" sort={b2Sort} onSort={toggleB2Sort} align="right" />
                  <SortTh label="Fee Earned" k="fee" sort={b2Sort} onSort={toggleB2Sort} align="right" />
                  <SortTh label="TDS" k="tds" sort={b2Sort} onSort={toggleB2Sort} align="right" />
                  <SortTh label="Expense" k="expense" sort={b2Sort} onSort={toggleB2Sort} align="right" />
                  <SortTh label="Profit Pre-TDS" k="pre" sort={b2Sort} onSort={toggleB2Sort} align="right" />
                  <SortTh label="Profit Post-TDS" k="post" sort={b2Sort} onSort={toggleB2Sort} align="right" />
                  <SortTh label="Pending" k="pending" sort={b2Sort} onSort={toggleB2Sort} align="right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {b2Rows.map((r, i) => (
                  <tr key={`${r.client}-${r.mk}-${r.dept}-${i}`} className="hover:bg-slate-50/50">
                    <td className="py-2 pr-3 font-medium text-slate-800 max-w-[180px] truncate">{r.client}</td>
                    <td className="py-2 pr-3 text-slate-500">{r.dept}</td>
                    <td className="py-2 pr-3 text-slate-400">{r.monthLabel}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-600">{fmt(r.invoice)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums font-semibold text-slate-700">{fmt(r.fee)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-rose-500">{r.tds > 0 ? fmt(r.tds) : "—"}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-amber-600">{fmt(r.expense)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums"><span className={r.pre >= 0 ? "text-emerald-600 font-bold" : "text-rose-600 font-bold"}>{fmt(r.pre)}</span></td>
                    <td className="py-2 pr-3 text-right tabular-nums"><span className={r.post >= 0 ? "text-emerald-600 font-semibold" : "text-rose-500 font-semibold"}>{fmt(r.post)}</span></td>
                    <td className="py-2 pr-3 text-right tabular-nums"><span className={r.pending > 0 ? "text-rose-500 font-semibold" : "text-slate-300"}>{r.pending > 0 ? fmt(r.pending) : "—"}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ChartCard>

      {/* B3 */}
      <SH icon={FileText} title="B3 · Client P&L Breakdown (Client Groups)" color={P.sky} count={`${b3Groups.length} groups`} />
      {b3Groups.length > 0 && (
        <ChartCard title="Top Client Groups by Fee" subtitle="Verto fee per group — clients sharing the same first word are merged">
          <Chart height={Math.min(b3Groups.slice(0, 10).length * 36 + 30, 360)}>
            <BarChart data={b3Groups.slice(0, 10)} layout="vertical" margin={{ top: 0, right: 20, left: 10, bottom: 0 }} barCategoryGap="20%">
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
              <XAxis type="number" tickFormatter={axisMoney} tick={{ fontSize: 9, fill: "#94a3b8" }} tickLine={false} axisLine={false} />
              <YAxis type="category" dataKey="displayName" width={130} tick={{ fontSize: 10, fill: "#475569", fontWeight: 600 }} tickLine={false} axisLine={false} />
              <Tooltip formatter={tooltipMoney} contentStyle={ttStyle} />
              <Bar dataKey="fee" name="Verto Fee" fill={P.steel} radius={[0, 4, 4, 0]} maxBarSize={18} />
            </BarChart>
          </Chart>
        </ChartCard>
      )}
      <ChartCard title="Client Groups" subtitle="Invoices · Invoice value · Verto fee · TDS">
        {b3Groups.length === 0 ? <Empty msg="No client revenue data" /> : (
          <div className="overflow-auto" style={{ maxHeight: 420 }}>
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white border-b border-slate-100 z-10">
                <tr><Th label="Client Group" /><Th label="Invoices" align="right" /><Th label="Invoice Value" align="right" /><Th label="Verto Fee" align="right" /><Th label="TDS" align="right" /></tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {b3Groups.map((g) => (
                  <tr key={g.key} className="hover:bg-slate-50/50">
                    <td className="py-2 pr-3 font-medium text-slate-800">
                      {g.displayName}
                      {g.clients.length > 1 && <div className="text-[9px] text-slate-400 mt-0.5">{g.clients.join(" · ")}</div>}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-500">{g.invoices}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-600">{fmt(g.invoiceValue)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums font-semibold text-slate-800">{fmt(g.fee)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-rose-500">{g.tds > 0 ? fmt(g.tds) : "—"}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-slate-200 bg-slate-50/60 sticky bottom-0">
                <tr className="font-bold text-slate-800">
                  <td className="py-2 pr-3">Total</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{b3Groups.reduce((s, g) => s + g.invoices, 0)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{fmt(b3Groups.reduce((s, g) => s + g.invoiceValue, 0))}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{fmt(b3Groups.reduce((s, g) => s + g.fee, 0))}</td>
                  <td className="py-2 pr-3 text-right tabular-nums text-rose-500">{fmt(b3Groups.reduce((s, g) => s + g.tds, 0))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </ChartCard>

      {/* B4 */}
      <SH icon={AlertTriangle} title="B4 · Invoices Raised but Payment Pending" color={P.brick} />
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <KpiCard label="Ops Pending" value={fmt(b4.tot.ops)} sub="Operations" icon={AlertTriangle} color={P.steel} />
        <KpiCard label="Rec Pending" value={fmt(b4.tot.rec)} sub="Recruitment" icon={AlertTriangle} color={P.amber} />
        <KpiCard label="Others Pending" value={fmt(b4.tot.rest)} sub="Temporary, Projects & rest" icon={AlertTriangle} color={P.plum} />
        <KpiCard label="Total Pending" value={fmt(b4.tot.total)} sub={`${pctText(safeDivPct(b4.tot.total, b4.tot.invoiced))} of ${fmt(b4.tot.invoiced)} invoiced`} icon={AlertTriangle} color={P.brick} alert />
      </div>
      <ChartCard title="Pending by Invoice Month" subtitle="Invoices raised in the month whose money has not yet come in · latest month on top">
        {b4.rows.length === 0 ? <Empty /> : (
          <div className="overflow-auto" style={{ maxHeight: 320 }}>
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white border-b border-slate-100 z-10">
                <tr><Th label="Month" /><Th label="Ops" align="right" /><Th label="Rec" align="right" /><Th label="Others" align="right" /><Th label="Total" align="right" /></tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {b4.rows.map((r) => (
                  <tr key={r.mk} className="hover:bg-rose-50/30">
                    <td className="py-2 pr-3 font-semibold text-slate-700">{r.label}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-600">{r.ops > 0 ? fmt(r.ops) : "—"}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-600">{r.rec > 0 ? fmt(r.rec) : "—"}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-600">{r.rest > 0 ? fmt(r.rest) : "—"}</td>
                    <td className="py-2 pr-3 text-right tabular-nums font-bold text-rose-600">{r.total > 0 ? fmt(r.total) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ChartCard>

      {/* B5 */}
      <SH icon={Users} title="B5 · Client-wise Unreceived Amount" color={P.brick} count={`${b5.rows.length} rows`} />
      {b5.rows.length === 0 ? (
        <ChartCard title="Client-wise Unreceived Amounts"><Empty msg="Nothing pending in this period" /></ChartCard>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <KpiCard label="Total Unreceived Amount" value={fmt(b5.total)} sub="Invoiced but not collected" icon={AlertTriangle} color={P.brick} />
            <KpiCard label="Clients with Pending Receipt" value={String(b5.clients)} sub="from current filter" icon={Users} color={P.amber} />
            <KpiCard label="Largest Single Pending" value={fmt(b5.top?.pending)} sub={b5.top?.client || "—"} icon={FileText} color={P.slate} />
          </div>
          <ChartCard title="Client-wise Unreceived Amounts" subtitle="Sorted by amount pending">
            <div className="overflow-auto" style={{ maxHeight: 320 }}>
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-white border-b border-slate-100 z-10">
                  <tr><Th label="Client" /><Th label="Department" /><Th label="Month" /><Th label="Fee Earned" align="right" /><Th label="Not Received" align="right" /></tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {b5.rows.map((r, i) => (
                    <tr key={`${r.client}-${r.mk}-${i}`} className="hover:bg-rose-50/30">
                      <td className="py-2 pr-3 font-medium text-slate-800 max-w-[200px] truncate">{r.client}</td>
                      <td className="py-2 pr-3 text-slate-500">{r.dept}</td>
                      <td className="py-2 pr-3 text-slate-400">{r.monthLabel}</td>
                      <td className="py-2 pr-3 text-right tabular-nums font-semibold text-slate-700">{fmt(r.fee)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums font-bold text-rose-600">{fmt(r.pending)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ChartCard>
        </>
      )}

      {/* B6 */}
      <SH icon={FileText} title="B6 · Outstanding Invoices" color={P.teal} count={`${wcCollections.length} invoices`} />
      {wcCollections.some((c) => c.is_overdue) && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl p-3 flex items-center gap-3">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <p className="text-xs font-semibold">
            {wcCollections.filter((c) => c.is_overdue).length} overdue invoices totalling{" "}
            {fmt(wcCollections.filter((c) => c.is_overdue).reduce((s, c) => s + num(c.outstanding), 0))}
          </p>
        </div>
      )}
      <ChartCard title="Outstanding Invoices" subtitle="Expected collections with overdue status">
        {wcCollections.length === 0 ? <Empty msg="No outstanding collections" /> : (
          <div className="overflow-auto" style={{ maxHeight: 360 }}>
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white border-b border-slate-100 z-10">
                <tr><Th label="Invoice" /><Th label="Client" /><Th label="Bank" /><Th label="Expected Date" /><Th label="Outstanding" align="right" /><Th label="Overdue Days" align="right" /><Th label="Status" align="right" /></tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {wcCollections.map((c, i) => (
                  <tr key={`${c.invoice_number}-${i}`} className="hover:bg-slate-50/50">
                    <td className="py-2 pr-3 font-mono text-slate-500">{c.invoice_number}</td>
                    <td className="py-2 pr-3 font-medium text-slate-800 max-w-[170px] truncate">{c.client_name}</td>
                    <td className="py-2 pr-3 text-slate-400 text-[10px]">{c.bank_name}</td>
                    <td className="py-2 pr-3 text-slate-600">{fmtDate(c.expected_collection_date)}</td>
                    <td className="py-2 pr-3 text-right font-bold text-slate-800">{fmt(c.outstanding)}</td>
                    <td className="py-2 pr-3 text-right"><span className={num(c.days_overdue) > 0 ? "text-rose-600 font-bold" : "text-slate-400"}>{num(c.days_overdue) > 0 ? `${c.days_overdue}d` : "—"}</span></td>
                    <td className="py-2 pr-3 text-right"><WcBadge overdue={c.is_overdue} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ChartCard>

      {/* B7 */}
      <SH icon={Building2} title={`B7 · Top ${TOP_OS_REVENUE_CLIENTS} Revenue Clients (OS only)`} color={P.steel} />
      <ChartCard title={`Top ${TOP_OS_REVENUE_CLIENTS} OS Revenue Clients`} subtitle={`${fy.label} vs ${pfy.label} · headcount = OS payout headcount in the latest month of each financial year`}>
        {!canSeeOps ? <Empty msg="OS data is only available to admins and the Operations department" /> : b7.rows.length === 0 ? <Empty msg="No OS revenue in this financial year" /> : (
          <div className="overflow-auto" style={{ maxHeight: 420 }}>
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white border-b border-slate-100 z-10">
                <tr>
                  <th colSpan={2} />
                  <th colSpan={4} className="py-1 text-center text-[10px] font-bold uppercase tracking-wider text-blue-700 bg-blue-50 border-b border-blue-100">{fy.label}</th>
                  <th colSpan={3} className="py-1 text-center text-[10px] font-bold uppercase tracking-wider text-slate-600 bg-slate-50 border-b border-slate-100">{pfy.label}</th>
                </tr>
                <tr>
                  <Th label="#" /><Th label="Client" />
                  <Th label="Revenue" align="right" /><Th label="Fee" align="right" /><Th label="Headcount" align="right" /><Th label="Contribution %" align="right" />
                  <Th label="Revenue" align="right" /><Th label="Fee" align="right" /><Th label="Headcount" align="right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {b7.rows.map((r, i) => (
                  <tr key={r.client} className="hover:bg-slate-50/50">
                    <td className="py-2 pr-3 text-slate-300 font-bold">{i + 1}</td>
                    <td className="py-2 pr-3 font-medium text-slate-800 max-w-[200px] truncate">{r.client}</td>
                    <td className="py-2 pr-3 text-right tabular-nums font-semibold text-slate-700">{fmt(r.fyRevenue)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-600">{fmt(r.fyFee)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-700">{r.fyHc == null ? "—" : fmtCount(r.fyHc)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums"><span className="font-bold text-sky-600">{pctText(r.contribution)}</span></td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-500">{r.pfyRevenue ? fmt(r.pfyRevenue) : "—"}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-500">{r.pfyFee ? fmt(r.pfyFee) : "—"}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-500">{r.pfyHc == null ? "—" : fmtCount(r.pfyHc)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ChartCard>

      {/* B8 */}
      <SH icon={Wallet} title={`B8 · Top ${TOP_FEE_CLIENTS} Fee Clients`} color={P.teal} />
      <ChartCard title={`Top ${TOP_FEE_CLIENTS} Fee Clients`} subtitle={`${fy.label} vs ${pfy.label} · ranked by ${fy.label} fee`}>
        {b8.length === 0 ? <Empty /> : (
          <div className="overflow-auto" style={{ maxHeight: 400 }}>
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white border-b border-slate-100 z-10">
                <tr>
                  <th colSpan={2} />
                  <th colSpan={3} className="py-1 text-center text-[10px] font-bold uppercase tracking-wider text-blue-700 bg-blue-50 border-b border-blue-100">{fy.label}</th>
                  <th colSpan={3} className="py-1 text-center text-[10px] font-bold uppercase tracking-wider text-slate-600 bg-slate-50 border-b border-slate-100">{pfy.label}</th>
                </tr>
                <tr>
                  <Th label="#" /><Th label="Client" />
                  <Th label="Fee" align="right" /><Th label="Revenue" align="right" /><Th label="Contribution %" align="right" />
                  <Th label="Fee" align="right" /><Th label="Revenue" align="right" /><Th label="Fee Growth %" align="right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {b8.map((r, i) => (
                  <tr key={r.client} className="hover:bg-slate-50/50">
                    <td className="py-2 pr-3 text-slate-300 font-bold">{i + 1}</td>
                    <td className="py-2 pr-3 font-medium text-slate-800 max-w-[200px] truncate">{r.client}</td>
                    <td className="py-2 pr-3 text-right tabular-nums font-semibold text-slate-700">{fmt(r.fyFee)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-600">{fmt(r.fyRevenue)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums"><span className="font-bold text-sky-600">{pctText(r.contribution)}</span></td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-500">{r.pfyFee ? fmt(r.pfyFee) : "—"}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-500">{r.pfyRevenue ? fmt(r.pfyRevenue) : "—"}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {r.growth == null ? <span className="text-slate-300">—</span> : <span className={`font-bold ${r.growth >= 0 ? "text-emerald-600" : "text-rose-500"}`}>{r.growth >= 0 ? "↑" : "↓"}{Math.abs(r.growth).toFixed(1)}%</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ChartCard>

      {/* B9 */}
      <SH icon={TrendingUp} title="B9 · Client-wise Profit (OS only)" color={P.emerald} count={canSeeOps ? `${b9Rows.length} clients` : undefined} />
      <ChartCard title="Client-wise Profit — Operations" subtitle="Selected period · click a header to sort · margin = Profit Pre-TDS ÷ Fee">
        {!canSeeOps ? <Empty msg="OS data is only available to admins and the Operations department" /> : b9Rows.length === 0 ? <Empty msg="No Operations client data in this period" /> : (
          <div className="overflow-auto" style={{ maxHeight: 440 }}>
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white border-b border-slate-100 z-10">
                <tr>
                  <SortTh label="Client" k="client" sort={b9Sort} onSort={toggleB9Sort} />
                  <SortTh label="Invoice" k="invoice" sort={b9Sort} onSort={toggleB9Sort} align="right" />
                  <SortTh label="Fee Earned" k="fee" sort={b9Sort} onSort={toggleB9Sort} align="right" />
                  <SortTh label="TDS" k="tds" sort={b9Sort} onSort={toggleB9Sort} align="right" />
                  <SortTh label="Expense" k="expense" sort={b9Sort} onSort={toggleB9Sort} align="right" />
                  <SortTh label="Profit Pre-TDS" k="profit" sort={b9Sort} onSort={toggleB9Sort} align="right" />
                  <SortTh label="Profit Post-TDS" k="post" sort={b9Sort} onSort={toggleB9Sort} align="right" />
                  <SortTh label="Margin %" k="margin" sort={b9Sort} onSort={toggleB9Sort} align="right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {b9Rows.map((r) => (
                  <tr key={r.client} className="hover:bg-slate-50/50">
                    <td className="py-2 pr-3 font-medium text-slate-800 max-w-[200px] truncate">{r.client}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-600">{fmt(r.invoice)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums font-semibold text-slate-700">{fmt(r.fee)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-rose-500">{r.tds > 0 ? fmt(r.tds) : "—"}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-amber-600">{fmt(r.expense)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums"><span className={r.profit >= 0 ? "text-emerald-600 font-bold" : "text-rose-600 font-bold"}>{fmt(r.profit)}</span></td>
                    <td className="py-2 pr-3 text-right tabular-nums"><span className={r.post >= 0 ? "text-emerald-600 font-semibold" : "text-rose-500 font-semibold"}>{fmt(r.post)}</span></td>
                    <td className="py-2 pr-3 text-right tabular-nums"><span className={`font-bold ${r.margin >= 30 ? "text-emerald-600" : r.margin >= 0 ? "text-amber-600" : "text-rose-600"}`}>{pctText(r.margin)}</span></td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-slate-200 bg-slate-50/60 sticky bottom-0">
                <tr className="font-bold text-slate-800">
                  <td className="py-2 pr-3">Total</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{fmt(b9Rows.reduce((s, r) => s + r.invoice, 0))}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{fmt(b9Rows.reduce((s, r) => s + r.fee, 0))}</td>
                  <td className="py-2 pr-3 text-right tabular-nums text-rose-500">{fmt(b9Rows.reduce((s, r) => s + r.tds, 0))}</td>
                  <td className="py-2 pr-3 text-right tabular-nums text-amber-600">{fmt(b9Rows.reduce((s, r) => s + r.expense, 0))}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{fmt(b9Rows.reduce((s, r) => s + r.profit, 0))}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{fmt(b9Rows.reduce((s, r) => s + r.post, 0))}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{pctText(safeDivPct(b9Rows.reduce((s, r) => s + r.profit, 0), b9Rows.reduce((s, r) => s + r.fee, 0)))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </ChartCard>
    </>
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // TAB C — INTERNAL
  // ═══════════════════════════════════════════════════════════════════════════
  const renderTabC = () => (
    <>
      {/* C1 Manpower */}
      <SH icon={Users} title="C1 · Manpower" color={P.plum} />
      <div className="grid grid-cols-2 xl:grid-cols-6 gap-3">
        <KpiCard label="Internal Headcount" value={fmtCount(cHead.internal)} sub="Active employees" icon={Users} color={P.slate} />
        <KpiCard label="External Headcount" value={fmtCount(cHead.external)} sub="OS payout employees" icon={Users} color={P.clay} />
        <KpiCard label="Total Headcount" value={fmtCount(cHead.total)} sub="Internal + External" icon={Users} color={P.plum} />
        <KpiCard label="Internal / External" value={cHead.external ? cHead.ratio.toFixed(4) : "—"} sub="ratio" icon={TrendingUp} color={P.teal} />
        <KpiCard label="Internal Growth (MoM)" value={pctText(cHead.intMoM)} sub="vs previous month" icon={TrendingUp} color={P.teal} trend={cHead.intMoM} />
        <KpiCard label="External Growth (MoM)" value={pctText(cHead.extMoM)} sub="vs previous month" icon={TrendingUp} color={P.clay} trend={cHead.extMoM} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <KpiCard label="Revenue per Employee" value={fmt(cHead.revPerEmp)} sub="Revenue / Total HC" icon={FileText} color={P.steel} />
        <KpiCard label="Fee per Employee" value={fmt(cHead.feePerEmp)} sub="Fee / Total HC" icon={Wallet} color={P.teal} />
        <KpiCard label="Profit per Employee" value={fmt(cHead.profitPerEmp)} sub="Profit pre-TDS / Total HC" icon={TrendingUp} color={P.emerald} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartCard title="Manpower Trend" subtitle="Internal vs External headcount with MoM growth">
          {cManSorted.length === 0 ? <Empty msg="No manpower data" /> : (
            <div className="overflow-auto" style={{ maxHeight: 280 }}>
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-white border-b border-slate-100">
                  <tr><Th label="Month" /><Th label="Internal" align="right" /><Th label="Int MoM" align="right" /><Th label="External" align="right" /><Th label="Ext MoM" align="right" /></tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {[...cManSorted].reverse().map((r) => (
                    <tr key={r.key} className="hover:bg-slate-50/50">
                      <td className="py-2 pr-3 font-semibold text-slate-700">{r.label}</td>
                      <td className="py-2 pr-3 text-right tabular-nums text-slate-700">{fmtCount(r.internal)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{r.intMoM == null ? <span className="text-slate-300">—</span> : <span className={`font-bold text-[11px] ${r.intMoM >= 0 ? "text-emerald-600" : "text-rose-500"}`}>{r.intMoM >= 0 ? "↑" : "↓"}{Math.abs(r.intMoM).toFixed(1)}%</span>}</td>
                      <td className="py-2 pr-3 text-right tabular-nums text-slate-700">{fmtCount(r.external)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{r.extMoM == null ? <span className="text-slate-300">—</span> : <span className={`font-bold text-[11px] ${r.extMoM >= 0 ? "text-emerald-600" : "text-rose-500"}`}>{r.extMoM >= 0 ? "↑" : "↓"}{Math.abs(r.extMoM).toFixed(1)}%</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </ChartCard>
        <ChartCard title="Headcount Trend" subtitle="Internal (left axis) vs External (right axis)">
          {cManSorted.length === 0 ? <Empty /> : (
            <Chart height={240}>
              <LineChart data={cManSorted} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} />
                <YAxis yAxisId="l" tick={{ fontSize: 9, fill: "#94a3b8" }} tickLine={false} axisLine={false} width={40} />
                <YAxis yAxisId="r" orientation="right" tick={{ fontSize: 9, fill: "#94a3b8" }} tickLine={false} axisLine={false} width={50} />
                <Tooltip contentStyle={ttStyle} />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} formatter={legendFmt} />
                <Line yAxisId="l" type="monotone" dataKey="internal" name="Internal" stroke={P.steel} strokeWidth={2} dot={{ r: 3, fill: P.steel, stroke: "#fff", strokeWidth: 2 }} />
                <Line yAxisId="r" type="monotone" dataKey="external" name="External" stroke={P.clay} strokeWidth={2} dot={{ r: 3, fill: P.clay, stroke: "#fff", strokeWidth: 2 }} />
              </LineChart>
            </Chart>
          )}
        </ChartCard>
      </div>

      {/* C2 Salary */}
      <SH icon={CreditCard} title="C2 · Salary Breakdown" color={P.plum} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartCard title="Salary Composition" subtitle="Fixed · Variable · Reimbursement">
          {cSalaryDonut.length === 0 ? <Empty msg="No salary data" /> : (
            <Chart height={220}>
              <PieChart>
                <Pie data={cSalaryDonut} cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={3} dataKey="value"
                  label={({ name, percent }) => `${name.split("/")[0].trim()} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                  {cSalaryDonut.map((e, i) => <Cell key={i} fill={e.color} />)}
                </Pie>
                <Tooltip formatter={(v) => [fmt(v), ""]} contentStyle={ttStyle} />
              </PieChart>
            </Chart>
          )}
        </ChartCard>
        <ChartCard title="Salary by Month" subtitle="Latest month on top">
          {cSalaryByMonth.length === 0 ? <Empty msg="No salary data" /> : (
            <div className="overflow-auto" style={{ maxHeight: 260 }}>
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-white border-b border-slate-100"><tr><Th label="Month" /><Th label="Fixed" align="right" /><Th label="Variable" align="right" /><Th label="Reimb" align="right" /><Th label="Total" align="right" /></tr></thead>
                <tbody className="divide-y divide-slate-50">
                  {[...cSalaryByMonth].reverse().map((r) => (
                    <tr key={r.key} className="hover:bg-slate-50/50">
                      <td className="py-2 pr-3 font-semibold text-slate-700">{r.label}</td>
                      <td className="py-2 pr-3 text-right tabular-nums text-slate-600">{fmt(r.fixed)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums text-slate-600">{fmt(r.variable)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums text-slate-600">{fmt(r.reimb)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums font-bold text-slate-800">{fmt(r.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </ChartCard>
      </div>

      {/* C3 Non-salary */}
      <SH icon={CreditCard} title="C3 · Non-Salary Expenses" color={P.clay} />
      {cNonSal.rows.length === 0 ? (
        <ChartCard title="Non-Salary Expense Breakdown"><Empty msg="No non-salary expense data" /></ChartCard>
      ) : (
        <>
          <ChartCard title="Non-Salary Expense Breakdown" subtitle="By month and expense head">
            <div className="overflow-auto" style={{ maxHeight: 360 }}>
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-white border-b border-slate-100 z-10">
                  <tr><Th label="Month" />{cNonSal.heads.map((h) => <Th key={h} label={h} align="right" />)}<Th label="Total" align="right" /></tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {[...cNonSal.rows].reverse().map((r) => (
                    <tr key={r.key} className="hover:bg-slate-50/50">
                      <td className="py-2 pr-3 font-semibold text-slate-700">{r.label}</td>
                      {cNonSal.heads.map((h) => <td key={h} className="py-2 pr-3 text-right tabular-nums text-slate-600">{r[h] ? fmt(r[h]) : "—"}</td>)}
                      <td className="py-2 pr-3 text-right tabular-nums font-bold text-slate-800">{fmt(r.total)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-slate-200 bg-slate-50/60 sticky bottom-0">
                  <tr className="font-bold text-slate-800">
                    <td className="py-2 pr-3">Grand Total</td>
                    {cNonSal.heads.map((h) => <td key={h} className="py-2 pr-3 text-right tabular-nums">{fmt(cNonSal.rows.reduce((s, r) => s + (r[h] || 0), 0))}</td>)}
                    <td className="py-2 pr-3 text-right tabular-nums">{fmt(cNonSal.grand)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </ChartCard>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ChartCard title="Top Expense Categories" subtitle="By expense head">
              <Chart height={230}>
                <BarChart data={cNonSal.categories.slice(0, 10)} margin={{ top: 5, right: 10, left: 0, bottom: 5 }} barCategoryGap="20%">
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="head" tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} />
                  <YAxis tickFormatter={axisMoney} tick={{ fontSize: 9, fill: "#94a3b8" }} tickLine={false} axisLine={false} width={50} />
                  <Tooltip formatter={(v) => [fmt(v), "Amount"]} contentStyle={ttStyle} />
                  <Bar dataKey="amount" name="Amount" fill={P.clay} radius={[4, 4, 0, 0]} maxBarSize={32} />
                </BarChart>
              </Chart>
            </ChartCard>
            <ChartCard title="Expense Trend" subtitle="Month-wise non-salary expense">
              <Chart height={230}>
                <AreaChart data={cNonSal.rows} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} />
                  <YAxis tickFormatter={axisMoney} tick={{ fontSize: 9, fill: "#94a3b8" }} tickLine={false} axisLine={false} width={50} />
                  <Tooltip formatter={(v) => [fmt(v), "Total Expense"]} contentStyle={ttStyle} />
                  <Area type="monotone" dataKey="total" name="Total Expense" stroke={P.clay} fill={P.clay + "30"} strokeWidth={2} />
                </AreaChart>
              </Chart>
            </ChartCard>
          </div>
        </>
      )}

      {/* C4 Attrition */}
      <SH icon={Users} title="C4 · Attrition" color={P.brick} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {!effectiveDeptId && cAttrition.length > 0 && (
          <ChartCard title="Department Attrition" subtitle="Active · Inactive · Attrition %">
            <div className="overflow-auto" style={{ maxHeight: 300 }}>
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-white border-b border-slate-100"><tr><Th label="Department" /><Th label="Active" align="right" /><Th label="Inactive" align="right" /><Th label="Attrition %" align="right" /></tr></thead>
                <tbody className="divide-y divide-slate-50">
                  {[...cAttrition].map((r) => ({ d: r.department, a: num(r.total_active), i: num(r.total_inactive) }))
                    .map((r) => ({ ...r, rate: safeDivPct(r.i, r.a + r.i) })).sort((x, y) => y.rate - x.rate)
                    .map((r) => (
                      <tr key={r.d} className="hover:bg-slate-50/50">
                        <td className="py-2 pr-3 font-semibold text-slate-800">{r.d}</td>
                        <td className="py-2 pr-3 text-right tabular-nums text-emerald-600 font-semibold">{r.a}</td>
                        <td className="py-2 pr-3 text-right tabular-nums text-rose-500 font-semibold">{r.i}</td>
                        <td className="py-2 pr-3 text-right tabular-nums"><span className={`font-bold ${r.rate > 10 ? "text-rose-600" : r.rate > 5 ? "text-amber-600" : "text-emerald-600"}`}>{pctText(r.rate)}</span></td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </ChartCard>
        )}
        <ChartCard title="Attrition Summary" subtitle="Active (teal) · Inactive (rose) bars · Avg tenure line">
          {cAttrition.length === 0 ? <Empty msg="No attrition data" /> : (
            <Chart height={230}>
              <ComposedChart data={cAttrition.map((r) => ({ dept: r.department, active: num(r.total_active), inactive: num(r.total_inactive), tenure: num(r.avg_tenure_months) }))} margin={{ top: 5, right: 30, left: 0, bottom: 5 }} barCategoryGap="30%">
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="dept" tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} />
                <YAxis yAxisId="left" tick={{ fontSize: 9, fill: "#94a3b8" }} tickLine={false} axisLine={false} width={30} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 9, fill: P.amber }} tickLine={false} axisLine={false} width={35} tickFormatter={(v) => `${v}m`} />
                <Tooltip contentStyle={ttStyle} formatter={(v, name) => [name === "Avg Tenure" ? `${Number(v).toFixed(0)}m` : v, name]} />
                <Legend wrapperStyle={{ fontSize: 10, paddingTop: 6 }} formatter={legendFmt} />
                <Bar yAxisId="left" dataKey="active" name="Active" fill={P.teal} radius={[3, 3, 0, 0]} maxBarSize={28} />
                <Bar yAxisId="left" dataKey="inactive" name="Inactive" fill={P.brick} radius={[3, 3, 0, 0]} maxBarSize={28} />
                <Line yAxisId="right" type="monotone" dataKey="tenure" name="Avg Tenure" stroke={P.amber} strokeWidth={2} dot={{ r: 4, fill: P.amber, stroke: "#fff", strokeWidth: 2 }} />
              </ComposedChart>
            </Chart>
          )}
        </ChartCard>
      </div>

      {/* C5 Age & Tenure */}
      <SH icon={Users} title="C5 · Age & Tenure" color={P.slate} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartCard title="Age Distribution" subtitle="Approximate — based on each department's average age">
          {cAgeDist.length === 0 ? <Empty msg="Age data unavailable" /> : (
            <Chart height={210}>
              <PieChart>
                <Pie data={cAgeDist} cx="50%" cy="50%" innerRadius={40} outerRadius={70} paddingAngle={3} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                  {cAgeDist.map((_, i) => <Cell key={i} fill={[P.steel, P.teal, P.sky, P.amber, P.clay][i % 5]} />)}
                </Pie>
                <Tooltip formatter={(v) => [v, "Count"]} contentStyle={ttStyle} />
              </PieChart>
            </Chart>
          )}
        </ChartCard>
        <ChartCard title="Tenure Distribution" subtitle="Approximate — based on each department's average tenure">
          {cTenureDist.length === 0 ? <Empty msg="Tenure data unavailable" /> : (
            <Chart height={210}>
              <PieChart>
                <Pie data={cTenureDist} cx="50%" cy="50%" innerRadius={40} outerRadius={70} paddingAngle={3} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                  {cTenureDist.map((e, i) => <Cell key={i} fill={e.color} />)}
                </Pie>
                <Tooltip formatter={(v) => [v, "Count"]} contentStyle={ttStyle} />
              </PieChart>
            </Chart>
          )}
        </ChartCard>
      </div>

      {/* C6 HR */}
      <SH icon={Cake} title="C6 · HR Intelligence" color={P.slate} />
      {cHr.week > 0 && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-2xl p-4 flex items-center gap-3">
          <AlertTriangle className="w-4 h-4" />
          <div className="text-xs font-semibold">Upcoming people events this week: <span className="tabular-nums">{cHr.week}</span></div>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
        <KpiCard label="Active Headcount" value={fmtCount(cHr.active)} sub="status = Active" icon={Users} color={P.teal} />
        <KpiCard label="Inactive Headcount" value={fmtCount(cHr.inactive)} sub="status = Inactive" icon={Users} color={P.brick} />
        <KpiCard label="Total Employees" value={fmtCount(cHr.total)} sub="all records" icon={Users} color={P.slate} />
        <KpiCard label="Avg Tenure" value={`${(cHr.avgTenure / 12).toFixed(1)} yrs`} sub="based on DOJ" icon={Calendar} color={P.sky} />
        <KpiCard label="Avg Age of Team" value={cHr.avgAge > 0 ? `${cHr.avgAge.toFixed(1)} yrs` : "—"} sub="across active employees" icon={Users} color={P.amber} />
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-1 border-b border-slate-100 px-5 pt-4">
          {[
            { k: "birthdays", label: "Upcoming Birthdays", Icon: Cake, cnt: cBirthdays.filter((b) => num(b.days_until) <= 7).length },
            { k: "anniversaries", label: "Work Anniversaries", Icon: Calendar, cnt: cAnniv.filter((a) => num(a.days_until) <= 7).length },
          ].map(({ k, label, Icon, cnt }) => (
            <button key={k} onClick={() => setHrTab(k)}
              className={`px-4 py-2 text-xs font-semibold rounded-t-lg transition-all ${hrTab === k ? "bg-slate-100 text-slate-800 border-t-2 border-slate-800" : "text-slate-400 hover:text-slate-600"}`}>
              <div className="flex items-center gap-1.5"><Icon className="w-3.5 h-3.5" />{label}
                {cnt > 0 && <span className="ml-1 px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-600 text-[9px] font-bold">{cnt}</span>}
              </div>
            </button>
          ))}
        </div>
        <div className="p-5">
          {(() => {
            const list = hrTab === "birthdays" ? cBirthdays : cAnniv;
            if (list.length === 0) return <Empty msg={hrTab === "birthdays" ? "No birthdays in next 30 days" : "No anniversaries in next 30 days"} />;
            const render = (arr, cls) => arr.map((x, i) => (
              <div key={`${x.name}-${i}`} className="flex items-center justify-between py-1 border-b border-slate-100">
                <div>
                  <span className="text-xs font-semibold text-slate-700">{x.name}</span>
                  <span className="ml-2 text-[10px] text-slate-400">{hrTab === "birthdays" ? x.designation : `${x.years_completed} yr${x.years_completed !== 1 ? "s" : ""}`}</span>
                </div>
                <div className="text-right">
                  <span className="text-xs font-bold text-slate-700">{fmtDate(hrTab === "birthdays" ? x.birthday_this_year : x.anniversary_date)}</span>
                  <span className={`ml-2 text-[10px] font-semibold ${cls}`}>{x.days_until}d away</span>
                </div>
              </div>
            ));
            const week = list.filter((x) => num(x.days_until) <= 7);
            return (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div>
                  <h4 className="text-xs font-bold text-slate-500 mb-2 uppercase tracking-wider">Next 7 Days</h4>
                  {week.length === 0 ? <p className="text-xs text-slate-300 py-4">None in the next 7 days</p> : render(week, "text-rose-500")}
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-500 mb-2 uppercase tracking-wider">Next 30 Days</h4>
                  {render(list.slice(0, 10), "text-amber-600")}
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* C7 Ratios */}
      <SH icon={Wallet} title="C7 · Cost Ratios by Department" color={P.sky} />
      {cRatioRows.length > 0 ? (
        <ChartCard title="Department Ratios" subtitle="Revenue departments only · Profit/Rev, Rev/Emp, Fee/Emp and Profit/Emp use the profit report for the same period">
          <div className="overflow-auto" style={{ maxHeight: 380 }}>
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white border-b border-slate-100 z-10">
                <tr>
                  <Th label="Department" /><Th label="Fee/Rev%" align="right" /><Th label="Sal/Fee%" align="right" /><Th label="Team/Fee%" align="right" />
                  <Th label="Var/Fixed%" align="right" /><Th label="Reimb/Fixed%" align="right" /><Th label="Sal/Exp%" align="right" />
                  <Th label="Cost/Head" align="right" /><Th label="Rev/Ext" align="right" /><Th label="Mgmt%" align="right" />
                  <Th label="Profit/Rev%" align="right" /><Th label="Rev/Emp" align="right" /><Th label="Fee/Emp" align="right" /><Th label="Profit/Emp" align="right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {cRatioRows.map((r) => (
                  <tr key={r.dept} className="hover:bg-slate-50/50">
                    <td className="py-2.5 pr-3 font-semibold text-slate-800">{r.dept}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums font-semibold text-slate-700">{pctText(r.feeToRev)}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums"><span className={`font-semibold ${r.deptSalToFee > 80 ? "text-rose-600" : r.deptSalToFee > 60 ? "text-amber-600" : "text-emerald-600"}`}>{pctText(r.deptSalToFee)}</span></td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-slate-600">{pctText(r.intTeamToFee)}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-slate-600">{pctText(r.varToFixed)}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-slate-600">{pctText(r.reimbToFixed)}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-slate-600">{pctText(r.salToIntExp)}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-slate-600">{fmt(r.intCostPerHead)}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-slate-600">{fmt(r.revPerExtHead)}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums"><span className={`font-bold ${r.mgmtCostRatio > 20 ? "text-rose-600" : r.mgmtCostRatio > 10 ? "text-amber-600" : "text-slate-500"}`}>{pctText(r.mgmtCostRatio, 2)}</span></td>
                    <td className="py-2.5 pr-3 text-right tabular-nums font-semibold text-emerald-600">{pctText(r.profitToRev)}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-slate-600">{fmt(r.revPerEmp)}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-slate-600">{fmt(r.feePerEmp)}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-slate-600">{fmt(r.profitPerEmp)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ChartCard>
      ) : <ChartCard title="Department Ratios"><Empty /></ChartCard>}

      {cRatioRows.length > 0 && (
        <ChartCard title="Cost Ratio Radar" subtitle="Department comparison across key ratios — capped at 100 for readability">
          {(() => {
            const axes = [
              { key: "fee_to_revenue", label: "Fee/Rev%" }, { key: "dept_salary_to_dept_fee", label: "Sal/Fee%" },
              { key: "salary_to_internal_exp", label: "Sal/Exp%" }, { key: "variable_to_fixed", label: "Var/Fixed%" },
              { key: "reimbursement_to_fixed", label: "Reimb/Fixed%" },
            ];
            const colors = [P.steel, P.teal, P.amber, P.brick];
            const data = axes.map((ax) => {
              const o = { axis: ax.label };
              cRatioRows.forEach((r) => { o[r.dept] = Math.min(num(r._raw[ax.key]), 100); });
              return o;
            });
            return (
              <Chart height={290}>
                <RadarChart data={data} margin={{ top: 10, right: 30, left: 30, bottom: 10 }}>
                  <PolarGrid stroke="#e2e8f0" />
                  <PolarAngleAxis dataKey="axis" tick={{ fontSize: 10, fill: "#64748b", fontWeight: 600 }} />
                  <PolarRadiusAxis angle={90} domain={[0, 100]} tick={{ fontSize: 8, fill: "#94a3b8" }} tickCount={4} />
                  {cRatioRows.map((r, i) => <Radar key={r.dept} name={r.dept} dataKey={r.dept} stroke={colors[i % colors.length]} fill={colors[i % colors.length]} fillOpacity={0.12} strokeWidth={2} />)}
                  <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} formatter={legendFmt} />
                  <Tooltip contentStyle={ttStyle} formatter={(v, name) => [`${Number(v).toFixed(1)}%`, name]} />
                </RadarChart>
              </Chart>
            );
          })()}
        </ChartCard>
      )}

      {isAdmin && (
        <>
          <SH icon={Wallet} title="Management & BD Cost Overview" color={P.plum} />
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            <KpiCard label="Total Mgmt Cost" value={fmt(cMgmt.totalMgmt)} sub="Management dept salary paid" icon={Wallet} color={P.plum} />
            <KpiCard label="Total Employee Cost" value={fmt(cMgmt.totalEmp)} sub="All employee_expense_payouts" icon={Users} color={P.slate} />
            <KpiCard label="Mgmt / Total Emp Cost" value={pctText(cMgmt.ratio, 2)} sub="Overall management overhead" icon={TrendingUp} color={P.plum} />
            <KpiCard label="BD Cost / Total Emp Cost" value={cMgmt.totalEmp > 0 ? pctText(safeDivPct(cMgmt.bdCost, cMgmt.totalEmp), 2) : "—"} sub={`BD dept salary: ${fmt(cMgmt.bdCost)}`} icon={TrendingUp} color={P.sky} />
          </div>
        </>
      )}

      {/* C8 Exceptions */}
      {!effectiveDeptId && cDeptCosts.length > 0 && (
        <>
          <SH icon={Flag} title="C8 · Highest Cost Departments" color={P.brick} />
          <ChartCard title="Highest Cost Departments" subtitle="Internal salary + external cost + non-salary · top 10">
            <DataTable maxHeight={280} columns={[
              { header: "Department", key: "dept", className: "font-medium text-slate-800" },
              { header: "Total Cost", key: "cost", align: "right", formatter: (v) => <span className="font-bold text-rose-600">{fmt(v)}</span> },
            ]} data={cDeptCosts} />
          </ChartCard>
        </>
      )}
    </>
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // TAB D — FINANCE
  // ═══════════════════════════════════════════════════════════════════════════
  const renderTabD = () => {
    const chartData = forecastRows.map((w) => ({
      label: w.week_label, offset: w.week_offset,
      cash: num(w.closing_cash),
      inflow: num(w.actual_inflow) + num(w.forecast_inflow),
      outflow_os: num(w.expected_outflow_os),
      outflow_statutory: num(w.expected_outflow_statutory),
      opening: num(w.opening_cash), net: num(w.net_movement),
      period: `${fmtDate(w.week_start)} – ${fmtDate(w.week_end)}`,
      isCurrent: w.week_offset === 0,
    }));
    return (
      <>
        {/* D1 Working capital */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <SH icon={Landmark} title="D1 · Working Capital" color={P.steel} />
          <div className="flex items-center gap-2 mb-4">
            <div className="relative">
              <select value={wcSelectedBank || ""} onChange={(e) => setWcSelectedBank(e.target.value || null)}
                className="appearance-none bg-white border border-slate-200 rounded-xl px-3 py-2 pr-8 text-xs font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-200 min-w-[200px]">
                <option value="">All Banks</option>
                {bankOptions.map((b) => <option key={b.bank_id} value={b.bank_id}>{b.bank_name}</option>)}
              </select>
              <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300 pointer-events-none" />
            </div>
          </div>
        </div>

        <div className={`rounded-2xl border p-4 ${wcHealth.bg}`}>
          <div className="flex items-center gap-2 mb-3">
            <Activity className={`w-4 h-4 ${wcHealth.color}`} />
            <h3 className={`text-sm font-bold ${wcHealth.color}`}>Working Capital Health</h3>
            <span className={`ml-auto px-2 py-0.5 rounded-full text-[10px] font-bold ${wcHealth.status === "Healthy" ? "bg-emerald-100 text-emerald-700" : wcHealth.status === "Warning" ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-600"}`}>{wcHealth.status}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="text-center"><p className="text-[10px] text-slate-400">Cash Available</p><p className="text-sm font-bold text-slate-800">{fmt(wcSummary.totalCash)}</p></div>
            <div className="text-center"><p className="text-[10px] text-slate-400">Receivables</p><p className="text-sm font-bold text-emerald-600">{fmt(wcSummary.totalCollections)}</p></div>
            <div className="text-center"><p className="text-[10px] text-slate-400">Payables</p><p className="text-sm font-bold text-rose-500">{fmt(wcSummary.totalPayables)}</p></div>
            <div className="text-center"><p className="text-[10px] text-slate-400">Statutory Dues</p><p className="text-sm font-bold text-amber-600">{fmt(wcSummary.totalStatutory)}</p></div>
            <div className="text-center"><p className="text-[10px] text-slate-400">Net Working Capital</p><p className={`text-sm font-bold ${wcHealth.nwc >= 0 ? "text-emerald-600" : "text-rose-600"}`}>{fmt(wcHealth.nwc)}</p></div>
          </div>
        </div>

        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
          <KpiCard label="Current Cash Position" value={fmt(wcSummary.totalCash)} sub="Across selected banks" icon={Landmark} color={P.steel} highlight />
          <KpiCard label="Expected Collections" value={fmt(wcSummary.totalCollections)} sub={`${wcCollections.length} outstanding invoices`} icon={ArrowUpRight} color={P.teal} />
          <KpiCard label="OS Payables" value={fmt(wcSummary.totalPayables)} sub={`${wcPayables.length} pending payouts`} icon={ArrowDownRight} color={P.brick} />
          <KpiCard label="Statutory Pending" value={fmt(wcSummary.totalStatutory)} sub="GST / PF / ESI / TDS" icon={FileText} color={P.amber} />
          <KpiCard label="Projected Working Capital" value={fmt(wcSummary.projectedWC)} sub="Cash + Collections − Payables − Statutory" icon={TrendingUp} color={wcSummary.projectedWC >= 0 ? P.emerald : P.brick} highlight />
          <KpiCard label="Overdue Collections" value={fmt(wcSummary.overdueColAmt)} sub={`${wcSummary.overdueColItems.length} invoices overdue`} icon={AlertTriangle} color={P.brick} />
          <KpiCard label="Overdue OS Payouts" value={fmt(wcSummary.overdueOSAmt)} sub={`${wcSummary.overdueOSItems.length} payouts overdue`} icon={AlertTriangle} color={P.amber} />
          <KpiCard label="Overdue Statutory" value={fmt(wcSummary.overdueStatAmt)} sub={`${wcSummary.overdueStatItems.length} records overdue`} icon={AlertTriangle} color={P.plum} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {wcBalances.map((b) => (
            <div key={b.bank_id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
              <div className="flex items-start justify-between mb-2">
                <p className="text-xs font-bold text-slate-700 leading-tight max-w-[70%]">{b.bank_name}</p>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${num(b.current_balance) > 0 ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-400"}`}>{num(b.current_balance) > 0 ? "Active" : "Zero"}</span>
              </div>
              <p className="text-xl font-black text-slate-900">{fmt(b.current_balance)}</p>
              <div className="mt-2 flex gap-3 text-[10px] text-slate-400">
                <span>Opening: {fmt(b.opening_balance)}</span>
                <span className="text-emerald-600">+{fmt(b.total_inflow)}</span>
                <span className="text-rose-500">-{fmt(b.total_outflow)}</span>
              </div>
            </div>
          ))}
        </div>

        {/* D2 Forecast */}
        <SH icon={TrendingUp} title="D2 · Weekly Cash Forecast" color={P.teal} />
        <ChartCard title="Working Capital Forecast" subtitle="Blue = Cash Balance · Green = Inflow · Red = OS Outflow · Orange = Statutory">
          {wcForecastLoading ? (
            <div className="flex items-center justify-center py-16 gap-2 text-slate-400 text-sm"><Loader2 className="w-5 h-5 animate-spin" /> Calculating forecast — this one takes a few seconds…</div>
          ) : wcForecastError ? (
            <div className="flex flex-col items-center py-10 gap-3 text-center">
              <AlertTriangle className="w-8 h-8 text-amber-500" />
              <p className="text-sm font-semibold text-slate-700">The forecast could not be loaded</p>
              <p className="text-xs text-slate-400 max-w-md">{wcForecastError}</p>
              <button onClick={() => loadForecast(wcSelectedBank, () => false)} className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-semibold hover:bg-slate-700">Retry</button>
            </div>
          ) : forecastRows.length === 0 ? <Empty msg="No forecast data" /> : (
            <>
              <Chart height={320}>
                <LineChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} />
                  <YAxis tickFormatter={axisMoney} tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} width={70} />
                  <Tooltip content={<ForecastTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 11, paddingTop: 12 }} formatter={legendFmt} />
                  {chartData.some((d) => d.label === "Current") && (
                    <ReferenceLine x="Current" stroke="#3b82f6" strokeDasharray="4 2" strokeWidth={1.5} label={{ value: "NOW", position: "top", fontSize: 9, fill: "#3b82f6", fontWeight: 700 }} />
                  )}
                  <Line type="monotone" dataKey="cash" name="Cash Balance" stroke="#3D6A91" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 6 }} />
                  <Line type="monotone" dataKey="inflow" name="Expected Inflow" stroke="#2F8577" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 6 }} />
                  <Line type="monotone" dataKey="outflow_os" name="OS Outflow" stroke="#B14B3F" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 6 }} />
                  <Line type="monotone" dataKey="outflow_statutory" name="Statutory" stroke="#C08A3E" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 6 }} />
                </LineChart>
              </Chart>
              <div className="overflow-auto mt-4 border-t border-slate-100 pt-4" style={{ maxHeight: 360 }}>
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-white border-b border-slate-100">
                    <tr><Th label="Week" /><Th label="Period" /><Th label="Opening" align="right" /><Th label="Inflow" align="right" /><Th label="OS Outflow" align="right" /><Th label="Statutory" align="right" /><Th label="Net" align="right" /><Th label="Closing" align="right" /></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {forecastRows.map((w, i) => {
                      const isCurrent = w.week_offset === 0;
                      const isPast = w.week_offset < 0;
                      const totalIn = num(w.actual_inflow) + num(w.forecast_inflow);
                      return (
                        <tr key={i} className={isCurrent ? "bg-blue-50/60" : "hover:bg-slate-50/50"}>
                          <td className="py-2 pr-3">
                            <span className={`font-bold ${isCurrent ? "text-blue-600" : isPast ? "text-slate-400" : "text-slate-700"}`}>{w.week_label}</span>
                            {isCurrent && <span className="ml-1 text-[9px] bg-blue-100 text-blue-600 px-1.5 py-0.5 rounded-full font-bold">NOW</span>}
                          </td>
                          <td className="py-2 pr-3 text-slate-400">{fmtDate(w.week_start)} – {fmtDate(w.week_end)}</td>
                          <td className="py-2 pr-3 text-right tabular-nums text-slate-600">{fmt(w.opening_cash)}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">{totalIn > 0 ? <span className="text-emerald-600 font-semibold">+{fmt(totalIn)}{isPast && <span className="ml-1 text-[9px] bg-slate-100 text-slate-500 px-1 rounded">actual</span>}</span> : <span className="text-slate-300">—</span>}</td>
                          <td className="py-2 pr-3 text-right tabular-nums"><span className={num(w.expected_outflow_os) > 0 ? "text-rose-500 font-semibold" : "text-slate-300"}>{num(w.expected_outflow_os) > 0 ? `-${fmt(w.expected_outflow_os)}` : "—"}</span></td>
                          <td className="py-2 pr-3 text-right tabular-nums"><span className={num(w.expected_outflow_statutory) > 0 ? "text-amber-600 font-semibold" : "text-slate-300"}>{num(w.expected_outflow_statutory) > 0 ? `-${fmt(w.expected_outflow_statutory)}` : "—"}</span></td>
                          <td className="py-2 pr-3 text-right tabular-nums"><span className={num(w.net_movement) >= 0 ? "text-emerald-600 font-bold" : "text-rose-600 font-bold"}>{num(w.net_movement) >= 0 ? `+${fmt(w.net_movement)}` : fmt(w.net_movement)}</span></td>
                          <td className="py-2 pr-3 text-right tabular-nums font-bold text-slate-800">{fmt(w.closing_cash)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </ChartCard>

        {/* D3 Payables & statutory */}
        <SH icon={TrendingUp} title="D3 · Payables & Statutory" color={P.brick} />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ChartCard title="OS Payables" subtitle="Pending payout obligations">
            {wcPayables.length === 0 ? <Empty msg="No OS payables" /> : (
              <div className="overflow-auto" style={{ maxHeight: 320 }}>
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-white border-b border-slate-100"><tr><Th label="Invoice" /><Th label="Client" /><Th label="Due Date" /><Th label="Payable" align="right" /><Th label="Status" align="right" /></tr></thead>
                  <tbody className="divide-y divide-slate-50">
                    {wcPayables.map((p, i) => (
                      <tr key={i} className="hover:bg-slate-50/50">
                        <td className="py-2 pr-3 font-mono text-slate-500">{p.invoice_number}</td>
                        <td className="py-2 pr-3 font-medium text-slate-800 max-w-[130px] truncate">{p.client_name}</td>
                        <td className="py-2 pr-3 text-slate-500">{fmtDate(p.expected_outflow_date)}</td>
                        <td className="py-2 pr-3 text-right font-bold text-rose-600">{fmt(p.os_amt_difference)}</td>
                        <td className="py-2 pr-3 text-right"><WcBadge overdue={p.is_overdue} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </ChartCard>
          <ChartCard title="Statutory Liabilities" subtitle="GST / PF / ESI / TDS pending">
            {wcStatutory.length === 0 ? <Empty msg="No statutory pending" /> : (
              <div className="space-y-3 overflow-auto" style={{ maxHeight: 320 }}>
                {wcStatutory.map((s, i) => (
                  <div key={i} className={`rounded-xl border p-3 ${s.is_overdue ? "border-rose-200 bg-rose-50/40" : "border-slate-200 bg-slate-50/40"}`}>
                    <div className="flex items-start justify-between">
                      <div>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full mr-2 ${s.type === "GST" ? "bg-amber-100 text-amber-700" : s.type === "PF" ? "bg-blue-100 text-blue-700" : s.type === "TDS" ? "bg-purple-100 text-purple-700" : "bg-slate-100 text-slate-600"}`}>{s.type}</span>
                        <span className="text-xs font-semibold text-slate-700">{s.entity}</span>
                      </div>
                      <WcBadge overdue={s.is_overdue} />
                    </div>
                    <div className="flex items-center justify-between mt-2">
                      <span className="text-[10px] text-slate-400">Due: {fmtDate(s.payment_date)} · Month: {fmtDate(s.month)}</span>
                      <span className="text-sm font-black text-rose-600">{fmt(s.pending_due)}</span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1">{s.bank_name}</div>
                  </div>
                ))}
              </div>
            )}
          </ChartCard>
        </div>

        {/* D4 Client advances */}
        <SH icon={Wallet} title="D4 · Client Advances" color={P.amber} count={`${dAdvances.length} clients`} />
        <ChartCard title="Client Advances" subtitle={`Period: ${pStart} → ${pEnd}`}>
          {dAdvances.length === 0 ? <Empty msg="No client advances in this period" /> : (
            <DataTable maxHeight={300} data={dAdvances} columns={[
              { header: "Client", key: "client_name", className: "font-medium text-slate-800" },
              { header: "Total Advanced", key: "total_advanced", align: "right", formatter: (v) => <span className="font-semibold text-orange-700">{fmt(v)}</span> },
              { header: "Paid Back", key: "total_paid_back", align: "right", formatter: (v) => <span className="text-emerald-600 font-semibold">{fmt(v)}</span> },
              { header: "Pending", key: "pending_due", align: "right", formatter: (v) => <span className={num(v) > 0 ? "text-rose-600 font-bold" : "text-slate-300"}>{num(v) > 0 ? fmt(v) : "—"}</span> },
              { header: "Status", key: "status", formatter: (v) => <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${v === "Closed" ? "bg-emerald-100 text-emerald-700" : v === "Partially Paid" ? "bg-amber-100 text-amber-700" : "bg-red-100 text-red-600"}`}>{v}</span> },
              { header: "Count", key: "advance_count", align: "right", formatter: (v) => <span className="text-slate-500">{v}</span> },
            ]} />
          )}
        </ChartCard>
      </>
    );
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // PAGE
  // ═══════════════════════════════════════════════════════════════════════════
  const periodTab = activeTab !== "A";
  return (
    <div className="space-y-5 pb-10 bg-gray-50/60 min-h-screen" style={{ fontFamily: "'DM Sans', 'Geist', sans-serif" }}>
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
        <div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <Building2 className="w-5 h-5 text-blue-600" /> Department Reports
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {isAdmin ? "Admin / Management view" : `Department: ${userDeptName || "(locked)"}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setNonce((v) => v + 1)} disabled={ts.loading}
            className="p-2 rounded-lg border border-gray-200 bg-white text-gray-500 hover:bg-gray-50 transition disabled:opacity-40" title="Refresh this tab">
            <RefreshCw className={`w-4 h-4 ${ts.loading ? "animate-spin" : ""}`} />
          </button>
          <button onClick={exportExcel} disabled={!canExport}
            title={canExport ? "Export this tab's main table" : "Export is available for Management (A3) and Dept/Client (B1)"}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition disabled:opacity-40">
            <Download className="w-4 h-4" /> Export Excel
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-2xl p-1.5 shadow-sm w-fit max-w-full overflow-x-auto">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button key={key} onClick={() => setActiveTab(key)}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
              activeTab === key ? "bg-slate-800 text-white shadow-sm" : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
            }`}>
            <span className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] ${activeTab === key ? "bg-white/20" : "bg-slate-100"}`}>{key}</span>
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[240px]">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Department</label>
            {isAdmin ? (
              <div className="relative">
                <select value={deptId || ""} onChange={(e) => setDeptId(e.target.value || null)}
                  className="w-full appearance-none bg-white border border-slate-200 rounded-xl px-3 py-2 pr-8 text-xs font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-200">
                  <option value="">All Departments</option>
                  {allDepts.map((d) => <option key={d.id} value={d.id}>{d.dept_name}</option>)}
                </select>
                <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300 pointer-events-none" />
              </div>
            ) : (
              <div className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">{userDeptName || "(locked)"}</div>
            )}
          </div>

          {!periodTab ? (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-700">
              <Calendar className="w-3.5 h-3.5" /> Last 24 months · {a24.start} → {a24.end}
            </div>
          ) : (
            <>
              <FYSelector startYear={fyStartYear} onChange={setFyStartYear} />
              <div className="min-w-[150px]">
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">From Date</label>
                <input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-200" />
              </div>
              <div className="min-w-[150px]">
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">To Date</label>
                <input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-200" />
              </div>
              {(customStart || customEnd) && (
                <button onClick={() => { setCustomStart(""); setCustomEnd(""); }}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-500 hover:bg-slate-50 flex items-center gap-1"><X className="w-3 h-3" /> Clear dates</button>
              )}
              <span className="text-[11px] text-slate-400 pb-2">
                Showing {pStart} → {pEnd}
                {activeTab === "D" ? " (applies to Client Advances only)" : ""}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Status */}
      {ts.errors?.length > 0 && !ts.loading && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-2xl p-3 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Some data could not be loaded</p>
            <ul className="mt-1 space-y-0.5 text-[11px]">{ts.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
          </div>
          <button onClick={() => setNonce((v) => v + 1)} className="ml-auto underline font-semibold">Retry</button>
        </div>
      )}
      {ts.loading && ts.loaded && (
        <div className="flex items-center gap-2 text-xs text-slate-400"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Refreshing…</div>
      )}

      {/* Content */}
      {!ts.loaded ? (
        ts.errors?.length > 0 && !ts.loading ? null : (
          <div className="flex items-center justify-center h-64">
            <div className="flex flex-col items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-slate-600 to-slate-800 flex items-center justify-center animate-pulse"><BarChart2 className="w-5 h-5 text-white" /></div>
              <p className="text-sm text-slate-400 font-medium">Loading {TABS.find((t) => t.key === activeTab)?.label} report…</p>
            </div>
          </div>
        )
      ) : (
        <>
          {activeTab === "A" && renderTabA()}
          {activeTab === "B" && renderTabB()}
          {activeTab === "C" && renderTabC()}
          {activeTab === "D" && renderTabD()}
        </>
      )}
    </div>
  );
};

export default DeptReports;