"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { fetcher } from "@/lib/fetcher";

type Verification = {
  status: "unverified" | "submitted" | "verified" | "rejected";
  cacNumber: string | null;
  facilityLicenceNumber: string | null;
  medicalDirectorName: string | null;
  medicalDirectorMdcn: string | null;
  submittedAt: string | null;
  note: string | null;
  canSubmit: boolean;
};

const FIELDS: { key: keyof Pick<Verification, "cacNumber" | "facilityLicenceNumber" | "medicalDirectorName" | "medicalDirectorMdcn">; label: string; hint: string }[] = [
  { key: "cacNumber", label: "CAC registration number", hint: "RC or BN number from the Corporate Affairs Commission" },
  { key: "facilityLicenceNumber", label: "Facility licence number", hint: "From your State Ministry of Health (e.g. HEFAMAA in Lagos)" },
  { key: "medicalDirectorName", label: "Medical director's full name", hint: "" },
  { key: "medicalDirectorMdcn", label: "Medical director's MDCN number", hint: "Medical and Dental Council of Nigeria registration / folio number" },
];

export default function FacilityVerificationPage() {
  const { data, mutate } = useSWR<Verification>("/api/org/verification", fetcher);
  const [form, setForm] = useState({ cacNumber: "", facilityLicenceNumber: "", medicalDirectorName: "", medicalDirectorMdcn: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (data) {
      setForm({
        cacNumber: data.cacNumber ?? "",
        facilityLicenceNumber: data.facilityLicenceNumber ?? "",
        medicalDirectorName: data.medicalDirectorName ?? "",
        medicalDirectorMdcn: data.medicalDirectorMdcn ?? "",
      });
    }
  }, [data]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/org/verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) return setError(json.error || "Couldn't submit.");
      mutate();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const editable = data && data.canSubmit && (data.status === "unverified" || data.status === "rejected");

  return (
    <div className="max-w-2xl mx-auto p-4 sm:p-6 space-y-6">
      <div>
        <Link href="/settings" className="text-sm text-blue-600 hover:text-blue-800">← Settings</Link>
        <h1 className="mt-2 text-2xl font-bold text-gray-900">Facility verification</h1>
        <p className="mt-1 text-sm text-gray-600">
          Before your facility can register patients, CareVault checks that it is a real, licensed facility.
          You can keep setting up departments, prices and staff while you wait.
        </p>
      </div>

      {!data ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : data.status === "verified" ? (
        <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">Your facility is verified.</div>
      ) : (
        <>
          {data.status === "submitted" && (
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
              Thanks, your details are with CareVault for review. We&apos;ll contact you if anything is missing.
            </div>
          )}
          {data.status === "rejected" && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <p className="font-semibold">Please update your details and submit again.</p>
              {data.note && <p className="mt-1">{data.note}</p>}
            </div>
          )}
          {!data.canSubmit && data.status !== "submitted" && (
            <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-700">
              Ask your facility&apos;s Superadmin to submit these details.
            </div>
          )}

          <form onSubmit={submit} className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6 space-y-4">
            {FIELDS.map((f) => (
              <div key={f.key}>
                <label htmlFor={f.key} className="block text-sm font-medium text-gray-700 mb-1">{f.label} *</label>
                <input
                  id={f.key}
                  value={form[f.key]}
                  disabled={!editable}
                  onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50 disabled:text-gray-600"
                />
                {f.hint && <p className="mt-1 text-xs text-gray-500">{f.hint}</p>}
              </div>
            ))}
            {error && <p className="text-sm text-red-600">{error}</p>}
            {editable && (
              <button type="submit" disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
                {busy ? "Submitting…" : "Submit for verification"}
              </button>
            )}
          </form>
        </>
      )}
    </div>
  );
}
