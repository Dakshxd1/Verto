import React, { useState, useEffect, useRef } from "react";
import ReactDOM from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import supabase from "../lib/supabaseClient";
import * as XLSX from "xlsx";
import { logExport, EXPORT_ACTIONS } from "../utils/Auditlog.js";
import {
  X,
  Plus,
  Users,
  FileText,
  DollarSign,
  ChevronDown,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Building2,
  Search,
  Upload,
  Download,
  XCircle,
  AlertTriangle,
  FileSpreadsheet,
  CheckCheck,
  Pencil,
  Trash2,
  Eye,
  RefreshCw,
  CornerDownLeft,
} from "lucide-react";
import ExpenseRecordsView from "./ExpenseRecordsView";
import OsPayoutRecordsView from "./OsPayoutRecordsView.jsx";
import { usePerms } from "../context/PermissionsContext";

// ─── HELPERS ──────────────────────────────────────────────────────────────────
const Select = ({ value, onChange, options, placeholder, error, disabled }) => (
  <div className="relative">
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      className={`w-full border rounded-lg px-3 py-2.5 text-sm appearance-none pr-8 focus:outline-none focus:ring-2 transition
        ${
          error
            ? "border-red-400 bg-red-50 focus:ring-red-300"
            : "border-gray-200 bg-white focus:ring-indigo-400"
        }
        ${disabled ? "opacity-50 cursor-not-allowed" : ""} text-gray-800`}
    >
      <option value="" className="text-gray-400">
        {placeholder || "Select..."}
      </option>
      {options.map((opt) =>
        typeof opt === "string" ? (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ) : (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        )
      )}
    </select>
    <ChevronDown className="absolute right-2.5 top-3 w-4 h-4 text-gray-500 pointer-events-none" />
    {error && (
      <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
        <AlertCircle className="w-3 h-3" />
        {error}
      </p>
    )}
  </div>
);

const SearchableSelect = ({
  value,
  onChange,
  options,
  placeholder,
  error,
  disabled,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState(value || "");
  const wrapperRef = useRef(null);

  useEffect(() => {
    if (!isOpen) {
      const match = options.find((opt) =>
        typeof opt === "string" ? opt === value : opt.value === value
      );
      const label = match ? (typeof match === "string" ? match : match.label) : "";
      setSearch(label || value || "");
    }
  }, [value, isOpen, options]);
  useEffect(() => {
    const h = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target))
        setIsOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const filtered = options
    .filter((opt) => {
      const label = typeof opt === "string" ? opt : opt.label;
      return label?.toLowerCase().includes(search.toLowerCase());
    })
    .sort((a, b) => {
      const kw = search.toLowerCase();
      const aL = (typeof a === "string" ? a : a.label)?.toLowerCase() || "";
      const bL = (typeof b === "string" ? b : b.label)?.toLowerCase() || "";
      if (aL.startsWith(kw) && !bL.startsWith(kw)) return -1;
      if (!aL.startsWith(kw) && bL.startsWith(kw)) return 1;
      return aL.localeCompare(bL);
    });

  return (
    <div className="relative" ref={wrapperRef}>
      <div className="relative">
        <Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-400 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => {
            if (search.length > 0) setIsOpen(true);
          }}
          onClick={() => {
            if (search.length > 0) setIsOpen(true);
          }}
          placeholder={placeholder || "Type to search..."}
          disabled={disabled}
          className={`w-full border rounded-lg pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 transition
            ${
              error
                ? "border-red-400 bg-red-50 focus:ring-red-300"
                : "border-gray-200 bg-white focus:ring-indigo-400"
            }
            ${
              disabled ? "opacity-50 cursor-not-allowed" : ""
            } text-gray-800 placeholder-gray-400`}
        />
      </div>
      {isOpen && filtered.length > 0 && search.length > 0 && (
        <div className="absolute z-20 top-full left-0 right-0 bg-white border border-gray-200 rounded-xl shadow-lg mt-1 max-h-52 overflow-y-auto">
          {filtered.map((opt, idx) => {
            const label = typeof opt === "string" ? opt : opt.label;
            const val = typeof opt === "string" ? opt : opt.value;
            return (
              <button
                key={idx}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setSearch(label);
                  onChange(val);
                  setTimeout(() => setIsOpen(false), 100);
                }}
                className="w-full text-left px-4 py-2.5 hover:bg-indigo-50 transition text-sm border-b border-gray-100 last:border-0"
              >
                <p className="font-medium text-gray-900">{label}</p>
              </button>
            );
          })}
        </div>
      )}
      {isOpen && search.length > 0 && filtered.length === 0 && (
        <div className="absolute z-20 top-full left-0 right-0 bg-white border border-gray-200 rounded-xl shadow-lg mt-1 p-3">
          <p className="text-xs text-gray-400">
            No match found. You can type manually.
          </p>
        </div>
      )}
      {error && (
        <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
          <AlertCircle className="w-3 h-3" />
          {error}
        </p>
      )}
    </div>
  );
};

const FieldLabel = ({ children }) => (
  <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider block mb-1.5">
    {children}
  </label>
);

const SectionHeader = ({ icon: Icon, title, color = "indigo" }) => (
  <div className="flex items-center gap-2 mb-3">
    <div className={`w-1 h-5 bg-${color}-500 rounded-full`} />
    <h4 className="font-semibold text-gray-800 text-sm uppercase tracking-wider flex items-center gap-2">
      {Icon && <Icon className="w-4 h-4" />}
      {title}
    </h4>
  </div>
);

// ─── EXCEL COLUMN MAP ─────────────────────────────────────────────────────────
const COL_MAP = {
  "emp code": "emp_code",
  empcode: "emp_code",
  emp_code: "emp_code",
  name: "employee_name",
  "employee name": "employee_name",
  designation: "designation",
  entity: "entity",
  department: "department",
  dept: "department",
  "payment head": "pay_head",
  "pay head": "pay_head",
  payhead: "pay_head",
  "payment description": "payment_description",
  description: "payment_description",
  "payment amount": "payment_amount",
  amount: "payment_amount",
  "income tax deducted": "income_tax_deducted",
  "income tax": "income_tax_deducted",
  tds: "income_tax_deducted",
  "month of pay": "month_of_pay",
  month: "month_of_pay",
  "date of pay": "date_of_pay",
  date: "date_of_pay",
  "bank name/acct no": "bank_name",
  "bank name": "bank_name",
  bank: "bank_name",
  remarks: "remarks",
};
const OS_COL_MAP = {
  "invoice number": "invoice_number",
  "invoice no": "invoice_number",
  "inv no": "invoice_number",
  "pay head": "pay_head",
  "payment head": "pay_head",
  "payment details": "payment_details",
  details: "payment_details",
  "amount paid": "amount_paid",
  amount: "amount_paid",
  "income tax deducted": "income_tax_deducted",
  "income tax": "income_tax_deducted",
  tds: "income_tax_deducted",
  "no of employees": "employee_count",
  "employee count": "employee_count",
  "emp count": "employee_count",
  "date paid": "date_paid",
  date: "date_paid",
  "bank name": "bank_name",
  bank: "bank_name",
  remarks: "remarks",
};

const normalizeHeader = (h) =>
  String(h || "")
    .trim()
    .toLowerCase();
const excelDateToString = (v) => {
  if (!v) return null;
  if (typeof v === "string") {
    if (/^\d{4}-\d{2}$/.test(v)) return v;
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
    const d = new Date(v);
    if (!isNaN(d)) return d.toISOString().slice(0, 10);
    return v;
  }
  if (typeof v === "number") {
    const d = new Date(Math.round((v - 25569) * 86400 * 1000));
    return d.toISOString().slice(0, 10);
  }
  return null;
};

// ─── DOWNLOAD TEMPLATE ────────────────────────────────────────────────────────
const downloadTemplate = () => {
  const headers = [
    "Emp Code",
    "Name",
    "Designation",
    "Entity",
    "Department",
    "Payment Head",
    "Payment Description",
    "Payment Amount",
    "Income Tax Deducted",
    "Month of Pay",
    "Date of Pay",
    "Bank Name/Acct No",
    "Remarks",
  ];
  const sample = [
    "EMP001",
    "Rahul Sharma",
    "Manager",
    "Verto India Pvt Ltd",
    "OS",
    "Fixed Salary",
    "May 2026 salary",
    55000,
    5000,
    "2026-05",
    "2026-05-28",
    "HDFC Bank",
    "",
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([headers, sample]);
  ws["!cols"] = headers.map(() => ({ wch: 22 }));
  XLSX.utils.book_append_sheet(wb, ws, "Employee Payouts");
  XLSX.writeFile(wb, "employee_payout_template.xlsx");
  logExport({
    action: EXPORT_ACTIONS.TEMPLATE,
    category: "Expense",
    description: "Downloaded Employee Payout Upload Template",
    meta: { file: "employee_payout_template.xlsx" },
  });
};

const downloadOsTemplate = () => {
  const headers = [
    "Invoice Number",
    "Pay Head",
    "Payment Details",
    "Amount Paid",
    "Income Tax Deducted",
    "No of Employees",
    "Date Paid",
    "Bank Name",
    "Remarks",
  ];
  const sample = [
    "INV-2026-001",
    "Salary",
    "May 2026 OS payout",
    85000,
    5000,
    10,
    "2026-05-28",
    "HDFC Bank",
    "",
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([headers, sample]);
  ws["!cols"] = headers.map(() => ({ wch: 22 }));
  XLSX.utils.book_append_sheet(wb, ws, "OS Payouts");
  XLSX.writeFile(wb, "os_payout_template.xlsx");
  logExport({
    action: EXPORT_ACTIONS.TEMPLATE,
    category: "Expense",
    description: "Downloaded OS Payout Upload Template",
    meta: { file: "os_payout_template.xlsx" },
  });
};

// ─── BULK UPLOAD RESULT MODAL ─────────────────────────────────────────────────
const BulkResultModal = ({ result, onClose }) => {
  const { added, skipped, failed, skippedDetails, failedDetails } = result;
  const [tab, setTab] = useState(
    added > 0 ? "added" : skipped > 0 ? "skipped" : "failed"
  );
  return (
    <div className="fixed inset-0 z-[999999] flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg mx-4 flex flex-col overflow-hidden"
        style={{ maxHeight: "82vh" }}
      >
        <div className="bg-gradient-to-r from-slate-800 to-slate-900 px-6 py-5 flex-shrink-0">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
                <FileSpreadsheet size={18} className="text-white" />
              </div>
              <div>
                <h3 className="text-white font-bold text-base">
                  Bulk Upload Result
                </h3>
                <p className="text-slate-400 text-xs">
                  Employee payouts processed
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
            >
              <X size={14} className="text-white" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              {
                label: "✅ Added",
                value: added,
                bg: added > 0 ? "bg-emerald-500" : "bg-white/10",
              },
              {
                label: "⚠️ Skipped",
                value: skipped,
                bg: skipped > 0 ? "bg-amber-500" : "bg-white/10",
              },
              {
                label: "❌ Failed",
                value: failed,
                bg: failed > 0 ? "bg-rose-500" : "bg-white/10",
              },
            ].map((s) => (
              <div
                key={s.label}
                className={`${s.bg} rounded-xl p-3 text-center`}
              >
                <p className="text-2xl font-bold text-white">{s.value}</p>
                <p className="text-[10px] font-bold uppercase tracking-widest text-white opacity-80">
                  {s.label}
                </p>
              </div>
            ))}
          </div>
        </div>
        {(skipped > 0 || failed > 0) && (
          <div className="flex border-b border-slate-100 flex-shrink-0">
            {[
              { key: "added", label: `Added (${added})`, show: added > 0 },
              {
                key: "skipped",
                label: `Skipped (${skipped})`,
                show: skipped > 0,
              },
              { key: "failed", label: `Failed (${failed})`, show: failed > 0 },
            ]
              .filter((t) => t.show)
              .map((t) => (
                <button
                  key={t.key}
                  onClick={() => setTab(t.key)}
                  className={`flex-1 py-2.5 text-xs font-bold uppercase tracking-widest transition-colors border-b-2 ${
                    tab === t.key
                      ? "border-slate-800 text-slate-800"
                      : "border-transparent text-slate-400 hover:text-slate-600"
                  }`}
                >
                  {t.label}
                </button>
              ))}
          </div>
        )}
        <div className="overflow-y-auto flex-1 p-4 space-y-2">
          {tab === "added" && added > 0 && (
            <div className="flex flex-col items-center justify-center py-8 gap-3">
              <div className="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center">
                <CheckCheck size={30} className="text-emerald-600" />
              </div>
              <p className="text-lg font-bold text-slate-800">
                {added} record{added > 1 ? "s" : ""} saved
              </p>
              <p className="text-sm text-slate-500 text-center">
                All matched records inserted into{" "}
                <code className="bg-slate-100 px-1 rounded text-xs">
                  employee_expense_payouts
                </code>
              </p>
            </div>
          )}
          {tab === "skipped" &&
            skippedDetails?.map((row, i) => (
              <div
                key={i}
                className="flex items-start gap-3 bg-amber-50 border border-amber-100 rounded-xl px-4 py-3"
              >
                <AlertTriangle
                  size={14}
                  className="text-amber-500 flex-shrink-0 mt-0.5"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-amber-800 text-sm">
                      {row.emp_code || "(empty)"}
                    </span>
                    <span className="text-xs bg-amber-100 text-amber-600 px-1.5 py-0.5 rounded-full">
                      Row {row.rowNum}
                    </span>
                  </div>
                  {row.employee_name && (
                    <p className="text-xs text-slate-500 mt-0.5">
                      {row.employee_name}
                    </p>
                  )}
                  <p className="text-xs text-amber-700 mt-0.5 font-medium">
                    {row.reason}
                  </p>
                </div>
                {row.payment_amount > 0 && (
                  <span className="text-xs font-bold text-amber-700 flex-shrink-0">
                    ₹{Number(row.payment_amount).toLocaleString("en-IN")}
                  </span>
                )}
              </div>
            ))}
          {tab === "failed" &&
            failedDetails?.map((row, i) => (
              <div
                key={i}
                className="flex items-start gap-3 bg-rose-50 border border-rose-100 rounded-xl px-4 py-3"
              >
                <XCircle
                  size={14}
                  className="text-rose-500 flex-shrink-0 mt-0.5"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-rose-800 text-sm">
                      {row.emp_code || "(empty)"}
                    </span>
                    <span className="text-xs bg-rose-100 text-rose-600 px-1.5 py-0.5 rounded-full">
                      Row {row.rowNum}
                    </span>
                  </div>
                  {row.employee_name && (
                    <p className="text-xs text-slate-500 mt-0.5">
                      {row.employee_name}
                    </p>
                  )}
                  <p className="text-xs text-rose-700 mt-0.5">{row.error}</p>
                </div>
              </div>
            ))}
        </div>
        <div className="flex-shrink-0 px-5 py-4 border-t border-slate-100">
          <button
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-sm font-bold transition-all"
          >
            {added > 0 ? "Done — View Records" : "Close"}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── MISMATCH CONFIRM MODAL ───────────────────────────────────────────────────
const MismatchConfirmModal = ({ matched, mismatches, onProceed, onCancel }) => (
  <div className="fixed inset-0 z-[999999] flex items-center justify-center bg-black/60 backdrop-blur-sm">
    <div
      className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 flex flex-col overflow-hidden"
      style={{ maxHeight: "80vh" }}
    >
      <div className="bg-gradient-to-r from-amber-500 to-orange-500 px-6 py-4 flex-shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <AlertTriangle size={20} className="text-white" />
            <div>
              <h3 className="text-white font-bold text-base">
                Emp Code Mismatch Found
              </h3>
              <p className="text-amber-100 text-xs">
                {mismatches.length} row(s) not in employee master
              </p>
            </div>
          </div>
          <button
            onClick={onCancel}
            className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center"
          >
            <X size={14} className="text-white" />
          </button>
        </div>
      </div>
      <div className="flex gap-3 px-5 py-3 border-b border-slate-100 flex-shrink-0">
        <div className="flex-1 bg-emerald-50 border border-emerald-100 rounded-xl p-3 text-center">
          <p className="text-xl font-bold text-emerald-700">{matched}</p>
          <p className="text-[10px] text-emerald-600 font-bold uppercase tracking-widest">
            Will Upload
          </p>
        </div>
        <div className="flex-1 bg-amber-50 border border-amber-100 rounded-xl p-3 text-center">
          <p className="text-xl font-bold text-amber-700">
            {mismatches.length}
          </p>
          <p className="text-[10px] text-amber-600 font-bold uppercase tracking-widest">
            Will Skip
          </p>
        </div>
      </div>
      <div className="overflow-y-auto flex-1 px-4 py-3 space-y-2">
        <p className="text-xs text-slate-500 mb-2">
          The following emp_codes were not found in{" "}
          <strong>employee_master</strong> or <strong>internal_team</strong> and
          will be skipped:
        </p>
        {mismatches.map((m, i) => (
          <div
            key={i}
            className="flex items-center gap-3 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2.5"
          >
            <XCircle size={13} className="text-amber-500 flex-shrink-0" />
            <div className="flex-1">
              <span className="font-mono font-bold text-amber-800 text-sm">
                {m.emp_code || "(empty)"}
              </span>
              {m.employee_name && (
                <span className="text-slate-400 text-xs ml-2">
                  {m.employee_name}
                </span>
              )}
              <span className="text-xs bg-amber-100 text-amber-600 px-1.5 py-0.5 rounded-full ml-2">
                Row {m.rowNum}
              </span>
            </div>
            {m.payment_amount > 0 && (
              <span className="text-xs font-semibold text-amber-700">
                ₹{Number(m.payment_amount).toLocaleString("en-IN")}
              </span>
            )}
          </div>
        ))}
      </div>
      <div className="flex gap-3 px-5 py-4 border-t border-slate-100 flex-shrink-0">
        <button
          onClick={onCancel}
          className="flex-1 py-2.5 rounded-xl border-2 border-slate-200 text-slate-600 text-sm font-semibold hover:bg-slate-50 transition-colors"
        >
          Cancel All
        </button>
        <button
          onClick={onProceed}
          disabled={matched === 0}
          className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-all disabled:opacity-50 flex items-center justify-center gap-2"
        >
          <Upload size={14} />
          Upload {matched} Matched
        </button>
      </div>
    </div>
  </div>
);
// ─── CONFIRM MODAL (replaces window.confirm) ──────────────────────────────────
const ConfirmModal = ({ modal, onConfirm, onCancel }) => {
  if (!modal) return null;
  return (
    <div className="fixed inset-0 z-[9999999] flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm mx-4 overflow-hidden">
        <div
          className={`px-5 py-4 flex items-center gap-3 ${
            ["os", "duplicate", "nobank"].includes(modal.type)
              ? "bg-gradient-to-r from-amber-500 to-orange-500"
              : "bg-gradient-to-r from-rose-500 to-red-600"
          }`}
        >
          <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center flex-shrink-0">
            <AlertTriangle className="w-5 h-5 text-white" />
          </div>
          <div>
            <h4 className="text-white font-bold text-sm">
              {modal.title ||
                (modal.type === "duplicate"
                  ? "Possible Duplicate Payout"
                  : modal.type === "nobank"
                  ? "Bank Not Found"
                  : modal.type === "os"
                  ? "OS Amount Exceeded"
                  : "Bank Balance Insufficient")}
            </h4>
            <p className="text-white/70 text-xs">Review before proceeding</p>
          </div>
        </div>

        <div className="p-5 space-y-2">
          {modal.rows.map((row, i) =>
            row.divider ? (
              <div key={i} className="border-t border-gray-200 my-1" />
            ) : (
              <div key={i} className="flex justify-between items-center">
                <span
                  className={`text-xs ${
                    row.highlight ? "font-bold text-gray-800" : "text-gray-500"
                  }`}
                >
                  {row.label}
                </span>
                <span
                  className={`text-sm font-bold ${
                    row.color || "text-gray-800"
                  }`}
                >
                  {row.value}
                </span>
              </div>
            )
          )}
        </div>

        <div className="px-5 pb-4">
          <p className="text-xs text-gray-500 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2">
            {modal.note}
          </p>
        </div>

        <div className="flex gap-3 px-5 py-4 border-t border-gray-100">
          <button
            onClick={onCancel}
            className="flex-1 py-2.5 rounded-xl border-2 border-gray-200 text-gray-600 text-sm font-semibold hover:bg-gray-50 transition"
          >
            Cancel — Go Back
          </button>
          <button
            onClick={onConfirm}
            className={`flex-1 py-2.5 rounded-xl text-white text-sm font-bold transition ${
              ["os", "duplicate", "nobank"].includes(modal.type)
                ? "bg-amber-500 hover:bg-amber-600"
                : "bg-rose-600 hover:bg-rose-700"
            }`}
          >
            {modal.confirmLabel || "Proceed Anyway"}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── OS PAYOUT DUPLICATE DETECTION ────────────────────────────────────────────
// A payout is treated as a possible duplicate when invoice, bank, payment date
// and amount are all identical. (If there is no invoice, client is used instead.)
const osDupKey = (r) =>
  [
    r.invoice_id ? `inv:${r.invoice_id}` : `cli:${r.client_id || ""}`,
    r.bank_id || "",
    r.payment_date || "",
    (Number(r.amount_paid) || 0).toFixed(2),
  ].join("|");

// rows: [{ invoice_id, client_id, bank_id, payment_date, amount_paid }]
// returns: { [osDupKey]: [{ payout_ref_no, entry_type, created_at }] }
// Fails open (returns {}) on a query error — the DB trigger is the backstop.
const findExistingOsDuplicates = async (rows) => {
  const found = {};
  try {
    const dates = [...new Set(rows.map((r) => r.payment_date).filter(Boolean))];
    if (!dates.length) return found;
    const invIds = [...new Set(rows.map((r) => r.invoice_id).filter(Boolean))];
    const hasNoInvoice = rows.some((r) => !r.invoice_id);
    const sel = "payout_ref_no, invoice_id, client_id, bank_id, payment_date, amount_paid, entry_type, created_at";
    const results = [];

    if (invIds.length) {
      const { data, error } = await supabase
        .from("os_payouts")
        .select(sel)
        .in("invoice_id", invIds)
        .in("payment_date", dates);
      if (error) throw error;
      results.push(...(data || []));
    }
    if (hasNoInvoice) {
      const { data, error } = await supabase
        .from("os_payouts")
        .select(sel)
        .is("invoice_id", null)
        .in("payment_date", dates);
      if (error) throw error;
      results.push(...(data || []));
    }
    results.forEach((e) => {
      const k = osDupKey(e);
      (found[k] = found[k] || []).push({
        payout_ref_no: e.payout_ref_no,
        entry_type: e.entry_type,
        created_at: e.created_at,
      });
    });
  } catch (err) {
    console.warn("OS duplicate check failed (continuing):", err.message || err);
  }
  return found;
};

// ─── BANK NAME MATCHING + EMPLOYEE UPLOAD DUPLICATE DETECTION ────────────────
// Bank names are compared ignoring spaces, case and punctuation, so
// "IDFC Bank (VGPL)2007" matches "IDFC Bank (VGPL) 2007".
const normBank = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");

// Resolve bank id from a bulk row.
// - If the file typed a bank name, it MUST match the bank master (no silent fallback).
// - If the file left it blank, fall back to the employee master's bank.
const resolveBankId = (row, emp, bankMap) => {
  const typed = normBank(row.bank_name);
  if (typed) return bankMap[typed] || null;            // typed name must match
  return emp?.bank_master?.id || emp?.bank_id || null; // blank → employee master bank
};

const monthKey = (v) => {
  const m = excelDateToString(v);
  return m ? m.slice(0, 7) + "-01" : "";
};
const empDupKey = (r) =>
  [
    String(r.emp_code || "").trim().toUpperCase(),
    r.month_key || "",
    String(r.pay_head || "").trim().toLowerCase(),
    (Number(r.payment_amount) || 0).toFixed(2),
  ].join("|");

// Was a file with the same name, row count and total already uploaded?
const findSameFileBatches = async (fileName, count, total) => {
  try {
    const { data, error } = await supabase
      .from("bulk_upload_batches")
      .select("batch_code, upload_date, employee_count, total_amount, batch_type")
      .eq("file_name", fileName)
      .eq("employee_count", count)
      .eq("total_amount", total);
    if (error) throw error;
    return (data || []).filter((b) => b.batch_type !== "os_payout");
  } catch (err) {
    console.warn("Same-file check failed (continuing):", err.message || err);
    return [];
  }
};

// Existing payouts of the same employee + month + pay head + amount (any date, any batch)
const findExistingEmployeeDuplicates = async (rows) => {
  const found = {};
  try {
    const codes = [...new Set(rows.map((r) => String(r.emp_code || "").trim()).filter(Boolean))];
    const months = [...new Set(rows.map((r) => r.month_key).filter(Boolean))];
    if (!codes.length || !months.length) return found;
    for (let i = 0; i < codes.length; i += 100) {
      const { data, error } = await supabase
        .from("employee_expense_payouts")
        .select("emp_code, month_of_pay, pay_head, payment_amount, payout_ref_no, bulk_batch_code")
        .in("emp_code", codes.slice(i, i + 100))
        .in("month_of_pay", months);
      if (error) throw error;
      (data || []).forEach((e) => {
        const k = empDupKey({ ...e, month_key: e.month_of_pay });
        (found[k] = found[k] || []).push(e);
      });
    }
  } catch (err) {
    console.warn("Employee duplicate check failed (continuing):", err.message || err);
  }
  return found;
};

// ─── DEPT / PAY HEAD OPTIONS ──────────────────────────────────────────────────
const DEPT_OPTIONS = [
  "Common",
  "OS",
  "Temp",
  "Rec",
  "BD",
  "Accts",
  "HR",
  "Admin",
  "IT",
  "Legal",
  "Projects",
  "Others",
];
const INTERNAL_PAY_HEADS = [
  "Fixed Salary",
  "Variable",
  "Reimbursement",
  "Arrear Bonus",
  "Others",
  "Loan-Advance",
];
const OS_PAY_HEADS = ["Salary", "Claim", "Incentive", "Other"];

// ─── MAIN COMPONENT ───────────────────────────────────────────────────────────
const AddExpenseDetailsManModal = ({ isOpen, onClose, onSaved }) => {
  const { role, isIntern } = usePerms?.() || {};

  const [selectedOption, setSelectedOption] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [savedRef, setSavedRef] = useState(null);   // ← ADDED (Step 1)
  const [errors, setErrors] = useState({});

  const [showViewPage, setShowViewPage] = useState(false);
  const [showOsRecords, setShowOsRecords] = useState(false);
  const [osOutstanding, setOsOutstanding] = useState(null);
  const [osOutstandingLoading, setOsOutstandingLoading] = useState(false);
  const [confirmModal, setConfirmModal] = useState(null); // { type, message, onConfirm, onCancel }

  const [entities, setEntities] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [clients, setClients] = useState([]);
  const [banks, setBanks] = useState([]);
  const [payHeads, setPayHeads] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [internalTeam, setInternalTeam] = useState([]);
  const [invoices, setInvoices] = useState([]);

  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkMismatch, setBulkMismatch] = useState(null);
  const [bulkResult, setBulkResult] = useState(null);
  const excelFileRef = useRef(null);
  const pendingValidRows = useRef([]);
  const pendingMasterData = useRef({});

  // OS bulk upload states
  const [osBulkLoading, setOsBulkLoading] = useState(false);
  const [osBulkResult, setOsBulkResult] = useState(null);
  const osExcelFileRef = useRef(null);

  const [intForm, setIntForm] = useState({
    entity: "",
    department: "",
    empCode: "",
    name: "",
    designation: "",
    paymentHeader: "",
    paymentAmount: "",
    incomeTax: "",
    paymentDescription: "",
    monthOfPay: "",
    dateOfPay: "",
    bankId: "",
    remarks: "",
  });

  const [osForm, setOsForm] = useState({
    invoiceAvailable: "No",
    invoiceId: "",
    noOfEmployees: "",
    amountPaid: "",
    incomeTaxOs: "",
    datePaid: "",
    bankIdOs: "",
    payHeadOs: "",
    paymentDetailsOs: "",
    isBillable: false,
    osEntity: "",
    osDepartment: "",
    osClient: "",
    ledgerName: "",
    paymentDetails: "",
    payoutMonth: "",
    osNoOfEmployees: "",
    osAmountPaid: "",
    osIncomeTax: "",
    osDatePaid: "",
    osBankId: "",
    osPayHead: "",
    osIsBillable: false,
  });

  useEffect(() => {
    if (!isOpen) return;
    fetchMasters();
  }, [isOpen]);

  const fetchMasters = async () => {
    const [e, d, c, b, ph, des, emp, it, inv] = await Promise.all([
      supabase
        .from("entity_master")
        .select("id, entity_name")
        .order("entity_name"),
      supabase
        .from("departments_master")
        .select("id, dept_code, dept_name")
        .order("dept_name"),
      supabase
        .from("clients_master")
        .select("id, client_name, ledger_name")
        .order("client_name"),
      supabase
        .from("bank_master")
        .select("id, bank_name, account_number")
        .order("bank_name"),
      supabase.from("pay_head_master").select("*").eq("is_active", true),
      supabase
        .from("designation_master")
        .select("id, designation_name")
        .order("designation_name"),
        supabase
        .from("employee_master")
        .select(
          "*, designation_master(designation_name), entity_master(entity_name), departments_master(dept_name), bank_master(bank_name)"
        )
        .order("employee_name"),
      supabase
        .from("internal_team")
        .select("id, emp_code, name, entity, department, designation, status")
        .order("name"),
      supabase
        .from("invoices")
        .select(
          "id, invoice_number, client_id, entity_id, net_in_hand, clients_master(client_name), entity_master(entity_name)"
        )
        .order("invoice_number", { ascending: false }),
    ]);
    if (!e.error) setEntities(e.data || []);
    if (!d.error) setDepartments(d.data || []);
    if (!c.error) setClients(c.data || []);
    if (!b.error) setBanks(b.data || []);
    if (!ph.error) setPayHeads(ph.data || []);
    if (!des.error) setDesignations(des.data || []);
    if (!emp.error) {
      setEmployees(
        (emp.data || []).filter((r) => {
          const code = (r.emp_code || "").toLowerCase();
          return (
            !code.startsWith("mock") &&
            !code.startsWith("test") &&
            !code.includes("_old")
          );
        })
      );
    }
    if (!it.error) {
      setInternalTeam(
        (it.data || []).filter((r) => {
          const code = (r.emp_code || "").toLowerCase();
          return !code.startsWith("mock") && !code.startsWith("test");
        })
      );
    }
    if (!inv.error) setInvoices(inv.data || []);
  };

  useEffect(() => {
    if (!intForm.empCode) return;

    const emp = employees.find(
      (e) => e.emp_code?.toUpperCase() === intForm.empCode?.toUpperCase()
    );
    if (emp) {
      setIntForm((prev) => ({
        ...prev,
        name: emp.employee_name || "",
        designation: emp.designation_master?.designation_name || "",
        department: emp.departments_master?.dept_name || "",
        bankId: emp.bank_id || "",
      }));
      return;
    }

    const it = internalTeam.find(
      (e) => e.emp_code?.toUpperCase() === intForm.empCode?.toUpperCase()
    );
    if (it) {
      const matchedDept = departments.find(
        (d) =>
          d.dept_code?.toLowerCase().trim() ===
          it.department?.toLowerCase().trim()
      );
      setIntForm((prev) => ({
        ...prev,
        name: it.name || "",
        designation: it.designation || "",
        department: matchedDept?.dept_name || it.department || "",
      }));
    }
  }, [intForm.empCode, employees, internalTeam]);

  useEffect(() => {
    if (!isOpen) {
      setSelectedOption(null);
      setSaved(false);
      setSavedRef(null);        // ← ADDED (Step 2)
      setErrors({});
      setBulkMismatch(null);
      setBulkResult(null);
      setShowViewPage(false);
      setShowOsRecords(false);
      setOsOutstanding(null);
      setIntForm({
        entity: "",
        department: "",
        empCode: "",
        name: "",
        designation: "",
        paymentHeader: "",
        paymentAmount: "",
        incomeTax: "",
        paymentDescription: "",
        monthOfPay: "",
        dateOfPay: "",
        bankId: "",
        remarks: "",
      });
      setOsForm({
        invoiceAvailable: "No",
        invoiceId: "",
        noOfEmployees: "",
        amountPaid: "",
        incomeTaxOs: "",
        datePaid: "",
        bankIdOs: "",
        payHeadOs: "",
        paymentDetailsOs: "",
        isBillable: false,
        osEntity: "",
        osDepartment: "",
        osClient: "",
        ledgerName: "",
        paymentDetails: "",
        payoutMonth: "",
        osNoOfEmployees: "",
        osAmountPaid: "",
        osIncomeTax: "",
        osDatePaid: "",
        osBankId: "",
        osPayHead: "",
        osIsBillable: false,
      });
    }
  }, [isOpen]);

  // ─── Fetch OS Outstanding ─────────────────────────────────────────────────
  const fetchOsOutstanding = async (invoiceId) => {
    if (!invoiceId) {
      setOsOutstanding(null);
      return;
    }
    setOsOutstandingLoading(true);
    try {
      const { data: inv } = await supabase
        .from("invoices")
        .select("net_in_hand")
        .eq("id", invoiceId)
        .single();

      const { data: payouts } = await supabase
        .from("os_payouts")
        .select("id, amount_paid, income_tax_deducted")
        .eq("invoice_id", invoiceId);

      const payoutIds = (payouts || []).map((p) => p.id);
      let totalBB = 0;
      if (payoutIds.length > 0) {
        const { data: bbData } = await supabase
          .from("os_payout_bouncebacks")
          .select("os_payout_id, bb_amount")
          .in("os_payout_id", payoutIds);
        totalBB = (bbData || []).reduce(
          (s, b) => s + (parseFloat(b.bb_amount) || 0),
          0
        );
      }

      const netInHand = parseFloat(inv?.net_in_hand) || 0;
      const alreadyPaid =
        (payouts || []).reduce(
          (s, p) =>
            s +
            Math.max(
              (parseFloat(p.amount_paid) || 0) -
                (parseFloat(p.income_tax_deducted) || 0),
              0
            ),
          0
        ) - totalBB;
      const remaining = netInHand - alreadyPaid;

      setOsOutstanding({ netInHand, alreadyPaid, remaining });
    } catch (e) {
      setOsOutstanding(null);
    } finally {
      setOsOutstandingLoading(false);
    }
  };

  const setInt = (field, value) => {
    setIntForm((p) => ({ ...p, [field]: value }));
    if (errors[field]) setErrors((p) => ({ ...p, [field]: "" }));
  };
  const setOs = (field, value) => {
    setOsForm((p) => ({ ...p, [field]: value }));
    if (errors[field]) setErrors((p) => ({ ...p, [field]: "" }));
  };

  const netPayment =
    (parseFloat(intForm.paymentAmount) || 0) -
    (parseFloat(intForm.incomeTax) || 0);

  const validateInternal = () => {
    const e = {};
    if (!intForm.entity) e.entity = "Required";
    if (!intForm.department) e.department = "Required";
    if (!intForm.empCode) e.empCode = "Required";
    if (!intForm.name) e.name = "Required";
    if (!intForm.paymentHeader) e.paymentHeader = "Required";
    if (!intForm.paymentAmount || parseFloat(intForm.paymentAmount) <= 0)
      e.paymentAmount = "Must be > 0";
    if (!intForm.dateOfPay) e.dateOfPay = "Required";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const validateOS = () => {
    const e = {};
    if (osForm.invoiceAvailable === "Yes") {
      if (!osForm.invoiceId) e.invoiceId = "Select an invoice";
      if (!osForm.amountPaid || parseFloat(osForm.amountPaid) <= 0)
        e.amountPaid = "Must be > 0";
      if (!osForm.datePaid) e.datePaid = "Required";
      if (!osForm.bankIdOs) e.bankIdOs = "Select bank";
    } else {
      if (!osForm.osEntity) e.osEntity = "Required";
      if (!osForm.osDepartment) e.osDepartment = "Required";
      if (!osForm.osClient) e.osClient = "Required";
      if (!osForm.paymentDetails) e.paymentDetails = "Required";
      if (!osForm.payoutMonth) e.payoutMonth = "Required";
      if (!osForm.osAmountPaid || parseFloat(osForm.osAmountPaid) <= 0)
        e.osAmountPaid = "Must be > 0";
      if (!osForm.osDatePaid) e.osDatePaid = "Required";
      if (!osForm.osBankId) e.osBankId = "Select bank";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  // ══════════════════════════════════════════════════════════════
  // BULK UPLOAD — FIXED: Fetch all & filter locally to avoid URI too long
  // ══════════════════════════════════════════════════════════════
  const handleExcelFileSelected = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (excelFileRef.current) excelFileRef.current.value = "";
    setBulkLoading(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array", cellDates: false });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json(ws, { raw: true, defval: "" });
      if (!rawRows.length) {
        alert("Excel file is empty.");
        setBulkLoading(false);
        return;
      }

      const normalizedRows = rawRows.map((row, idx) => {
        const normalized = { _rowNum: idx + 2 };
        Object.entries(row).forEach(([key, val]) => {
          const mapped = COL_MAP[normalizeHeader(key)];
          if (mapped) normalized[mapped] = val;
        });
        return normalized;
      });
      if (!normalizedRows[0].hasOwnProperty("emp_code")) {
        alert('Column "Emp Code" not found. Please use the template.');
        setBulkLoading(false);
        return;
      }

      // Build a Set of normalized (uppercase) emp codes from Excel
      const excelCodes = [
        ...new Set(
          normalizedRows
            .map((r) =>
              String(r.emp_code || "")
                .trim()
                .toUpperCase()
            )
            .filter(Boolean)
        ),
      ];

      // Create a Set for fast lookup
      const excelSet = new Set(excelCodes);

      // FIX: Fetch ALL employee_master records (no .in() filter)
      const { data: empMasterRows, error: empMasterError } = await supabase
        .from("employee_master")
        .select(
          "emp_code, employee_name, entity_master(entity_name), departments_master(dept_name), bank_master(bank_name, id), bank_id"
        );

      // FIX: Fetch ALL internal_team records (no .in() filter)
      const { data: internalTeamRows, error: internalTeamError } =
        await supabase
          .from("internal_team")
          .select("emp_code, name, entity, department, designation, status");

      // Debug logs
      console.log("Excel unique codes:", excelCodes.length);
      console.log("employee_master total:", empMasterRows?.length || 0);
      console.log("internal_team total:", internalTeamRows?.length || 0);
      if (empMasterError) console.error("empMasterError:", empMasterError);
      if (internalTeamError)
        console.error("internalTeamError:", internalTeamError);

      // FIX: Filter locally instead of using .in()
      const filteredEmpMaster = (empMasterRows || []).filter((r) =>
        excelSet.has(String(r.emp_code).trim().toUpperCase())
      );
      const filteredInternalTeam = (internalTeamRows || []).filter((r) =>
        excelSet.has(String(r.emp_code).trim().toUpperCase())
      );

      console.log("Matched employee_master:", filteredEmpMaster.length);
      console.log("Matched internal_team:", filteredInternalTeam.length);

      // Build empMap with normalized uppercase keys
      const empMap = {};
      filteredEmpMaster.forEach((r) => {
        empMap[String(r.emp_code).trim().toUpperCase()] = {
          source: "employee_master",
          ...r,
          // Ensure bank_id is populated from relation if direct column is null
          bank_id: r.bank_id || r.bank_master?.id || null,
        };
      });

      filteredInternalTeam.forEach((r) => {
        const code = String(r.emp_code).trim().toUpperCase();
        if (!empMap[code]) {
          empMap[code] = {
            source: "internal_team",
            ...r,
          };
        }
      });

      const entityMap = {};
      entities.forEach((e) => {
        entityMap[e.entity_name?.toLowerCase().trim()] = e.id;
      });
      const deptMap = {};
      departments.forEach((d) => {
        deptMap[d.dept_name?.toLowerCase().trim()] = d.id;
        deptMap[d.dept_code?.toLowerCase().trim()] = d.id;
      });
      const bankMap = {};
      banks.forEach((b) => {
        bankMap[normBank(b.bank_name)] = b.id;
      });

      pendingMasterData.current = { empMap, entityMap, deptMap, bankMap };

      const validRows = [],
        mismatchRows = [];
      normalizedRows.forEach((row) => {
        const code = String(row.emp_code || "")
          .trim()
          .toUpperCase();

        if (!code) {
          mismatchRows.push({ ...row, reason: "Empty emp_code" });
        } else if (empMap[code]) {
          validRows.push({ ...row, _empData: empMap[code] });
        } else {
          mismatchRows.push({
            ...row,
            reason: `emp_code "${code}" not in employee master or internal team`,
          });
        }
      });
      pendingValidRows.current = validRows;

      // Store file.name in bulkMismatch state
      if (mismatchRows.length > 0) {
        setBulkMismatch({
          matched: validRows.length,
          mismatches: mismatchRows,
          fileName: file.name,
        });
      } else {
        await executeUpload(
          validRows,
          pendingMasterData.current,
          [],
          file.name
        );
      }
    } catch (err) {
      alert("❌ Failed to process Excel: " + err.message);
    } finally {
      setBulkLoading(false);
    }
  };

  const handleProceedWithMatched = async () => {
    setBulkMismatch(null);
    setBulkLoading(true);
    const skippedDetails = (bulkMismatch?.mismatches || []).map((m) => ({
      emp_code: m.emp_code,
      employee_name: m.employee_name || "",
      payment_amount: parseFloat(m.payment_amount) || 0,
      rowNum: m._rowNum,
      reason: m.reason,
    }));
    await executeUpload(
      pendingValidRows.current,
      pendingMasterData.current,
      skippedDetails,
      bulkMismatch?.fileName || ""
    );
    setBulkLoading(false);
  };

  const executeUpload = async (
    validRows,
    masterData,
    existingSkipped = [],
    fileName = ""
  ) => {
    const { empMap, entityMap, deptMap, bankMap } = masterData;
    let added = 0;
    const failedDetails = [];

    // ══════════════════════════════════════════════════════════════
    // CHECK 1 — was this same file already uploaded?
    // ══════════════════════════════════════════════════════════════
    {
      const fileTotal = Number(
        validRows.reduce((s, r) => s + (parseFloat(r.payment_amount) || 0), 0).toFixed(2)
      );
      const sameFile = fileName
        ? await findSameFileBatches(fileName, validRows.length, fileTotal)
        : [];
      if (sameFile.length > 0) {
        setBulkLoading(false);
        try {
          await new Promise((resolve, reject) => {
            setConfirmModal({
              type: "duplicate",
              title: "This File Was Already Uploaded",
              confirmLabel: "Upload Again",
              rows: [
                { label: "File", value: fileName, color: "text-gray-800" },
                {
                  label: "Rows / Total",
                  value: `${validRows.length} / ₹${fileTotal.toLocaleString("en-IN")}`,
                  color: "text-gray-800",
                },
                { divider: true },
                ...sameFile.slice(0, 5).map((b) => ({
                  label: b.upload_date
                    ? new Date(b.upload_date).toLocaleString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : "Earlier",
                  value: b.batch_code,
                  color: "text-rose-600",
                  highlight: true,
                })),
              ],
              note: "A batch with the same file name, row count and total amount already exists. Uploading again creates the same payouts a second time. Cancel unless you really want that.",
              onConfirm: () => {
                setConfirmModal(null);
                resolve(true);
              },
              onCancel: () => {
                setConfirmModal(null);
                reject("user_cancelled");
              },
            });
          });
        } catch (e) {
          if (e === "user_cancelled") {
            setBulkLoading(false);
            return;
          }
          throw e;
        }
        setBulkLoading(true);
      }
    }

    // ══════════════════════════════════════════════════════════════
    // CHECK 2 — same employee + month + pay head + amount already paid?
    //           (any date, any batch) and repeats inside the file
    // ══════════════════════════════════════════════════════════════
    {
      const monthOf = (r) => monthKey(r.month_of_pay) || monthKey(r.date_of_pay);
      const dbDups = await findExistingEmployeeDuplicates(
        validRows.map((r) => ({
          emp_code: r.emp_code,
          month_key: monthOf(r),
          pay_head: r.pay_head,
          payment_amount: r.payment_amount,
        }))
      );
      const seenInFile = {};
      const keep = [];
      const dupSkipped = [];
      validRows.forEach((r) => {
        const mk = monthOf(r);
        if (!mk) {
          keep.push(r); // no month -> cannot check
          return;
        }
        const k = empDupKey({
          emp_code: r.emp_code,
          month_key: mk,
          pay_head: r.pay_head,
          payment_amount: r.payment_amount,
        });
        const base = {
          emp_code: r.emp_code,
          employee_name: r.employee_name || r._empData?.employee_name || r._empData?.name || "",
          payment_amount: parseFloat(r.payment_amount) || 0,
          rowNum: r._rowNum,
        };
        const hit = dbDups[k];
        if (hit?.length) {
          dupSkipped.push({
            ...base,
            reason: `Already paid (same month, pay head & amount): ${hit
              .slice(0, 2)
              .map((h) => h.payout_ref_no || h.bulk_batch_code)
              .join(", ")}`,
          });
        } else if (seenInFile[k] !== undefined) {
          dupSkipped.push({ ...base, reason: `Duplicate of row ${seenInFile[k]} in this file` });
        } else {
          seenInFile[k] = r._rowNum;
          keep.push(r);
        }
      });

      if (dupSkipped.length > 0) {
        setBulkLoading(false);
        try {
          await new Promise((resolve, reject) => {
            setConfirmModal({
              type: "duplicate",
              title: "Duplicate Payouts Found",
              confirmLabel:
                keep.length === 0 ? "OK — Nothing To Upload" : "Skip Duplicates & Continue",
              rows: [
                { label: "Rows in file", value: String(validRows.length), color: "text-gray-800" },
                {
                  label: "Duplicate rows",
                  value: String(dupSkipped.length),
                  color: "text-rose-600",
                  highlight: true,
                },
                { divider: true },
                ...dupSkipped.slice(0, 6).map((d) => ({
                  label: `${d.emp_code} · ₹${Number(d.payment_amount).toLocaleString("en-IN")}`,
                  value: d.reason.replace("Already paid (same month, pay head & amount): ", ""),
                  color: "text-rose-600",
                })),
                ...(dupSkipped.length > 6
                  ? [{ label: `+ ${dupSkipped.length - 6} more`, value: "see result", color: "text-gray-500" }]
                  : []),
              ],
              note: "These rows match a payout that already exists for the same employee, month, pay head and amount, so they will be SKIPPED. The rest will be uploaded. To add a genuinely separate identical payment, enter it manually.",
              onConfirm: () => {
                setConfirmModal(null);
                resolve(true);
              },
              onCancel: () => {
                setConfirmModal(null);
                reject("user_cancelled");
              },
            });
          });
        } catch (e) {
          if (e === "user_cancelled") {
            setBulkLoading(false);
            return;
          }
          throw e;
        }
        setBulkLoading(true);
        existingSkipped = [...existingSkipped, ...dupSkipped];
        validRows = keep;
        if (validRows.length === 0) {
          setBulkResult({
            added: 0,
            skipped: existingSkipped.length,
            failed: 0,
            skippedDetails: existingSkipped,
            failedDetails: [],
          });
          return;
        }
      }
    }

    // ══════════════════════════════════════════════════════════════
    // CHECK 3 — resolve bank per row. Rows that cannot resolve a bank
    //           are SKIPPED (never uploaded without a bank).
    // ══════════════════════════════════════════════════════════════
    {
      const withBank = [];
      const noBankSkipped = [];
      validRows.forEach((r) => {
        const id = resolveBankId(r, r._empData, bankMap);
        if (id) {
          r._bankId = id;
          withBank.push(r);
        } else {
          noBankSkipped.push({
            emp_code: r.emp_code,
            employee_name:
              r.employee_name ||
              r._empData?.employee_name ||
              r._empData?.name ||
              "",
            payment_amount: parseFloat(r.payment_amount) || 0,
            rowNum: r._rowNum,
            reason: r.bank_name
              ? `Bank "${r.bank_name}" not found in bank master`
              : "No bank in file and none set on employee master",
          });
        }
      });
      if (noBankSkipped.length) {
        existingSkipped = [...existingSkipped, ...noBankSkipped];
        validRows = withBank;
        if (validRows.length === 0) {
          setBulkResult({
            added: 0,
            skipped: existingSkipped.length,
            failed: 0,
            skippedDetails: existingSkipped,
            failedDetails: [],
          });
          return;
        }
      }
    }

    // ══════════════════════════════════════════════════════════════
    // BANK BALANCE CHECK FOR BULK UPLOAD
    // ══════════════════════════════════════════════════════════════

    // Build a map of bank_id → total payment amount
    const bankPaymentMap = {};
    const rowsWithoutBank = [];

    for (const row of validRows) {
      const bankId = row._bankId;
      const paymentAmount = parseFloat(row.payment_amount) || 0;

      if (bankId && paymentAmount > 0) {
        if (!bankPaymentMap[bankId]) bankPaymentMap[bankId] = 0;
        bankPaymentMap[bankId] += paymentAmount;
      } else if (!bankId && paymentAmount > 0) {
        rowsWithoutBank.push({
          emp_code: row.emp_code,
          rowNum: row._rowNum,
          paymentAmount: paymentAmount,
        });
      }
    }

    // Log for debugging
    console.log("Bulk upload bank check:", {
      totalRows: validRows.length,
      rowsWithBank: Object.keys(bankPaymentMap).length,
      rowsWithoutBank: rowsWithoutBank.length,
      bankPaymentMap: bankPaymentMap,
    });

    // Check each bank's balance
    for (const [bankId, totalPayment] of Object.entries(bankPaymentMap)) {
      try {
        const { data: bank, error: bankErr } = await supabase
          .from("bank_master")
          .select("id, opening_balance, bank_name")
          .eq("id", bankId)
          .maybeSingle();

        if (bankErr) {
          console.error("Bank fetch error for", bankId, bankErr);
          continue;
        }

        if (!bank) {
          console.warn("Bank not found for ID:", bankId);
          continue;
        }

        const { data: entries, error: entriesErr } = await supabase
          .from("bank_entries")
          .select("amount, type, is_deleted")
          .eq("bank_id", bankId)
          .eq("is_deleted", false);

        if (entriesErr) {
          console.error("Bank entries fetch error for", bankId, entriesErr);
          continue;
        }

        const opening = Number(bank.opening_balance || 0);
        const movement = (entries || []).reduce((sum, e) => {
          const amt = Number(e.amount || 0);
          return String(e.type).toLowerCase() === "debit" ? sum - amt : sum + amt;
        }, 0);
        const currentBalance = opening + movement;

        console.log(`Bank ${bank.bank_name} balance check:`, {
          opening,
          movement,
          currentBalance,
          totalPayment,
          exceeds: totalPayment > currentBalance,
        });

        if (totalPayment > currentBalance) {
          const shortfall = totalPayment - currentBalance;
          setBulkLoading(false);

          try {
            await new Promise((resolve, reject) => {
              setConfirmModal({
                type: "bank",
                rows: [
                  {
                    label: "Upload Type",
                    value: "Bulk Upload",
                    color: "text-gray-800",
                  },
                  {
                    label: "Bank",
                    value: bank.bank_name || "Bank",
                    color: "text-gray-800",
                  },
                  { divider: true },
                  {
                    label: "Current Balance",
                    value: `₹${Number(currentBalance).toLocaleString("en-IN")}`,
                    color: "text-gray-800",
                  },
                  {
                    label: "Total Payment",
                    value: `₹${totalPayment.toLocaleString("en-IN")}`,
                    color: "text-rose-600",
                    highlight: true,
                  },
                  {
                    label: "Shortfall",
                    value: `₹${shortfall.toLocaleString("en-IN")}`,
                    color: "text-rose-700",
                    highlight: true,
                  },
                ],
                note: `Bulk upload total exceeds the current bank balance by ₹${shortfall.toLocaleString("en-IN")}. Proceed anyway or cancel to abort.`,
                onConfirm: () => {
                  setConfirmModal(null);
                  resolve(true);
                },
                onCancel: () => {
                  setConfirmModal(null);
                  reject("user_cancelled");
                },
              });
            });
          } catch (e) {
            if (e === "user_cancelled") {
              setBulkLoading(false);
              return; // Abort upload
            }
            throw e;
          }
          setBulkLoading(true);
        }
      } catch (err) {
        console.error("Bank balance check failed for bank", bankId, ":", err.message || err);
        // Continue with upload even if check fails (non-blocking)
      }
    }

    // ── Generate batch code and create batch record (only after all checks pass) ──
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, "0");
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const yyyy = now.getFullYear();
    const batchCode = `BULK_${dd}${mm}${yyyy}_${Date.now()
      .toString()
      .slice(-4)}`;
    const totalAmount = validRows.reduce(
      (s, r) => s + (parseFloat(r.payment_amount) || 0),
      0
    );

    const { data: batchRow, error: batchErr } = await supabase
      .from("bulk_upload_batches")
      .insert({
        batch_code: batchCode,
        file_name: fileName,
        employee_count: validRows.length,
        total_amount: totalAmount,
        upload_date: now.toISOString(),
      })
      .select()
      .single();

    if (batchErr) {
      alert("Failed to create batch record: " + batchErr.message);
      return;
    }

    for (const row of validRows) {
      try {
        const emp = row._empData;
        const entityName = (
          row.entity ||
          emp?.entity_master?.entity_name ||
          emp?.entity ||
          ""
        )
          .toLowerCase()
          .trim();
        const entityId = entityMap[entityName] || null;
        const deptName = (
          row.department ||
          emp?.departments_master?.dept_name ||
          emp?.department ||
          ""
        )
          .toLowerCase()
          .trim();
        const deptId = deptMap[deptName] || null;
        const bankId = row._bankId;
        const paymentAmount = parseFloat(row.payment_amount) || 0;
        const incomeTax = parseFloat(row.income_tax_deducted) || 0;
        const netPay = Math.max(paymentAmount - incomeTax, 0);
        let monthOfPay = null;
        if (row.month_of_pay) {
          const m = excelDateToString(row.month_of_pay);
          if (m) monthOfPay = m.slice(0, 7) + "-01";
        }
        const dateOfPay = excelDateToString(row.date_of_pay);
        if (!dateOfPay)
          throw new Error("Invalid date_of_pay: " + row.date_of_pay);

        // Added batch columns to payload
        const payload = {
          emp_code: String(row.emp_code).trim(),
          employee_name:
            row.employee_name || emp?.employee_name || emp?.name || "",
          designation: row.designation || "",
          entity_id: entityId,
          department_id: deptId,
          pay_head: row.pay_head || "",
          payment_description: row.payment_description || "",
          payment_amount: paymentAmount,
          income_tax_deducted: incomeTax,
          net_payment: netPay,
          month_of_pay: monthOfPay,
          date_of_pay: dateOfPay,
          bank_id: bankId,
          bank_name:
            banks.find((b) => b.id === bankId)?.bank_name ||
            row.bank_name ||
            emp?.bank_master?.bank_name ||
            "",
          remarks: row.remarks || "",
          entry_type: "bulk",
          bulk_batch_id: batchRow.id,
          bulk_batch_code: batchCode,
          bulk_file_name: fileName,
          bulk_upload_date: now.toISOString(),
        };
        const { error: insertErr } = await supabase
          .from("employee_expense_payouts")
          .insert([payload]);
        if (insertErr) throw insertErr;
        if (incomeTax > 0) {
          await supabase.from("statutory_liabilities").insert([
            {
              source_type: "salary",
              statutory_type: "TDS",
              entity:
                row.entity ||
                emp?.entity_master?.entity_name ||
                emp?.entity ||
                "",
              amount: incomeTax,
              status: "pending",
            },
          ]);
        }
        added++;
      } catch (err) {
        failedDetails.push({
          emp_code: row.emp_code,
          employee_name: row.employee_name || "",
          rowNum: row._rowNum,
          error: err.message,
        });
      }
    }
    setBulkResult({
      added,
      skipped: existingSkipped.length,
      failed: failedDetails.length,
      skippedDetails: existingSkipped,
      failedDetails,
    });
    if (added > 0) onSaved?.();
  };

  // ══════════════════════════════════════════════════════════════
  // OS BULK UPLOAD
  // ══════════════════════════════════════════════════════════════
  const executeOsUpload = async (validRows, fileName, skippedDetails = []) => {
    let added = 0;
    const failedDetails = [];
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, "0");
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const yyyy = now.getFullYear();
    const batchCode = `OS_BULK_${dd}${mm}${yyyy}_${Date.now()
      .toString()
      .slice(-4)}`;
    const totalAmount = validRows.reduce(
      (s, r) => s + (parseFloat(r.amount_paid) || 0),
      0
    );

    const { data: batchRow, error: batchErr } = await supabase
      .from("bulk_upload_batches")
      .insert({
        batch_code: batchCode,
        batch_type: "os_payout",
        file_name: fileName,
        employee_count: validRows.length,
        total_amount: totalAmount,
        upload_date: now.toISOString(),
      })
      .select()
      .single();

    if (batchErr) {
      alert("Failed to create batch record: " + batchErr.message);
      return;
    }

    for (const row of validRows) {
      try {
        const inv = row._invoice;
        const payDate = excelDateToString(row.date_paid);
        if (!payDate) throw new Error("Invalid or missing date_paid");

        const payload = {
          invoice_id: inv.id,
          entity_id: inv.entity_id || null,
          client_id: inv.client_id || null,
          pay_head: row.pay_head || "",
          payment_details: row.payment_details || "",
          amount_paid: parseFloat(row.amount_paid) || 0,
          income_tax_deducted: parseFloat(row.income_tax_deducted) || 0,
          employee_count: parseInt(row.employee_count) || 0,
          payment_date: payDate,
          bank_id: row._bankId,
          bank_name: row._bankName,
          is_billable: false,
          entry_type: "bulk",
          bulk_batch_id: batchRow.id,
          bulk_batch_code: batchCode,
          bulk_file_name: fileName,
          bulk_upload_date: now.toISOString(),
          remarks: row.remarks || "",
        };

        const { error: insertErr } = await supabase
          .from("os_payouts")
          .insert([payload]);
        if (insertErr) throw insertErr;
        added++;
      } catch (err) {
        failedDetails.push({
          emp_code: row.invoice_number,
          employee_name: row.payment_details || "",
          rowNum: row._rowNum,
          error: err.message,
        });
      }
    }

    setOsBulkResult({
      added,
      skipped: skippedDetails.length,
      failed: failedDetails.length,
      skippedDetails,
      failedDetails,
    });

    if (added > 0) onSaved?.();
  };

  const handleOsExcelFileSelected = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (osExcelFileRef.current) osExcelFileRef.current.value = "";
    setOsBulkLoading(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array", cellDates: false });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json(ws, { raw: true, defval: "" });
      if (!rawRows.length) {
        alert("Excel file is empty.");
        setOsBulkLoading(false);
        return;
      }

      const normalizedRows = rawRows.map((row, idx) => {
        const normalized = { _rowNum: idx + 2 };
        Object.entries(row).forEach(([key, val]) => {
          const mapped = OS_COL_MAP[normalizeHeader(key)];
          if (mapped) normalized[mapped] = val;
        });
        return normalized;
      });

      if (!normalizedRows[0].hasOwnProperty("invoice_number")) {
        alert('Column "Invoice Number" not found. Please use the template.');
        setOsBulkLoading(false);
        return;
      }

      const invoiceMap = {};
      invoices.forEach((inv) => {
        invoiceMap[String(inv.invoice_number).trim().toLowerCase()] = inv;
      });

      const bankMap = {};
      banks.forEach((b) => {
        bankMap[normBank(b.bank_name)] = b;
      });

      const validRows = [];
      const failedRows = [];

      for (const row of normalizedRows) {
        const invNum = String(row.invoice_number || "").trim();
        const invKey = invNum.toLowerCase();
        const invoice = invoiceMap[invKey];

        if (!invNum) {
          failedRows.push({ ...row, reason: "Empty invoice number" });
          continue;
        }
        if (!invoice) {
          failedRows.push({ ...row, reason: `Invoice "${invNum}" not found` });
          continue;
        }

        const amt = parseFloat(row.amount_paid) || 0;
        if (amt <= 0) {
          failedRows.push({ ...row, reason: "Amount must be > 0" });
          continue;
        }

        const { data: existingPayouts } = await supabase
          .from("os_payouts")
          .select("amount_paid, income_tax_deducted")
          .eq("invoice_id", invoice.id);

        const alreadyPaid = (existingPayouts || []).reduce(
          (s, p) =>
            s +
            (parseFloat(p.amount_paid) || 0) -
            (parseFloat(p.income_tax_deducted) || 0),
          0
        );
        const remaining = (parseFloat(invoice.net_in_hand) || 0) - alreadyPaid;

        if (amt > remaining) {
          failedRows.push({
            ...row,
            reason: `Exceeds OS remaining by ₹${(
              amt - remaining
            ).toLocaleString("en-IN")} (Invoice: ${invNum})`,
          });
          continue;
        }

        const bankName = normBank(row.bank_name);
        const bankId = bankMap[bankName]?.id || null;

        validRows.push({
          ...row,
          _invoice: invoice,
          _bankId: bankId,
          _bankName: bankMap[bankName]?.bank_name || row.bank_name || "",
          _bankNameRaw: bankName, // store for debug
        });
      }

      if (failedRows.length > 0 && validRows.length === 0) {
        setOsBulkResult({
          added: 0,
          skipped: 0,
          failed: failedRows.length,
          skippedDetails: [],
          failedDetails: failedRows.map((r) => ({
            emp_code: r.invoice_number,
            employee_name: r.payment_details || "",
            rowNum: r._rowNum,
            error: r.reason,
          })),
        });
        setOsBulkLoading(false);
        return;
      }

      if (failedRows.length > 0) {
        const proceed = window.confirm(
          `${validRows.length} rows valid, ${
            failedRows.length
          } rows failed.\n\nFailed rows:\n${failedRows
            .map((f) => `Row ${f._rowNum}: ${f.reason}`)
            .join("\n")}\n\nProceed with valid rows only?`
        );
        if (!proceed) {
          setOsBulkLoading(false);
          return;
        }
      }

      // ══════════════════════════════════════════════════════════════
      // DUPLICATE CHECK FOR OS BULK UPLOAD (vs database + within the file)
      // ══════════════════════════════════════════════════════════════
      const osSkippedDetails = [];
      {
        const keyRows = validRows.map((r) => ({
          invoice_id: r._invoice?.id || null,
          client_id: r._invoice?.client_id || null,
          bank_id: r._bankId || null,
          payment_date: excelDateToString(r.date_paid),
          amount_paid: parseFloat(r.amount_paid) || 0,
        }));
        const dbDups = await findExistingOsDuplicates(keyRows);
        const seenInFile = {};
        const skipIdx = new Set();

        validRows.forEach((r, i) => {
          const k = osDupKey(keyRows[i]);
          const dbHit = dbDups[k];
          if (dbHit?.length) {
            skipIdx.add(i);
            osSkippedDetails.push({
              emp_code: r.invoice_number,
              employee_name: r.payment_details || "",
              rowNum: r._rowNum,
              reason: `Duplicate of existing payout ${dbHit
                .map((h) => h.payout_ref_no)
                .join(", ")}`,
              payment_amount: keyRows[i].amount_paid,
            });
          } else if (seenInFile[k] !== undefined) {
            skipIdx.add(i);
            osSkippedDetails.push({
              emp_code: r.invoice_number,
              employee_name: r.payment_details || "",
              rowNum: r._rowNum,
              reason: `Duplicate of row ${seenInFile[k]} in this file`,
              payment_amount: keyRows[i].amount_paid,
            });
          } else {
            seenInFile[k] = r._rowNum;
          }
        });

        if (skipIdx.size > 0) {
          try {
            await new Promise((resolve, reject) => {
              setConfirmModal({
                type: "duplicate",
                confirmLabel:
                  skipIdx.size === validRows.length
                    ? "OK — Nothing To Upload"
                    : "Skip Duplicates & Continue",
                rows: [
                  {
                    label: "Rows in file",
                    value: String(validRows.length),
                    color: "text-gray-800",
                  },
                  {
                    label: "Duplicate rows",
                    value: String(skipIdx.size),
                    color: "text-rose-600",
                    highlight: true,
                  },
                  { divider: true },
                  ...osSkippedDetails.slice(0, 6).map((d) => ({
                    label: `Row ${d.rowNum} · ₹${Number(
                      d.payment_amount
                    ).toLocaleString("en-IN")}`,
                    value: d.reason.replace("Duplicate of ", ""),
                    color: "text-rose-600",
                  })),
                  ...(osSkippedDetails.length > 6
                    ? [
                        {
                          label: `+ ${osSkippedDetails.length - 6} more`,
                          value: "see result",
                          color: "text-gray-500",
                        },
                      ]
                    : []),
                ],
                note: "These rows match an existing payout (same invoice, bank, date and amount) and will be SKIPPED. Remaining rows will be uploaded. To save a genuinely separate identical payment, add it manually.",
                onConfirm: () => {
                  setConfirmModal(null);
                  resolve(true);
                },
                onCancel: () => {
                  setConfirmModal(null);
                  reject("user_cancelled");
                },
              });
            });
          } catch (e) {
            if (e === "user_cancelled") {
              setOsBulkLoading(false);
              return;
            }
            throw e;
          }
          for (let i = validRows.length - 1; i >= 0; i--) {
            if (skipIdx.has(i)) validRows.splice(i, 1);
          }
          if (validRows.length === 0) {
            setOsBulkResult({
              added: 0,
              skipped: osSkippedDetails.length,
              failed: 0,
              skippedDetails: osSkippedDetails,
              failedDetails: [],
            });
            setOsBulkLoading(false);
            return;
          }
        }
      }

      // ══════════════════════════════════════════════════════════════
      // WARN: rows whose bank cannot be found (no bank = no bank debit!)
      // ══════════════════════════════════════════════════════════════
      {
        const osNoBank = validRows.filter((r) => !r._bankId);
        if (osNoBank.length > 0) {
          const unknownNames = [...new Set(osNoBank.map((r) => String(r.bank_name || "").trim() || "(blank)"))];
          const noBankTotal = osNoBank.reduce((s, r) => s + (parseFloat(r.amount_paid) || 0), 0);
          setOsBulkLoading(false);
          try {
            await new Promise((resolve, reject) => {
              setConfirmModal({
                type: "nobank",
                confirmLabel: "Upload Without Bank",
                rows: [
                  { label: "Rows without a bank", value: `${osNoBank.length} of ${validRows.length}`, color: "text-rose-600", highlight: true },
                  { label: "Amount", value: `₹${noBankTotal.toLocaleString("en-IN")}`, color: "text-rose-600" },
                  { divider: true },
                  ...unknownNames.slice(0, 3).map((n) => ({ label: "Not recognised", value: n, color: "text-gray-800" })),
                ],
                note: `These payouts would be saved WITHOUT a bank: no bank debit is created and the bank balance will not change. Cancel and correct the Bank Name column in your file. Valid banks: ${banks
                  .map((b) => b.bank_name)
                  .join(", ")}.`,
                onConfirm: () => {
                  setConfirmModal(null);
                  resolve(true);
                },
                onCancel: () => {
                  setConfirmModal(null);
                  reject("user_cancelled");
                },
              });
            });
          } catch (e) {
            if (e === "user_cancelled") {
              setOsBulkLoading(false);
              return;
            }
            throw e;
          }
          setOsBulkLoading(true);
        }
      }

      // Group total payment amount by bank_id
      const osBankPaymentMap = {};
      const osRowsWithoutBank = [];

      for (const row of validRows) {
        const bankId = row._bankId;
        const amountPaid = parseFloat(row.amount_paid) || 0;

        if (bankId && amountPaid > 0) {
          if (!osBankPaymentMap[bankId]) osBankPaymentMap[bankId] = 0;
          osBankPaymentMap[bankId] += amountPaid;
        } else if (!bankId && amountPaid > 0) {
          osRowsWithoutBank.push({
            invoice_number: row.invoice_number,
            rowNum: row._rowNum,
            amountPaid: amountPaid,
          });
        }
      }

      // Debug log
      console.log("OS bulk upload bank check:", {
        totalRows: validRows.length,
        rowsWithBank: Object.keys(osBankPaymentMap).length,
        rowsWithoutBank: osRowsWithoutBank.length,
        osBankPaymentMap: osBankPaymentMap,
      });

      // Check each bank's balance
      for (const [bankId, totalPayment] of Object.entries(osBankPaymentMap)) {
        try {
          const { data: bank, error: bankErr } = await supabase
            .from("bank_master")
            .select("id, opening_balance, bank_name")
            .eq("id", bankId)
            .maybeSingle();

          if (bankErr) {
            console.error("Bank fetch error for", bankId, bankErr);
            continue;
          }

          if (!bank) {
            console.warn("Bank not found for ID:", bankId);
            continue;
          }

          const { data: entries, error: entriesErr } = await supabase
            .from("bank_entries")
            .select("amount, type, is_deleted")
            .eq("bank_id", bankId)
            .eq("is_deleted", false);

          if (entriesErr) {
            console.error("Bank entries fetch error for", bankId, entriesErr);
            continue;
          }

          const opening = Number(bank.opening_balance || 0);
          const movement = (entries || []).reduce((sum, e) => {
            const amt = Number(e.amount || 0);
            return String(e.type).toLowerCase() === "debit" ? sum - amt : sum + amt;
          }, 0);
          const currentBalance = opening + movement;

          console.log(`OS Bank ${bank.bank_name} balance check:`, {
            opening,
            movement,
            currentBalance,
            totalPayment,
            exceeds: totalPayment > currentBalance,
          });

          if (totalPayment > currentBalance) {
            const shortfall = totalPayment - currentBalance;
            setOsBulkLoading(false);

            try {
              await new Promise((resolve, reject) => {
                setConfirmModal({
                  type: "bank",
                  rows: [
                    {
                      label: "Upload Type",
                      value: "OS Bulk Upload",
                      color: "text-gray-800",
                    },
                    {
                      label: "Bank",
                      value: bank.bank_name || "Bank",
                      color: "text-gray-800",
                    },
                    { divider: true },
                    {
                      label: "Current Balance",
                      value: `₹${Number(currentBalance).toLocaleString("en-IN")}`,
                      color: "text-gray-800",
                    },
                    {
                      label: "Total Payment",
                      value: `₹${totalPayment.toLocaleString("en-IN")}`,
                      color: "text-rose-600",
                      highlight: true,
                    },
                    {
                      label: "Shortfall",
                      value: `₹${shortfall.toLocaleString("en-IN")}`,
                      color: "text-rose-700",
                      highlight: true,
                    },
                  ],
                  note: `OS bulk upload total exceeds the current bank balance by ₹${shortfall.toLocaleString("en-IN")}. Proceed anyway or cancel to abort.`,
                  onConfirm: () => {
                    setConfirmModal(null);
                    resolve(true);
                  },
                  onCancel: () => {
                    setConfirmModal(null);
                    reject("user_cancelled");
                  },
                });
              });
            } catch (e) {
              if (e === "user_cancelled") {
                setOsBulkLoading(false);
                return; // Abort upload
              }
              throw e;
            }
            setOsBulkLoading(true);
          }
        } catch (err) {
          console.error("OS bank balance check failed for bank", bankId, ":", err.message || err);
          // Continue with upload even if check fails (non-blocking)
        }
      }

      await executeOsUpload(validRows, file.name, osSkippedDetails);
    } catch (err) {
      alert("❌ Failed to process OS Excel: " + err.message);
    } finally {
      setOsBulkLoading(false);
    }
  };

  // ── Save Internal ──
  const saveInternal = async () => {
    if (!validateInternal()) return;
    setLoading(true);
    try {
      // Non-blocking bank balance warning
      if (intForm.bankId && (parseFloat(intForm.paymentAmount) || 0) > 0) {
        try {
          const { data: bank } = await supabase
            .from("bank_master")
            .select("id,opening_balance,bank_name")
            .eq("id", intForm.bankId)
            .maybeSingle();
          const { data: entries } = await supabase
            .from("bank_entries")
            .select("amount,type,is_deleted")
            .eq("bank_id", intForm.bankId)
            .eq("is_deleted", false);
          const opening = Number(bank?.opening_balance || 0);
          const movement = (entries || []).reduce((sum, e) => {
            const amt = Number(e.amount || 0);
            return String(e.type).toLowerCase() === "debit"
              ? sum - amt
              : sum + amt;
          }, 0);
          const currentBalance = opening + movement;
          const payAmt = Number(parseFloat(intForm.paymentAmount) || 0);
          if (payAmt > currentBalance) {
            const shortfall = payAmt - currentBalance;
            setLoading(false);
            try {
              await new Promise((resolve, reject) => {
                setConfirmModal({
                  type: "bank",
                  rows: [
                    {
                      label: "Bank",
                      value: bank?.bank_name || "Selected Bank",
                      color: "text-gray-800",
                    },
                    { divider: true },
                    {
                      label: "Current Balance",
                      value: `₹${Number(currentBalance).toLocaleString("en-IN")}`,
                      color: "text-gray-800",
                    },
                    {
                      label: "Payment Amount",
                      value: `₹${payAmt.toLocaleString("en-IN")}`,
                      color: "text-rose-600",
                      highlight: true,
                    },
                    {
                      label: "Shortfall",
                      value: `₹${shortfall.toLocaleString("en-IN")}`,
                      color: "text-rose-700",
                      highlight: true,
                    },
                  ],
                  note: "Payment exceeds the current bank balance. Proceed anyway or go back to fix.",
                  onConfirm: () => {
                    setConfirmModal(null);
                    resolve(true);
                  },
                  onCancel: () => {
                    setConfirmModal(null);
                    reject("user_cancelled");
                  },
                });
              });
            } catch (e) {
              if (e === "user_cancelled") {
                setLoading(false);
                return;
              }
              throw e;
            }
            setLoading(true);
          }
        } catch (err) {
          console.debug("Bank balance check failed:", err.message || err);
        }
      }
      const payload = {
        entity_id:
          entities.find((e) => e.entity_name === intForm.entity)?.id || null,
        department_id:
          departments.find((d) => d.dept_name === intForm.department)?.id ||
          null,
        emp_code: intForm.empCode,
        employee_name: intForm.name,
        designation: intForm.designation,
        pay_head: intForm.paymentHeader,
        payment_description: intForm.paymentDescription,
        payment_amount: parseFloat(intForm.paymentAmount) || 0,
        income_tax_deducted: parseFloat(intForm.incomeTax) || 0,
        net_payment: Math.max(netPayment, 0),
        month_of_pay: intForm.monthOfPay ? intForm.monthOfPay + "-01" : null,
        date_of_pay: intForm.dateOfPay,
        bank_id: intForm.bankId || null,
        bank_name:
          banks.find((b) => b.id === intForm.bankId)?.bank_name || null,
        remarks: intForm.remarks,
        entry_type: "single",
      };
      const { data: savedPayment, error } = await supabase
        .from("employee_expense_payouts")
        .insert([payload])
        .select()
        .single();
      if (error) throw error;

      if ((parseFloat(intForm.incomeTax) || 0) > 0) {
        await supabase.from("statutory_liabilities").insert([
          {
            source_type: "salary",
            source_id: savedPayment.id,
            statutory_type: "TDS",
            entity: intForm.entity,
            amount: parseFloat(intForm.incomeTax),
            status: "pending",
          },
        ]);
      }
      setSaved(true);
      setTimeout(() => {
        onSaved?.();
        onClose();
      }, 1200);
    } catch (err) {
      alert("Error: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  // ══════════════════════════════════════════════════════════════
  // SAVE OS
  // ══════════════════════════════════════════════════════════════
  const saveOS = async () => {
    if (!validateOS()) return;
    setLoading(true);
    try {
      let payload;

      if (osForm.invoiceAvailable === "Yes") {
        const inv = invoices.find((i) => i.id === osForm.invoiceId);

        // ── Hard block: Amount Paid cannot exceed OS Amt Difference ──
        if (inv?.net_in_hand > 0) {
          const { data: existingPayouts } = await supabase
            .from("os_payouts")
            .select("amount_paid, bounce_back_amount, income_tax_deducted")
            .eq("invoice_id", osForm.invoiceId);

          const alreadyPaid = (existingPayouts || []).reduce(
            (s, p) =>
              s +
              Math.max(
                (Number(p.amount_paid) || 0) -
                  (Number(p.bounce_back_amount) || 0) -
                  (Number(p.income_tax_deducted) || 0),
                0
              ),
            0
          );

          const thisAmount = parseFloat(osForm.amountPaid) || 0;
          const remaining = Number(inv.net_in_hand) - alreadyPaid;

          if (thisAmount > remaining) {
            const excess = thisAmount - remaining;
            setLoading(false);
            try {
              await new Promise((resolve, reject) => {
                setConfirmModal({
                  type: "os",
                  rows: [
                    {
                      label: "Invoice Net in Hand",
                      value: `₹${Number(inv.net_in_hand).toLocaleString(
                        "en-IN"
                      )}`,
                      color: "text-gray-800",
                    },
                    {
                      label: "Already Paid (net)",
                      value: `−₹${alreadyPaid.toLocaleString("en-IN")}`,
                      color: "text-rose-600",
                    },
                    { divider: true },
                    {
                      label: "Remaining Allowed",
                      value: `₹${remaining.toLocaleString("en-IN")}`,
                      color: "text-emerald-600",
                      highlight: true,
                    },
                    {
                      label: "You Entered",
                      value: `₹${thisAmount.toLocaleString("en-IN")}`,
                      color: "text-amber-600",
                      highlight: true,
                    },
                    {
                      label: "Excess",
                      value: `₹${excess.toLocaleString("en-IN")}`,
                      color: "text-rose-600",
                      highlight: true,
                    },
                  ],
                  note: "This exceeds the OS amount difference. Proceed anyway or go back to fix.",
                  onConfirm: () => {
                    setConfirmModal(null);
                    resolve(true);
                  },
                  onCancel: () => {
                    setConfirmModal(null);
                    reject("user_cancelled");
                  },
                });
              });
            } catch (e) {
              if (e === "user_cancelled") {
                setErrors((p) => ({
                  ...p,
                  amountPaid: `⛔ Exceeds OS Amt Difference. Max allowed: ₹${remaining.toLocaleString(
                    "en-IN"
                  )} — You entered: ₹${thisAmount.toLocaleString("en-IN")}`,
                }));
                return;
              }
              throw e;
            }
            setErrors((p) => ({ ...p, amountPaid: "" }));
            setLoading(true);
          }
        }

        payload = {
          invoice_id: osForm.invoiceId || null,
          entity_id: inv?.entity_id || null,
          department_id: null,
          client_id: inv?.client_id || null,
          ledger_name: null,
          pay_head: osForm.payHeadOs,
          payment_details: osForm.paymentDetailsOs,
          payout_month: null,
          employee_count: parseInt(osForm.noOfEmployees) || 0,
          amount_paid: parseFloat(osForm.amountPaid) || 0,
          income_tax_deducted: parseFloat(osForm.incomeTaxOs) || 0,
          is_billable: osForm.isBillable,
          payment_date: osForm.datePaid,
          bank_id: osForm.bankIdOs || null,
          bank_name:
            banks.find((b) => b.id === osForm.bankIdOs)?.bank_name || null,
          remarks: "",
        };
      } else {
        const client = clients.find((c) => c.client_name === osForm.osClient);

        payload = {
          invoice_id: null,
          entity_id:
            entities.find((e) => e.entity_name === osForm.osEntity)?.id || null,
          department_id:
            departments.find((d) => d.dept_name === osForm.osDepartment)?.id ||
            null,
          client_id: client?.id || null,
          ledger_name: osForm.ledgerName,
          pay_head: osForm.osPayHead,
          payment_details: osForm.paymentDetails,
          payout_month: osForm.payoutMonth ? osForm.payoutMonth + "-01" : null,
          employee_count: parseInt(osForm.osNoOfEmployees) || 0,
          amount_paid: parseFloat(osForm.osAmountPaid) || 0,
          income_tax_deducted: parseFloat(osForm.osIncomeTax) || 0,
          is_billable: osForm.osIsBillable,
          payment_date: osForm.osDatePaid,
          bank_id: osForm.osBankId || null,
          bank_name:
            banks.find((b) => b.id === osForm.osBankId)?.bank_name || null,
          remarks: "",
        };
      }

      // ── Duplicate check: same invoice + bank + date + amount already saved? ──
      {
        const dupMap = await findExistingOsDuplicates([payload]);
        const dupHits = dupMap[osDupKey(payload)] || [];
        if (dupHits.length > 0) {
          setLoading(false);
          try {
            await new Promise((resolve, reject) => {
              setConfirmModal({
                type: "duplicate",
                confirmLabel: "Save Anyway",
                rows: [
                  {
                    label: "Amount",
                    value: `₹${Number(payload.amount_paid).toLocaleString("en-IN")}`,
                    color: "text-gray-800",
                  },
                  {
                    label: "Payment Date",
                    value: payload.payment_date,
                    color: "text-gray-800",
                  },
                  { divider: true },
                  ...dupHits.slice(0, 5).map((h) => ({
                    label: `Existing (${h.entry_type || "single"})`,
                    value: h.payout_ref_no,
                    color: "text-rose-600",
                    highlight: true,
                  })),
                ],
                note: "A payout with the same invoice, bank, date and amount already exists. If this is the same payment, cancel. Save only if this is a genuinely separate payment.",
                onConfirm: () => {
                  setConfirmModal(null);
                  resolve(true);
                },
                onCancel: () => {
                  setConfirmModal(null);
                  reject("user_cancelled");
                },
              });
            });
          } catch (e) {
            if (e === "user_cancelled") return;
            throw e;
          }
          setLoading(true);
          payload.duplicate_override = true; // user knowingly confirmed
        }
      }

      // Non-blocking bank balance warning for OS payout
      try {
        const bankIdForOs = payload.bank_id;
        const osAmt = Number(payload.amount_paid || 0);
        if (bankIdForOs && osAmt > 0) {
          const { data: bank } = await supabase
            .from("bank_master")
            .select("id,opening_balance,bank_name")
            .eq("id", bankIdForOs)
            .maybeSingle();
          const { data: entries } = await supabase
            .from("bank_entries")
            .select("amount,type,is_deleted")
            .eq("bank_id", bankIdForOs)
            .eq("is_deleted", false);
          const opening = Number(bank?.opening_balance || 0);
          const movement = (entries || []).reduce((sum, e) => {
            const amt = Number(e.amount || 0);
            return String(e.type).toLowerCase() === "debit"
              ? sum - amt
              : sum + amt;
          }, 0);
          const currentBalance = opening + movement;
          if (osAmt > currentBalance) {
            const shortfall = osAmt - currentBalance;
            setLoading(false);
            try {
              await new Promise((resolve, reject) => {
                setConfirmModal({
                  type: "bank",
                  rows: [
                    {
                      label: "Bank",
                      value: bank?.bank_name || "Selected Bank",
                      color: "text-gray-800",
                    },
                    { divider: true },
                    {
                      label: "Current Balance",
                      value: `₹${Number(currentBalance).toLocaleString(
                        "en-IN"
                      )}`,
                      color: "text-gray-800",
                    },
                    {
                      label: "Payment Amount",
                      value: `₹${osAmt.toLocaleString("en-IN")}`,
                      color: "text-rose-600",
                      highlight: true,
                    },
                    {
                      label: "Shortfall",
                      value: `₹${shortfall.toLocaleString("en-IN")}`,
                      color: "text-rose-700",
                      highlight: true,
                    },
                  ],
                  note: "Payment exceeds the current bank balance. Proceed anyway or go back to fix.",
                  onConfirm: () => {
                    setConfirmModal(null);
                    resolve(true);
                  },
                  onCancel: () => {
                    setConfirmModal(null);
                    reject("user_cancelled");
                  },
                });
              });
            } catch (e) {
              if (e === "user_cancelled") return;
              throw e;
            }
            setLoading(true);
          }
        }
      } catch (err) {
        console.debug("Bank balance check failed:", err.message || err);
      }

      const { data: savedPayout, error: payoutErr } = await supabase
        .from("os_payouts")
        .insert([payload])
        .select()
        .single();
      if (payoutErr) throw payoutErr;

      const taxAmt =
        parseFloat(
          osForm.invoiceAvailable === "Yes"
            ? osForm.incomeTaxOs
            : osForm.osIncomeTax
        ) || 0;
      if (taxAmt > 0) {
        await supabase.from("statutory_liabilities").insert([
          {
            source_type: "os_payout",
            source_id: savedPayout.id,
            statutory_type: "TDS",
            entity: osForm.osEntity || "",
            amount: taxAmt,
            status: "pending",
          },
        ]);
      }

      setSaved(true);
      if (osForm.invoiceAvailable === "No") {
        setSavedRef(savedPayout.payout_ref_no); // keep modal open so the ref can be copied
      } else {
        setTimeout(() => {
          onSaved?.();
          onClose();
        }, 1200);
      }
    } catch (err) {
      alert("Error: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const internalHeads = payHeads
    .filter((p) => p.payout_type === "INTERNAL")
    .map((p) => p.name);
  const osHeads = payHeads
    .filter((p) => p.payout_type === "OS")
    .map((p) => p.name);
  const intPayHeadOptions =
    internalHeads.length > 0 ? internalHeads : INTERNAL_PAY_HEADS;
  const osPayHeadOptions = osHeads.length > 0 ? osHeads : OS_PAY_HEADS;

  if (showViewPage) {
    return <ExpenseRecordsView onClose={() => setShowViewPage(false)} />;
  }

  if (showOsRecords) {
    return (
      <OsPayoutRecordsView
        onClose={() => setShowOsRecords(false)}
        onChanged={() => onSaved?.()}
      />
    );
  }

  // ─── OPTION SELECTION ──────────────────────────────────────────────────────
  const OptionSelection = () => (
    <div className="p-8">
      <div className="text-center mb-8">
        <h3 className="text-xl font-bold text-gray-900 mb-1">
          Select Expense / Payout Type
        </h3>
        <p className="text-gray-600 text-sm">Choose the category to proceed</p>
      </div>
      <div className="grid grid-cols-2 gap-5">
        {[
          {
            key: "internal",
            icon: Users,
            title: "Internal Employee",
            subtitle: "Salary, Reimbursement, Bonus, Loan",
            gradient: "from-blue-500 to-indigo-600",
            bg: "from-blue-50 to-indigo-50",
            border: "border-blue-200 hover:border-blue-400",
          },
          {
            key: "os",
            icon: FileText,
            title: "3rd Party / OS Payout",
            subtitle: "Vendor, Consultant, Contract Staff",
            gradient: "from-purple-500 to-pink-600",
            bg: "from-purple-50 to-pink-50",
            border: "border-purple-200 hover:border-purple-400",
          },
        ].map((opt) => (
          <motion.button
            key={opt.key}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setSelectedOption(opt.key)}
            className={`p-7 bg-gradient-to-br ${opt.bg} border-2 ${opt.border} rounded-2xl transition-all group text-left`}
          >
            <div
              className={`w-14 h-14 bg-gradient-to-br ${opt.gradient} rounded-2xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform shadow-lg`}
            >
              <opt.icon className="w-7 h-7 text-white" />
            </div>
            <h4 className="text-lg font-bold text-gray-900 mb-1">
              {opt.title}
            </h4>
            <p className="text-sm text-gray-600">{opt.subtitle}</p>
          </motion.button>
        ))}
      </div>
    </div>
  );

  // ─── INTERNAL EMPLOYEE FORM ────────────────────────────────────────────────
  const internalFormJSX = (
    <div className="p-6 space-y-5 overflow-y-auto max-h-[calc(90vh-140px)]">
      <div className="bg-blue-50 rounded-xl p-4 border border-blue-100">
        <SectionHeader icon={Users} title="Employee Information" color="blue" />
        <div className="grid grid-cols-2 gap-3 mb-3">
          <div>
            <FieldLabel>Entity *</FieldLabel>
            <Select
              value={intForm.entity}
              onChange={(v) => setInt("entity", v)}
              options={entities.map((e) => ({
                value: e.entity_name,
                label: e.entity_name,
              }))}
              placeholder="Select entity"
              error={errors.entity}
            />
          </div>
          <div>
            <FieldLabel>Department *</FieldLabel>
            <Select
              value={intForm.department}
              onChange={(v) => setInt("department", v)}
              options={departments.map((d) => ({
                value: d.dept_name,
                label: d.dept_name,
              }))}
              placeholder="Select dept"
              error={errors.department}
            />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <FieldLabel>Emp Code *</FieldLabel>
            <SearchableSelect
              value={intForm.empCode}
              onChange={(v) => setInt("empCode", v)}
              options={[
                ...internalTeam.map((it) => ({
                  value: it.emp_code,
                  label: `${it.emp_code} – ${it.name}`,
                  _source: "internal_team",
                })),
                ...employees
                  .filter(
                    (e) =>
                      !internalTeam.some(
                        (it) =>
                          it.emp_code?.toUpperCase() ===
                          e.emp_code?.toUpperCase()
                      ) && !e.emp_code?.toLowerCase().includes("old")
                  )
                  .map((e) => ({
                    value: e.emp_code,
                    label: `${e.emp_code} – ${e.employee_name}`,
                    _source: "employee_master",
                  })),
              ]}
              placeholder="Type employee code or name..."
              error={errors.empCode}
            />
          </div>
          <div>
            <FieldLabel>Name *</FieldLabel>
            <input
              type="text"
              defaultValue={intForm.name}
              onBlur={(e) => setInt("name", e.target.value)}
              placeholder="Auto-filled from emp code"
              readOnly={!!intForm.empCode}
              className={`w-full border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 transition ${
                errors.name
                  ? "border-red-400 bg-red-50 focus:ring-red-300"
                  : "border-gray-200 focus:ring-indigo-400"
              } ${
                intForm.empCode
                  ? "bg-gray-100 text-gray-700 cursor-not-allowed"
                  : "bg-white text-gray-800"
              } placeholder-gray-400`}
            />
            {errors.name && (
              <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                {errors.name}
              </p>
            )}
          </div>
          <div>
            <FieldLabel>Designation</FieldLabel>
            <input
              type="text"
              defaultValue={intForm.designation}
              onBlur={(e) => setInt("designation", e.target.value)}
              placeholder="Auto-filled"
              readOnly={!!intForm.empCode}
              className={`w-full border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 transition border-gray-200 focus:ring-indigo-400 ${
                intForm.empCode
                  ? "bg-gray-100 text-gray-700 cursor-not-allowed"
                  : "bg-white text-gray-800"
              } placeholder-gray-400`}
            />
          </div>
        </div>
      </div>

      <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
        <SectionHeader
          icon={DollarSign}
          title="Payment Details"
          color="indigo"
        />
        <div className="grid grid-cols-2 gap-3 mb-3">
          <div>
            <FieldLabel>Pay Head *</FieldLabel>
            <Select
              value={intForm.paymentHeader}
              onChange={(v) => setInt("paymentHeader", v)}
              options={intPayHeadOptions.map((p) => ({ value: p, label: p }))}
              placeholder="Select pay head"
              error={errors.paymentHeader}
            />
          </div>
          <div>
            <FieldLabel>Month of Pay</FieldLabel>
            <input
              type="month"
              defaultValue={intForm.monthOfPay}
              onBlur={(e) => setInt("monthOfPay", e.target.value)}
              className="w-full border border-gray-200 bg-white text-gray-800 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 mb-3">
          <div>
            <FieldLabel>Payment Amount *</FieldLabel>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-gray-500 text-sm font-medium">
                ₹
              </span>
              <input
                type="text"
                inputMode="decimal"
                defaultValue={intForm.paymentAmount}
                onBlur={(e) =>
                  setInt(
                    "paymentAmount",
                    e.target.value.replace(/[^0-9.]/g, "")
                  )
                }
                className={`w-full border rounded-lg pl-7 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 text-gray-800 placeholder-gray-400 ${
                  errors.paymentAmount
                    ? "border-red-400 bg-red-50"
                    : "border-gray-200 bg-white"
                }`}
                placeholder="0"
              />
            </div>
            {errors.paymentAmount && (
              <p className="text-xs text-red-500 mt-1">
                {errors.paymentAmount}
              </p>
            )}
          </div>
          <div>
            <FieldLabel>Income Tax Deducted</FieldLabel>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-gray-500 text-sm font-medium">
                ₹
              </span>
              <input
                type="text"
                inputMode="decimal"
                defaultValue={intForm.incomeTax}
                onBlur={(e) =>
                  setInt("incomeTax", e.target.value.replace(/[^0-9.]/g, ""))
                }
                className="w-full border border-gray-200 bg-white text-gray-800 placeholder-gray-400 rounded-lg pl-7 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                placeholder="0"
              />
            </div>
          </div>
          <div>
            <FieldLabel>Net Payment</FieldLabel>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-emerald-600 text-sm font-medium">
                ₹
              </span>
              <input
                type="text"
                value={Math.max(netPayment, 0)}
                readOnly
                className="w-full border border-emerald-200 rounded-lg pl-7 pr-3 py-2.5 text-sm bg-emerald-50 text-emerald-700 font-semibold cursor-not-allowed"
              />
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              = Amount − Tax (auto)
            </p>
          </div>
        </div>
        <div className="mb-3">
          <FieldLabel>Payment Description</FieldLabel>
          <textarea
            defaultValue={intForm.paymentDescription}
            onBlur={(e) => setInt("paymentDescription", e.target.value)}
            rows={2}
            placeholder="Describe the payment..."
            className="w-full border border-gray-200 bg-white text-gray-800 placeholder-gray-400 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <FieldLabel>Date of Pay *</FieldLabel>
            <input
              type="date"
              defaultValue={intForm.dateOfPay}
              onBlur={(e) => setInt("dateOfPay", e.target.value)}
              className={`w-full border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 text-gray-800 ${
                errors.dateOfPay
                  ? "border-red-400 bg-red-50"
                  : "border-gray-200 bg-white"
              }`}
            />
            {errors.dateOfPay && (
              <p className="text-xs text-red-500 mt-1">{errors.dateOfPay}</p>
            )}
          </div>
          <div>
            <FieldLabel>Bank / Account</FieldLabel>
            <Select
              value={intForm.bankId}
              onChange={(v) => setInt("bankId", v)}
              options={banks.map((b) => ({
                value: b.id,
                label: `${b.bank_name} — ${b.account_number}`,
              }))}
              placeholder="Select bank"
            />
          </div>
        </div>
        <div className="mt-3">
          <FieldLabel>Remarks</FieldLabel>
          <textarea
            defaultValue={intForm.remarks}
            onBlur={(e) => setInt("remarks", e.target.value)}
            rows={2}
            className="w-full border border-gray-200 bg-white text-gray-800 placeholder-gray-400 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none"
            placeholder="Additional notes..."
          />
        </div>
      </div>

      <div className="flex justify-between items-center pt-2 border-t border-gray-200 gap-3">
        <button
          onClick={() => setSelectedOption(null)}
          className="px-4 py-2 border border-gray-300 text-gray-700 rounded-xl text-sm font-medium hover:bg-gray-50 transition"
        >
          ← Back
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={downloadTemplate}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 text-xs font-semibold hover:bg-blue-100 transition"
          >
            <Download size={13} />
            Template
          </button>
          <label
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer transition ${
              bulkLoading
                ? "bg-gray-200 text-gray-500 cursor-not-allowed"
                : "bg-emerald-600 hover:bg-emerald-700 text-white"
            }`}
          >
            {bulkLoading ? (
              <>
                <Loader2 size={13} className="animate-spin" /> Processing…
              </>
            ) : (
              <>
                <Upload size={13} /> Upload Excel
              </>
            )}
            <input
              ref={excelFileRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={handleExcelFileSelected}
              disabled={bulkLoading}
              className="hidden"
            />
          </label>
        </div>
        <button
          onClick={saveInternal}
          disabled={loading || saved || isIntern}
          className={`px-6 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2 min-w-[160px] justify-center transition ${
            isIntern
              ? "bg-blue-200 text-blue-700 cursor-not-allowed"
              : saved
              ? "bg-emerald-500 text-white"
              : "bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60"
          }`}
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" /> Saving...
            </>
          ) : saved ? (
            <>
              <CheckCircle2 className="w-4 h-4" /> Saved!
            </>
          ) : (
            <>
              <Plus className="w-4 h-4" /> Save Employee Expense
            </>
          )}
        </button>
      </div>
    </div>
  );

  // ─── OS PAYOUT FORM ────────────────────────────────────────────────────────
  const osFormJSX = (() => {
    const withInvoice = osForm.invoiceAvailable === "Yes";
    return (
      <div className="p-6 space-y-5 overflow-y-auto max-h-[calc(90vh-140px)]">
        {savedRef && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-emerald-700 uppercase tracking-wider">
                Payout saved — use this ref on the invoice
              </p>
              <p className="font-mono text-lg font-black text-emerald-800 mt-1">{savedRef}</p>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => navigator.clipboard.writeText(savedRef)}
                className="px-3 py-2 rounded-lg bg-white border border-emerald-200 text-emerald-700 text-xs font-bold">
                Copy
              </button>
              <button type="button" onClick={() => { onSaved?.(); onClose(); }}
                className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold">
                Done
              </button>
            </div>
          </div>
        )}

        <div className="bg-purple-50 rounded-xl p-4 border border-purple-100">
          <FieldLabel>Invoice Number Available?</FieldLabel>
          <div className="flex gap-3 mt-1">
            {["Yes", "No"].map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setOs("invoiceAvailable", opt)}
                className={`px-5 py-2 rounded-lg text-sm font-medium border transition ${
                  osForm.invoiceAvailable === opt
                    ? "bg-purple-600 text-white border-purple-600"
                    : "bg-white text-gray-700 border-gray-300 hover:border-purple-300"
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
          {withInvoice && (
            <p className="mt-2 text-xs text-purple-700 bg-purple-100 rounded-lg px-3 py-1.5 font-medium">
              ℹ️ Bank entry will be created automatically by the system. If
              marked Billable, invoice outstanding amount will be updated.
            </p>
          )}
        </div>

        {withInvoice && (
          <div className="bg-blue-50 rounded-xl p-4 border border-blue-100 space-y-3">
            <SectionHeader
              icon={FileText}
              title="Invoice-Linked Payout"
              color="blue"
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel>Invoice *</FieldLabel>
                <SearchableSelect
                  value={osForm.invoiceId}
                  onChange={(v) => {
                    setOs("invoiceId", v);
                    fetchOsOutstanding(v);
                  }}
                  options={invoices.map((i) => ({
                    value: i.id,
                    label: `${i.invoice_number}${
                      i.clients_master
                        ? " – " + i.clients_master.client_name
                        : ""
                    }`,
                  }))}
                  placeholder="Type invoice number..."
                  error={errors.invoiceId}
                />
              </div>
              <div>
                <FieldLabel>Pay Head</FieldLabel>
                <Select
                  value={osForm.payHeadOs}
                  onChange={(v) => setOs("payHeadOs", v)}
                  options={osPayHeadOptions.map((p) => ({
                    value: p,
                    label: p,
                  }))}
                  placeholder="Select pay head"
                />
              </div>
            </div>
            <div>
              <FieldLabel>Payment Details</FieldLabel>
              <input
                type="text"
                defaultValue={osForm.paymentDetailsOs}
                onBlur={(e) => setOs("paymentDetailsOs", e.target.value)}
                placeholder="Description of payout..."
                className="w-full border border-gray-200 bg-white text-gray-800 placeholder-gray-400 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
            </div>

            {/* ── OS Outstanding Banner ── */}
            {osOutstandingLoading && (
              <div className="flex items-center gap-2 bg-blue-50 border border-blue-100 rounded-xl px-4 py-2.5 text-xs text-blue-600">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Fetching OS outstanding…
              </div>
            )}
            {osOutstanding && !osOutstandingLoading && (
              <div
                className={`rounded-xl border px-4 py-3 text-xs space-y-1.5 ${
                  osOutstanding.remaining <= 0
                    ? "bg-red-50 border-red-200"
                    : "bg-emerald-50 border-emerald-200"
                }`}
              >
                <p className="font-bold text-gray-700 uppercase tracking-wider text-[10px]">
                  OS Amt Difference
                </p>
                <div className="flex justify-between">
                  <span className="text-gray-500">Net in Hand</span>
                  <span className="font-semibold text-gray-800">
                    ₹{osOutstanding.netInHand.toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="flex justify-between text-rose-600">
                  <span>Already Paid (net of BB+TDS)</span>
                  <span className="font-semibold">
                    −₹{osOutstanding.alreadyPaid.toLocaleString("en-IN")}
                  </span>
                </div>
                <div
                  className={`flex justify-between border-t pt-1.5 font-bold text-sm ${
                    osOutstanding.remaining <= 0
                      ? "border-red-200 text-red-600"
                      : "border-emerald-200 text-emerald-700"
                  }`}
                >
                  <span>Remaining (Max you can enter)</span>
                  <span>
                    ₹{osOutstanding.remaining.toLocaleString("en-IN")}
                  </span>
                </div>
                {osOutstanding.remaining <= 0 && (
                  <p className="text-red-600 font-semibold text-[11px] pt-0.5">
                    ⛔ This invoice has no OS amount remaining. You cannot add
                    more payouts.
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              <div>
                <FieldLabel>Amount Paid *</FieldLabel>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-gray-500 text-sm font-medium">
                    ₹
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    defaultValue={osForm.amountPaid}
                    onBlur={(e) =>
                      setOs(
                        "amountPaid",
                        e.target.value.replace(/[^0-9.]/g, "")
                      )
                    }
                    className={`w-full border rounded-lg pl-7 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 text-gray-800 placeholder-gray-400 ${
                      errors.amountPaid
                        ? "border-red-400 bg-red-50"
                        : "border-gray-200 bg-white"
                    }`}
                    placeholder="0"
                  />
                </div>
                {errors.amountPaid && (
                  <p className="text-xs text-red-500 mt-1">
                    {errors.amountPaid}
                  </p>
                )}
              </div>
              <div>
                <FieldLabel>Income Tax Deducted</FieldLabel>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-gray-500 text-sm font-medium">
                    ₹
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    defaultValue={osForm.incomeTaxOs}
                    onBlur={(e) =>
                      setOs(
                        "incomeTaxOs",
                        e.target.value.replace(/[^0-9.]/g, "")
                      )
                    }
                    className="w-full border border-gray-200 bg-white text-gray-800 placeholder-gray-400 rounded-lg pl-7 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                    placeholder="0"
                  />
                </div>
              </div>
              <div>
                <FieldLabel>No. of Employees</FieldLabel>
                <input
                  type="text"
                  inputMode="numeric"
                  defaultValue={osForm.noOfEmployees}
                  onBlur={(e) =>
                    setOs(
                      "noOfEmployees",
                      e.target.value.replace(/[^0-9]/g, "")
                    )
                  }
                  placeholder="0"
                  className="w-full border border-gray-200 bg-white text-gray-800 placeholder-gray-400 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel>Date Paid *</FieldLabel>
                <input
                  type="date"
                  defaultValue={osForm.datePaid}
                  onBlur={(e) => setOs("datePaid", e.target.value)}
                  className={`w-full border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 text-gray-800 ${
                    errors.datePaid
                      ? "border-red-400 bg-red-50"
                      : "border-gray-200 bg-white"
                  }`}
                />
                {errors.datePaid && (
                  <p className="text-xs text-red-500 mt-1">{errors.datePaid}</p>
                )}
              </div>
              <div>
                <FieldLabel>Bank *</FieldLabel>
                <Select
                  value={osForm.bankIdOs}
                  onChange={(v) => setOs("bankIdOs", v)}
                  options={banks.map((b) => ({
                    value: b.id,
                    label: `${b.bank_name} — ${b.account_number}`,
                  }))}
                  placeholder="Select bank"
                  error={errors.bankIdOs}
                />
              </div>
            </div>
            <div className="flex items-center gap-3 pt-1">
              <label className="text-sm font-semibold text-gray-700">
                Billable to Client?
              </label>
              <button
                type="button"
                onClick={() => setOs("isBillable", !osForm.isBillable)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
                  osForm.isBillable ? "bg-emerald-500" : "bg-gray-300"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                    osForm.isBillable ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
              <span
                className={`text-xs font-semibold ${
                  osForm.isBillable ? "text-emerald-600" : "text-gray-500"
                }`}
              >
                {osForm.isBillable
                  ? "Billable ✓ — will update invoice outstanding"
                  : "Non-Billable"}
              </span>
            </div>
          </div>
        )}

        {!withInvoice && (
          <div className="bg-purple-50 rounded-xl p-4 border border-purple-100 space-y-3">
            <SectionHeader
              icon={Building2}
              title="Manual OS Payout Entry"
              color="purple"
            />
            <div className="grid grid-cols-3 gap-3">
              <div>
                <FieldLabel>Entity *</FieldLabel>
                <Select
                  value={osForm.osEntity}
                  onChange={(v) => setOs("osEntity", v)}
                  options={entities.map((e) => ({
                    value: e.entity_name,
                    label: e.entity_name,
                  }))}
                  placeholder="Select entity"
                  error={errors.osEntity}
                />
              </div>
              <div>
                <FieldLabel>Department *</FieldLabel>
                <Select
                  value={osForm.osDepartment}
                  onChange={(v) => setOs("osDepartment", v)}
                  options={departments.map((d) => ({
                    value: d.dept_name,
                    label: d.dept_name,
                  }))}
                  placeholder="Select dept"
                  error={errors.osDepartment}
                />
              </div>
              <div>
                <FieldLabel>Client *</FieldLabel>
                <SearchableSelect
                  value={osForm.osClient}
                  onChange={(v) => {
                    setOs("osClient", v);
                    const cl = clients.find((c) => c.client_name === v);
                    if (cl?.ledger_name)
                      setTimeout(() => setOs("ledgerName", cl.ledger_name), 0);
                  }}
                  options={clients.map((c) => ({
                    value: c.client_name,
                    label: c.client_name,
                  }))}
                  placeholder="Type client name..."
                  error={errors.osClient}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel>Ledger Name</FieldLabel>
                <input
                  type="text"
                  defaultValue={osForm.ledgerName}
                  onBlur={(e) => setOs("ledgerName", e.target.value)}
                  className="w-full border border-gray-200 bg-white text-gray-800 placeholder-gray-400 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400"
                  placeholder="Ledger name"
                />
              </div>
              <div>
                <FieldLabel>Pay Head</FieldLabel>
                <Select
                  value={osForm.osPayHead}
                  onChange={(v) => setOs("osPayHead", v)}
                  options={osPayHeadOptions.map((p) => ({
                    value: p,
                    label: p,
                  }))}
                  placeholder="Select pay head"
                />
              </div>
            </div>
            <div>
              <FieldLabel>Payment Details *</FieldLabel>
              <input
                type="text"
                defaultValue={osForm.paymentDetails}
                onBlur={(e) => setOs("paymentDetails", e.target.value)}
                className={`w-full border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400 text-gray-800 placeholder-gray-400 ${
                  errors.paymentDetails
                    ? "border-red-400 bg-red-50"
                    : "border-gray-200 bg-white"
                }`}
                placeholder="Description of payout..."
              />
              {errors.paymentDetails && (
                <p className="text-xs text-red-500 mt-1">
                  {errors.paymentDetails}
                </p>
              )}
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <FieldLabel>Payout Month *</FieldLabel>
                <input
                  type="month"
                  defaultValue={osForm.payoutMonth}
                  onBlur={(e) => setOs("payoutMonth", e.target.value)}
                  className={`w-full border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400 text-gray-800 ${
                    errors.payoutMonth
                      ? "border-red-400 bg-red-50"
                      : "border-gray-200 bg-white"
                  }`}
                />
                {errors.payoutMonth && (
                  <p className="text-xs text-red-500 mt-1">
                    {errors.payoutMonth}
                  </p>
                )}
              </div>
              <div>
                <FieldLabel>No. of Employees</FieldLabel>
                <input
                  type="text"
                  inputMode="numeric"
                  defaultValue={osForm.osNoOfEmployees}
                  onBlur={(e) =>
                    setOs(
                      "osNoOfEmployees",
                      e.target.value.replace(/[^0-9]/g, "")
                    )
                  }
                  placeholder="0"
                  className="w-full border border-gray-200 bg-white text-gray-800 placeholder-gray-400 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400"
                />
              </div>
              <div>
                <FieldLabel>Amount Paid *</FieldLabel>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-gray-500 text-sm font-medium">
                    ₹
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    defaultValue={osForm.osAmountPaid}
                    onBlur={(e) =>
                      setOs(
                        "osAmountPaid",
                        e.target.value.replace(/[^0-9.]/g, "")
                      )
                    }
                    className={`w-full border rounded-lg pl-7 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400 text-gray-800 placeholder-gray-400 ${
                      errors.osAmountPaid
                        ? "border-red-400 bg-red-50"
                        : "border-gray-200 bg-white"
                    }`}
                    placeholder="0"
                  />
                </div>
                {errors.osAmountPaid && (
                  <p className="text-xs text-red-500 mt-1">
                    {errors.osAmountPaid}
                  </p>
                )}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <FieldLabel>Income Tax Deducted</FieldLabel>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-gray-500 text-sm font-medium">
                    ₹
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    defaultValue={osForm.osIncomeTax}
                    onBlur={(e) =>
                      setOs(
                        "osIncomeTax",
                        e.target.value.replace(/[^0-9.]/g, "")
                      )
                    }
                    className="w-full border border-gray-200 bg-white text-gray-800 placeholder-gray-400 rounded-lg pl-7 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400"
                    placeholder="0"
                  />
                </div>
              </div>
              <div>
                <FieldLabel>Date Paid *</FieldLabel>
                <input
                  type="date"
                  defaultValue={osForm.osDatePaid}
                  onBlur={(e) => setOs("osDatePaid", e.target.value)}
                  className={`w-full border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400 text-gray-800 ${
                    errors.osDatePaid
                      ? "border-red-400 bg-red-50"
                      : "border-gray-200 bg-white"
                  }`}
                />
                {errors.osDatePaid && (
                  <p className="text-xs text-red-500 mt-1">
                    {errors.osDatePaid}
                  </p>
                )}
              </div>
              <div>
                <FieldLabel>Bank *</FieldLabel>
                <Select
                  value={osForm.osBankId}
                  onChange={(v) => setOs("osBankId", v)}
                  options={banks.map((b) => ({
                    value: b.id,
                    label: `${b.bank_name} — ${b.account_number}`,
                  }))}
                  placeholder="Select bank"
                  error={errors.osBankId}
                />
              </div>
            </div>
            <div className="flex items-center gap-3 pt-1">
              <label className="text-sm font-semibold text-gray-700">
                Billable to Client?
              </label>
              <button
                type="button"
                onClick={() => setOs("osIsBillable", !osForm.osIsBillable)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
                  osForm.osIsBillable ? "bg-emerald-500" : "bg-gray-300"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                    osForm.osIsBillable ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
              <span
                className={`text-xs font-semibold ${
                  osForm.osIsBillable ? "text-emerald-600" : "text-gray-500"
                }`}
              >
                {osForm.osIsBillable
                  ? "Billable ✓ — will update invoice outstanding"
                  : "Non-Billable"}
              </span>
            </div>
          </div>
        )}

        <div className="flex justify-between items-center pt-2 border-t border-gray-200 gap-3">
          <button
            onClick={() => setSelectedOption(null)}
            className="px-4 py-2 border border-gray-300 text-gray-700 rounded-xl text-sm font-medium hover:bg-gray-50 transition"
          >
            ← Back
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={downloadOsTemplate}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-purple-200 bg-purple-50 text-purple-700 text-xs font-semibold hover:bg-purple-100 transition"
            >
              <Download size={13} />
              Template
            </button>
            <label
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer transition ${
                osBulkLoading
                  ? "bg-gray-200 text-gray-500 cursor-not-allowed"
                  : "bg-emerald-600 hover:bg-emerald-700 text-white"
              }`}
            >
              {osBulkLoading ? (
                <>
                  <Loader2 size={13} className="animate-spin" /> Processing…
                </>
              ) : (
                <>
                  <Upload size={13} /> Upload Excel
                </>
              )}
              <input
                ref={osExcelFileRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={handleOsExcelFileSelected}
                disabled={osBulkLoading}
                className="hidden"
              />
            </label>
          </div>
          <button
            onClick={saveOS}
            disabled={loading || saved}
            className={`px-6 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2 min-w-[160px] justify-center transition ${
              saved
                ? "bg-emerald-500 text-white"
                : "bg-purple-600 hover:bg-purple-700 text-white disabled:opacity-60"
            }`}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Saving...
              </>
            ) : saved ? (
              <>
                <CheckCircle2 className="w-4 h-4" /> Saved!
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" /> Save OS Payout
              </>
            )}
          </button>
        </div>
      </div>
    );
  })();

  return (
    <>
      <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/60 backdrop-blur-sm">
        <div
          className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl mx-4 flex flex-col overflow-hidden"
          style={{ maxHeight: "92vh" }}
        >
          <div className="bg-gradient-to-r from-indigo-600 to-purple-600 px-6 py-4 flex items-center justify-between flex-shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center">
                <DollarSign className="w-5 h-5 text-white" />
              </div>
              <div>
                <h3 className="text-white font-bold text-base">
                  Add Expense / Payout
                </h3>
                <p className="text-indigo-200 text-xs">
                  {selectedOption === "internal"
                    ? "Internal Employee"
                    : selectedOption === "os"
                    ? "3rd Party / OS Payout"
                    : "Select type to proceed"}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition"
            >
              <X className="w-4 h-4 text-white" />
            </button>
          </div>

          {!selectedOption ? (
            <OptionSelection />
          ) : selectedOption === "internal" ? (
            internalFormJSX
          ) : (
            osFormJSX
          )}
        </div>
      </div>

      {bulkMismatch && (
        <MismatchConfirmModal
          matched={bulkMismatch.matched}
          mismatches={bulkMismatch.mismatches}
          onProceed={handleProceedWithMatched}
          onCancel={() => setBulkMismatch(null)}
        />
      )}

      {bulkResult && (
        <BulkResultModal
          result={bulkResult}
          onClose={() => {
            setBulkResult(null);
            if (bulkResult.added > 0) setShowViewPage(true);
          }}
        />
      )}

      {osBulkResult && (
        <BulkResultModal
          result={osBulkResult}
          onClose={() => {
            setOsBulkResult(null);
            if (osBulkResult.added > 0) setShowOsRecords(true);
          }}
        />
      )}

      {confirmModal && (
        <ConfirmModal
          modal={confirmModal}
          onConfirm={confirmModal.onConfirm}
          onCancel={confirmModal.onCancel}
        />
      )}
    </>
  );
};

export default AddExpenseDetailsManModal;