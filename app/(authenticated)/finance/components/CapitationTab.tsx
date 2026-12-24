"use client";

import { useState } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/fetcher";
import Modal from "@/app/components/ui/Modal";
import { useToast } from "@/app/contexts/ToastContext";
import { PlusIcon } from "@heroicons/react/24/outline";
import { naira, todayInLagos } from "./billing";

interface Payment {
  id: number;
  hmoId: number;
  hmoName: string;
  periodMonth: string;
  enrolleeCount: number | null;
  ratePerEnrollee: number | null;
  amountReceived: number;
  receivedDate: string;
  reference: string | null;
  notes: string | null;
  expected: number | null;
}

interface Totals {
  received: number;
  careValue: number;
  balance: number;
}

interface CapitationReport {
  payments: Payment[];
  byHmo: (Totals & { hmoId: number; hmoName: string; registeredEnrollees: number; services: number; patients: number })[];
  byMonth: (Totals & { month: string })[];
  topServices: { description: string | null; services: number; value: number }[];
}

const EMPTY_FORM = { hmoId: "", periodMonth: "", enrolleeCount: "", ratePerEnrollee: "", amountReceived: "", receivedDate: "", reference: "", notes: "" };
type PaymentForm = typeof EMPTY_FORM;

/** The month `back` months before this one, as YYYY-MM (Nigerian time). */
function monthsAgo(back: number): string {
  const [y, m] = todayInLagos().split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 - back, 1)).toISOString().slice(0, 7);
}

function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
}

const inputClass =
  "mt-1 w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500";

function Balance({ amount }: { amount: number }) {
  return (
    <span className={`font-medium ${amount < 0 ? "text-red-700" : "text-green-700"}`}>
      {amount < 0 ? "−" : ""}
      {naira(Math.abs(amount))}
    </span>
  );
}

function Table({ title, note, headers, children }: { title: string; note?: string; headers: string[]; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
      <div className="px-5 py-3 border-b border-gray-100">
        <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
        {note && <p className="text-xs text-gray-500">{note}</p>}
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              {headers.map((h) => (
                <th key={h} className="px-5 py-2 text-left text-xs font-semibold text-gray-600 uppercase whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 text-gray-700">{children}</tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Capitation: the fixed payments HMOs send for enrollees registered here,
 * against the value of the care those enrollees received.
 */
export default function CapitationTab() {
  const { showToast } = useToast();
  const [from, setFrom] = useState(() => monthsAgo(5));
  const [to, setTo] = useState(() => monthsAgo(0));
  const [hmoId, setHmoId] = useState("");
  /** The payment being added (id null) or edited. */
  const [editing, setEditing] = useState<{ id: number | null; form: PaymentForm } | null>(null);
  const [deleting, setDeleting] = useState<Payment | null>(null);
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const query = new URLSearchParams({ from, to, ...(hmoId && { hmoId }) });
  const { data, error, mutate } = useSWR<CapitationReport>(`/api/capitation?${query}`, fetcher);
  const { data: hmoOptions = [] } = useSWR<{ id: number; name: string }[]>("/api/hmo", fetcher);

  const totals = (data?.byHmo ?? []).reduce(
    (t, h) => ({ received: t.received + h.received, careValue: t.careValue + h.careValue, enrollees: t.enrollees + h.registeredEnrollees }),
    { received: 0, careValue: 0, enrollees: 0 },
  );

  const openForm = (payment?: Payment) => {
    setFormError("");
    setEditing({
      id: payment?.id ?? null,
      form: payment
        ? {
            hmoId: String(payment.hmoId),
            periodMonth: payment.periodMonth,
            enrolleeCount: String(payment.enrolleeCount ?? ""),
            ratePerEnrollee: String(payment.ratePerEnrollee ?? ""),
            amountReceived: String(payment.amountReceived),
            receivedDate: payment.receivedDate,
            reference: payment.reference ?? "",
            notes: payment.notes ?? "",
          }
        : { ...EMPTY_FORM, hmoId, periodMonth: monthsAgo(0), receivedDate: todayInLagos() },
    });
  };

  const send = async (url: string, method: string, body?: PaymentForm): Promise<string | null> => {
    setBusy(true);
    try {
      const res = await fetch(url, {
        method,
        ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
      });
      if (res.ok) {
        mutate();
        return null;
      }
      return (await res.json()).error || "Failed to save";
    } catch {
      return "Failed to save";
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!editing) return;
    const problem = await send(
      editing.id ? `/api/capitation/payments/${editing.id}` : "/api/capitation/payments",
      editing.id ? "PUT" : "POST",
      editing.form,
    );
    if (problem) return setFormError(problem);
    setEditing(null);
    showToast("Capitation payment saved", "success");
  };

  const remove = async () => {
    if (!deleting) return;
    const problem = await send(`/api/capitation/payments/${deleting.id}`, "DELETE");
    showToast(problem ?? "Payment deleted", problem ? "error" : "success");
    if (!problem) setDeleting(null);
  };

  const form = editing?.form;
  const setForm = (patch: Partial<PaymentForm>) => setEditing((e) => e && { ...e, form: { ...e.form, ...patch } });
  const formExpected = form ? Number(form.enrolleeCount) * Number(form.ratePerEnrollee) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
        <label className="text-xs font-medium text-gray-600">
          From
          <input type="month" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} className={inputClass} />
        </label>
        <label className="text-xs font-medium text-gray-600">
          To
          <input type="month" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} className={inputClass} />
        </label>
        <label className="text-xs font-medium text-gray-600">
          HMO
          <select value={hmoId} onChange={(e) => setHmoId(e.target.value)} className={inputClass}>
            <option value="">All HMOs</option>
            {hmoOptions.map((h) => (
              <option key={h.id} value={h.id}>{h.name}</option>
            ))}
          </select>
        </label>
        <button
          onClick={() => openForm()}
          className="sm:ml-auto inline-flex items-center gap-2 self-start sm:self-end whitespace-nowrap px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
        >
          <PlusIcon className="h-4 w-4" />
          Record payment
        </button>
      </div>

      {error ? (
        <p className="text-sm text-red-600">Couldn&apos;t load capitation. Try again.</p>
      ) : !data ? (
        <div className="flex justify-center items-center h-32">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-gray-200 bg-white p-4">
              <p className="text-xs text-gray-500">Capitation received</p>
              <p className="text-xl font-bold text-gray-900">{naira(totals.received)}</p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4">
              <p className="text-xs text-gray-500">Value of care given</p>
              <p className="text-xl font-bold text-gray-900">{naira(totals.careValue)}</p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4">
              <p className="text-xs text-gray-500">Difference</p>
              <p className="text-xl"><Balance amount={totals.received - totals.careValue} /></p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4">
              <p className="text-xs text-gray-500">Patients registered here now</p>
              <p className="text-xl font-bold text-gray-900">{totals.enrollees.toLocaleString()}</p>
            </div>
          </div>
          <p className="text-xs text-gray-500">
            Care is valued at each HMO&apos;s own price list, less co-pays: what it would have earned if claimed per service. It
            isn&apos;t your cost of providing it.
          </p>

          <Table title="By HMO" headers={["HMO", "Registered here", "Patients seen", "Services", "Received", "Care given", "Difference"]}>
            {data.byHmo.length === 0 && (
              <tr><td colSpan={7} className="px-5 py-6 text-center text-gray-500">No capitation in these months.</td></tr>
            )}
            {data.byHmo.map((h) => (
              <tr key={h.hmoId}>
                <td className="px-5 py-2.5 font-medium text-gray-900">{h.hmoName}</td>
                <td className="px-5 py-2.5">{h.registeredEnrollees.toLocaleString()}</td>
                <td className="px-5 py-2.5">{h.patients.toLocaleString()}</td>
                <td className="px-5 py-2.5">{h.services.toLocaleString()}</td>
                <td className="px-5 py-2.5 whitespace-nowrap">{naira(h.received)}</td>
                <td className="px-5 py-2.5 whitespace-nowrap">{naira(h.careValue)}</td>
                <td className="px-5 py-2.5 whitespace-nowrap"><Balance amount={h.balance} /></td>
              </tr>
            ))}
          </Table>

          {(data.byMonth.length > 0 || data.topServices.length > 0) && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Table title="By month" headers={["Month", "Received", "Care given", "Difference"]}>
                {data.byMonth.map((m) => (
                  <tr key={m.month}>
                    <td className="px-5 py-2.5 whitespace-nowrap">{monthLabel(m.month)}</td>
                    <td className="px-5 py-2.5 whitespace-nowrap">{naira(m.received)}</td>
                    <td className="px-5 py-2.5 whitespace-nowrap">{naira(m.careValue)}</td>
                    <td className="px-5 py-2.5 whitespace-nowrap"><Balance amount={m.balance} /></td>
                  </tr>
                ))}
              </Table>
              <Table title="Where it goes" note="The 10 services using the most capitation" headers={["Service", "Times", "Value"]}>
                {data.topServices.map((s) => (
                  <tr key={s.description ?? ""}>
                    <td className="px-5 py-2.5">{s.description ?? "Unnamed service"}</td>
                    <td className="px-5 py-2.5">{s.services.toLocaleString()}</td>
                    <td className="px-5 py-2.5 whitespace-nowrap">{naira(s.value)}</td>
                  </tr>
                ))}
              </Table>
            </div>
          )}

          <Table title="Payments" headers={["For", "HMO", "Enrollees × rate", "Received", "Date", "Reference", ""]}>
            {data.payments.length === 0 && (
              <tr><td colSpan={7} className="px-5 py-6 text-center text-gray-500">No payments recorded for these months.</td></tr>
            )}
            {data.payments.map((p) => (
              <tr key={p.id}>
                <td className="px-5 py-2.5 whitespace-nowrap">{monthLabel(p.periodMonth)}</td>
                <td className="px-5 py-2.5 font-medium text-gray-900">{p.hmoName}</td>
                <td className="px-5 py-2.5 whitespace-nowrap">
                  {p.expected != null ? `${p.enrolleeCount!.toLocaleString()} × ${naira(p.ratePerEnrollee)}` : "—"}
                </td>
                <td className="px-5 py-2.5 whitespace-nowrap">
                  {naira(p.amountReceived)}
                  {p.expected != null && p.amountReceived < p.expected && (
                    <span className="block text-xs text-amber-700">{naira(p.expected - p.amountReceived)} less than expected</span>
                  )}
                </td>
                <td className="px-5 py-2.5 whitespace-nowrap">{p.receivedDate}</td>
                <td className="px-5 py-2.5">
                  {p.reference ?? "—"}
                  {p.notes && <span className="block text-xs text-gray-500">{p.notes}</span>}
                </td>
                <td className="px-5 py-2.5 whitespace-nowrap text-xs font-medium">
                  <button onClick={() => openForm(p)} className="text-blue-600 hover:text-blue-800">Edit</button>
                  <button onClick={() => setDeleting(p)} className="ml-3 text-red-700 hover:text-red-900">Delete</button>
                </td>
              </tr>
            ))}
          </Table>
        </>
      )}

      <Modal isOpen={editing !== null} onClose={() => setEditing(null)} title={editing?.id ? "Edit capitation payment" : "Record capitation payment"}>
        {form && (
          <div className="space-y-4">
            {formError && <p className="text-sm text-red-600">{formError}</p>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-sm font-medium text-gray-700">
                HMO
                <select value={form.hmoId} onChange={(e) => setForm({ hmoId: e.target.value })} className={inputClass}>
                  <option value="">Select…</option>
                  {hmoOptions.map((h) => (
                    <option key={h.id} value={h.id}>{h.name}</option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-medium text-gray-700">
                Month it&apos;s for
                <input type="month" value={form.periodMonth} onChange={(e) => setForm({ periodMonth: e.target.value })} className={inputClass} />
              </label>
              <label className="block text-sm font-medium text-gray-700">
                Enrollees paid for <span className="font-normal text-gray-400">(optional)</span>
                <input type="number" min={1} value={form.enrolleeCount} onChange={(e) => setForm({ enrolleeCount: e.target.value })} className={inputClass} />
              </label>
              <label className="block text-sm font-medium text-gray-700">
                Rate per enrollee (₦) <span className="font-normal text-gray-400">(optional)</span>
                <input type="number" min={1} value={form.ratePerEnrollee} onChange={(e) => setForm({ ratePerEnrollee: e.target.value })} className={inputClass} />
              </label>
              <label className="block text-sm font-medium text-gray-700">
                Amount received (₦)
                <input type="number" min={1} value={form.amountReceived} onChange={(e) => setForm({ amountReceived: e.target.value })} className={inputClass} />
                {formExpected > 0 && <span className="mt-1 block text-xs font-normal text-gray-500">Expected {naira(formExpected)}</span>}
              </label>
              <label className="block text-sm font-medium text-gray-700">
                Date received
                <input type="date" max={todayInLagos()} value={form.receivedDate} onChange={(e) => setForm({ receivedDate: e.target.value })} className={inputClass} />
              </label>
            </div>
            <label className="block text-sm font-medium text-gray-700">
              Payment reference <span className="font-normal text-gray-400">(optional)</span>
              <input type="text" value={form.reference} onChange={(e) => setForm({ reference: e.target.value })} className={inputClass} />
            </label>
            <label className="block text-sm font-medium text-gray-700">
              Notes <span className="font-normal text-gray-400">(optional)</span>
              <input type="text" value={form.notes} onChange={(e) => setForm({ notes: e.target.value })} className={inputClass} />
            </label>
            <p className="text-xs text-gray-500">For arrears or a second part-payment, leave enrollees and rate blank.</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setEditing(null)} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">
                Cancel
              </button>
              <button onClick={save} disabled={busy} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50">
                {busy ? "Saving..." : "Save payment"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal isOpen={deleting !== null} onClose={() => setDeleting(null)} title="Delete payment">
        {deleting && (
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              Delete the {naira(deleting.amountReceived)} payment from {deleting.hmoName} for {monthLabel(deleting.periodMonth)}?
            </p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setDeleting(null)} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">
                Keep
              </button>
              <button onClick={remove} disabled={busy} className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50">
                Delete
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
