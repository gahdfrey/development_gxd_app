"use client";

import { useState } from "react";
import { DESK_CHANNELS, type DeskChannel } from "@/lib/billing/deskChannels";
import { naira } from "./billing";

/** One part of a desk payment, as sent to the API (see lib/billing/shifts.ts#parseTenders). */
export interface DeskTenderInput {
  channel: DeskChannel;
  amount: number;
  reference: string;
}

/** Most parts one payment may be split into (mirrors MAX_TENDERS on the server). */
const MAX_TENDERS = 4;

interface Row {
  channel: DeskChannel | null;
  /** Typed amount; ignored for the last row, which takes the remainder. */
  amount: string;
  reference: string;
}

const emptyRow = (): Row => ({ channel: null, amount: "", reference: "" });
const parseNaira = (v: string) => {
  const n = Number(v.replace(/,/g, ""));
  return v.trim() !== "" && Number.isInteger(n) ? n : NaN;
};

/**
 * State for "how did the patient pay?". One channel by default; split mode
 * lets the cashier take the amount across several channels (e.g. part cash,
 * part transfer). The last part always takes whatever is left of `total`, so
 * the parts add up exactly. `tenders` is null until every part is valid.
 *
 * `splitAllowed` false forces a single channel — used when the amount due may
 * be re-priced on the server (an auth code on an HMO-declined item).
 */
export function useDeskTenders(total: number, splitAllowed = true) {
  const [rows, setRows] = useState<Row[]>([emptyRow()]);
  const split = splitAllowed && rows.length > 1;
  const active = split ? rows : rows.slice(0, 1);

  const typed = active.slice(0, -1).map((r) => parseNaira(r.amount));
  const remainder = total - typed.reduce((s, n) => s + (Number.isNaN(n) ? 0 : n), 0);
  const amounts = [...typed, remainder];

  let error: string | null = null;
  if (active.some((r) => !r.channel)) error = split ? "Choose a method for each part" : null;
  else if (typed.some((n) => Number.isNaN(n) || n <= 0)) error = "Enter each part in whole Naira";
  else if (remainder <= 0) error = `The parts come to more than ${naira(total)}`;

  const tenders: DeskTenderInput[] | null =
    total > 0 && !error && active.every((r) => r.channel)
      ? active.map((r, i) => ({ channel: r.channel!, amount: amounts[i], reference: r.reference.trim() }))
      : null;

  const update = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return {
    rows: active,
    amounts,
    split,
    splitAllowed,
    error,
    tenders,
    total,
    update,
    addPart: () => setRows((rs) => (rs.length < MAX_TENDERS ? [...(split ? rs : rs.slice(0, 1)), emptyRow()] : rs)),
    removePart: (i: number) => setRows((rs) => rs.filter((_, j) => j !== i)),
  };
}

export type DeskTenderState = ReturnType<typeof useDeskTenders>;

function ChannelButtons({ value, onChange, compact }: { value: DeskChannel | null; onChange: (c: DeskChannel) => void; compact?: boolean }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {(Object.keys(DESK_CHANNELS) as DeskChannel[]).map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          className={`rounded-lg ${compact ? "px-2 py-1.5" : "px-3 py-2"} text-sm font-medium ring-1 ${
            value === c ? "bg-blue-50 text-blue-700 ring-blue-300" : "bg-white text-gray-700 ring-gray-300 hover:bg-gray-50"
          }`}
        >
          {DESK_CHANNELS[c]}
        </button>
      ))}
    </div>
  );
}

const inputClass =
  "w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500";

function ReferenceInput({ channel, value, onChange }: { channel: DeskChannel | null; value: string; onChange: (v: string) => void }) {
  if (channel !== "pos" && channel !== "transfer") return null;
  const pos = channel === "pos";
  return (
    <label className="block text-sm font-medium text-gray-700">
      {pos ? "POS slip reference" : "Transfer reference"}{" "}
      <span className="font-normal text-gray-400">{pos ? "(RRN or STAN, optional)" : "(sender name or bank ref, optional)"}</span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={pos ? "e.g. 000123456789" : "e.g. Adaeze Okafor / GTB"}
        maxLength={64}
        className={`mt-1 ${inputClass}`}
      />
    </label>
  );
}

/**
 * "How did the patient pay?" for the finance desk. Single channel by default;
 * "Split payment" breaks the amount across up to four channels. Pair with
 * useDeskTenders and send `state.tenders` as `{ tenders }` in the request.
 */
export default function DeskTenderPicker({ state }: { state: DeskTenderState }) {
  const { rows, amounts, split, splitAllowed, error, total, update, addPart, removePart } = state;

  if (!split) {
    const row = rows[0];
    return (
      <div className="space-y-2">
        <div className="flex items-baseline justify-between">
          <p className="text-sm font-medium text-gray-700">How did the patient pay?</p>
          {splitAllowed && total > 1 && (
            <button type="button" onClick={addPart} className="text-sm font-medium text-blue-700 hover:underline">
              Split payment
            </button>
          )}
        </div>
        <ChannelButtons value={row.channel} onChange={(channel) => update(0, { channel })} />
        <ReferenceInput channel={row.channel} value={row.reference} onChange={(reference) => update(0, { reference })} />
      </div>
    );
  }

  const last = rows.length - 1;
  const remainder = amounts[last];
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between">
        <p className="text-sm font-medium text-gray-700">How did the patient pay?</p>
        <span className="text-xs text-gray-500">Split across {rows.length} methods</span>
      </div>

      {rows.map((row, i) => (
        <div key={i} className="space-y-2 rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Part {i + 1}</span>
            <button
              type="button"
              onClick={() => removePart(i)}
              className="text-xs font-medium text-gray-500 hover:text-red-700"
              aria-label={`Remove part ${i + 1}`}
            >
              Remove
            </button>
          </div>
          <ChannelButtons compact value={row.channel} onChange={(channel) => update(i, { channel })} />
          {i < last ? (
            <label className="block text-sm font-medium text-gray-700">
              Amount (₦)
              <input
                value={row.amount}
                onChange={(e) => update(i, { amount: e.target.value })}
                inputMode="numeric"
                placeholder="e.g. 30000"
                className={`mt-1 ${inputClass}`}
              />
            </label>
          ) : (
            <div className="flex justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm">
              <span className="text-gray-500">Balance</span>
              <span className={`font-semibold ${remainder > 0 ? "text-gray-900" : "text-red-700"}`}>{naira(remainder)}</span>
            </div>
          )}
          <ReferenceInput channel={row.channel} value={row.reference} onChange={(reference) => update(i, { reference })} />
        </div>
      ))}

      <div className="flex items-center justify-between text-sm">
        {rows.length < MAX_TENDERS ? (
          <button type="button" onClick={addPart} className="font-medium text-blue-700 hover:underline">
            + Add another method
          </button>
        ) : (
          <span />
        )}
        <span className="text-gray-500">
          Total <span className="font-semibold text-gray-900">{naira(total)}</span>
        </span>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
