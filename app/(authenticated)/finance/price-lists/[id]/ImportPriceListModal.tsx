"use client";

import { useMemo, useState } from "react";
import Modal from "@/app/components/ui/Modal";
import { ArrowDownTrayIcon } from "@heroicons/react/24/outline";
import {
  matchPriceList,
  parsePriceList,
  type ImportCatalogItem,
  type ImportMatch,
  type ImportRow,
} from "@/lib/billing/priceListImport";
import { naira } from "../../components/billing";

interface ImportPriceListModalProps {
  isOpen: boolean;
  onClose: () => void;
  catalog: ImportCatalogItem[];
  onDownloadTemplate: () => void;
  onApply: (rows: { key: string; row: ImportRow }[]) => void;
}

/** Rows drawn at once; NHIA's lists run to thousands. */
const MAX_SHOWN = 100;

/**
 * Imports a payer's price list: upload or paste it, check which services it
 * matched, then fill the editor. Nothing is saved until "Save tariff".
 */
export default function ImportPriceListModal({ isOpen, onClose, catalog, onDownloadTemplate, onApply }: ImportPriceListModalProps) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [matches, setMatches] = useState<ImportMatch[] | null>(null);
  const [skipped, setSkipped] = useState<{ line: number; reason: string }[]>([]);
  /** Staff's own pick per file line ("" = leave out). */
  const [picks, setPicks] = useState<Record<number, string>>({});
  const [choosing, setChoosing] = useState<number | null>(null);
  const [view, setView] = useState<"matched" | "unmatched">("matched");
  const [search, setSearch] = useState("");

  const nameOf = useMemo(() => new Map(catalog.map((c) => [c.key, c.name])), [catalog]);
  const keyOf = (m: ImportMatch) => picks[m.row.line] ?? m.key ?? "";
  const matched = (matches ?? []).filter((m) => keyOf(m));
  const unmatched = (matches ?? []).filter((m) => !keyOf(m));
  const taken = new Set(matched.map(keyOf));

  const reset = () => {
    setText("");
    setError("");
    setMatches(null);
    setPicks({});
    setChoosing(null);
    setSearch("");
  };
  const close = () => {
    reset();
    onClose();
  };

  const read = (content: string) => {
    const parsed = parsePriceList(content);
    if ("error" in parsed) {
      setError(parsed.error);
      return;
    }
    const result = matchPriceList(parsed.rows, catalog);
    setError("");
    setSkipped(parsed.skipped);
    setPicks({});
    setMatches(result);
    setView(result.some((m) => m.key) ? "matched" : "unmatched");
  };

  const q = search.trim().toLowerCase();
  const shown = (view === "matched" ? matched : unmatched)
    .filter((m) => !q || m.row.name.toLowerCase().includes(q) || (m.row.code ?? "").toLowerCase().includes(q))
    // Rows with a suggestion are the ones worth checking.
    .sort((a, b) => (view === "unmatched" ? Number(!!b.suggestion) - Number(!!a.suggestion) : 0));
  const pick = (line: number, key: string) => {
    setPicks((p) => ({ ...p, [line]: key }));
    setChoosing(null);
  };
  const buttonClass = "px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50";

  return (
    <Modal isOpen={isOpen} onClose={close} title="Import price list">
      {!matches ? (
        <div className="space-y-4">
          {error && <p className="text-sm text-red-600">{error}</p>}
          <p className="text-sm text-gray-600">
            Upload the payer&apos;s list as a CSV file, or copy the rows from Excel and paste them. It needs headings for the
            service name and price; a code column is recommended.
          </p>
          <label className="block text-sm font-medium text-gray-700">
            CSV file
            <input
              type="file"
              accept=".csv,.tsv,.txt"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) read(await file.text());
                e.target.value = "";
              }}
              className="mt-1 block w-full text-sm text-gray-600"
            />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Or paste the rows, with their headings
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={6}
              placeholder={"Code\tService\tPrice"}
              className="mt-1 w-full px-3 py-2 font-mono text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>
          <button onClick={onDownloadTemplate} className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-800">
            <ArrowDownTrayIcon className="h-4 w-4" />
            Download your services as a template
          </button>
          <div className="flex justify-end gap-3">
            <button onClick={close} className={buttonClass}>Cancel</button>
            <button
              onClick={() => read(text)}
              disabled={!text.trim()}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              Check rows
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex gap-2">
            {([["matched", `Matched (${matched.length})`], ["unmatched", `Not matched (${unmatched.length})`]] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setView(key)}
                className={`px-3 py-1.5 text-sm font-medium rounded-lg border ${view === key ? "border-blue-600 bg-blue-50 text-blue-700" : "border-gray-300 bg-white text-gray-600"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="text-sm text-gray-600">
            {view === "matched"
              ? "These prices will fill in the price list."
              : "These aren't on your list of services, or are named differently. Match the ones you offer; the rest are ignored."}
          </p>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search rows…"
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <ul className="max-h-80 overflow-y-auto divide-y divide-gray-100 rounded-lg border border-gray-200">
            {shown.length === 0 && <li className="px-3 py-4 text-center text-sm text-gray-500">No rows.</li>}
            {shown.slice(0, MAX_SHOWN).map((m) => (
              <li key={m.row.line} className="px-3 py-2 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-gray-900">
                    {m.row.name}
                    {m.row.code && <span className="ml-2 text-xs text-gray-500">{m.row.code}</span>}
                  </span>
                  <span className="font-medium text-gray-900 whitespace-nowrap">
                    {naira(m.row.price)}
                    {m.row.rounded && <span className="block text-right text-xs font-normal text-amber-700">rounded</span>}
                  </span>
                </div>
                {view === "matched" ? (
                  <div className="flex justify-between gap-3 text-xs text-gray-500">
                    <span>→ {nameOf.get(keyOf(m))}</span>
                    <button onClick={() => pick(m.row.line, "")} className="font-medium text-red-700 hover:text-red-900">Leave out</button>
                  </div>
                ) : choosing === m.row.line ? (
                  <select
                    autoFocus
                    defaultValue=""
                    onChange={(e) => pick(m.row.line, e.target.value)}
                    className="mt-1 w-full px-2 py-1.5 text-sm border border-gray-300 rounded-md bg-white"
                    aria-label={`Your service for ${m.row.name}`}
                  >
                    <option value="">Choose your service…</option>
                    {catalog.filter((c) => !taken.has(c.key)).map((c) => (
                      <option key={c.key} value={c.key}>{c.name}</option>
                    ))}
                  </select>
                ) : (
                  <div className="flex flex-wrap gap-x-3 text-xs">
                    {m.suggestion && !taken.has(m.suggestion) && (
                      <button onClick={() => pick(m.row.line, m.suggestion!)} className="font-medium text-blue-600 hover:text-blue-800">
                        Use {nameOf.get(m.suggestion)}
                      </button>
                    )}
                    <button onClick={() => setChoosing(m.row.line)} className="font-medium text-gray-600 hover:text-gray-900">Choose service…</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {shown.length > MAX_SHOWN && (
            <p className="text-xs text-gray-500">Showing {MAX_SHOWN} of {shown.length}. Search to find the rest.</p>
          )}
          {skipped.length > 0 && (
            <details className="text-xs text-gray-600">
              <summary className="cursor-pointer font-medium">{skipped.length} row{skipped.length === 1 ? "" : "s"} skipped</summary>
              <ul className="mt-1 max-h-32 overflow-y-auto">
                {skipped.slice(0, MAX_SHOWN).map((s) => (
                  <li key={s.line}>Row {s.line}: {s.reason}</li>
                ))}
              </ul>
            </details>
          )}
          <div className="flex justify-end gap-3">
            <button onClick={reset} className={buttonClass}>Back</button>
            <button
              onClick={() => {
                onApply(matched.map((m) => ({ key: keyOf(m), row: m.row })));
                close();
              }}
              disabled={matched.length === 0}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              Fill in {matched.length} price{matched.length === 1 ? "" : "s"}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
