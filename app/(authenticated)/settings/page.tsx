"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { fetcher } from "@/lib/fetcher";
import { PASSWORD_RULE_TEXT, passwordProblem } from "@/lib/passwordPolicy";

type Me = {
  firstname: string;
  lastname: string;
  username: string;
  userrole: string | null;
  departmentName: string | null;
};
type MfaStatus = { enabled: boolean; required: boolean };

const inputClass =
  "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
      <h2 className="text-base font-semibold text-gray-900 mb-4">{title}</h2>
      {children}
    </section>
  );
}

function ChangePassword() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaved(false);
    const problem = passwordProblem(next);
    if (problem) return setError(problem);
    if (next !== confirm) return setError("The new passwords don't match.");
    setBusy(true);
    try {
      const res = await fetch("/api/user/change-password", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      const json = await res.json();
      if (!res.ok) return setError(json.error || "Couldn't change your password.");
      setCurrent("");
      setNext("");
      setConfirm("");
      setSaved(true);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3 max-w-sm">
      <input type="password" autoComplete="current-password" placeholder="Current password" value={current} onChange={(e) => setCurrent(e.target.value)} className={inputClass} />
      <input type="password" autoComplete="new-password" placeholder="New password" value={next} onChange={(e) => setNext(e.target.value)} className={inputClass} />
      <input type="password" autoComplete="new-password" placeholder="Confirm new password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={inputClass} />
      <p className="text-xs text-gray-500">{PASSWORD_RULE_TEXT}</p>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {saved && <p className="text-sm text-green-700">Password changed.</p>}
      <button type="submit" disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
        {busy ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}

export default function SettingsPage() {
  const { data: me } = useSWR<Me>("/api/wai", fetcher);
  const { data: mfa } = useSWR<MfaStatus>("/api/user/mfa", fetcher);

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Settings</h1>

      <Card title="Your account">
        {me ? (
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
            <div><dt className="text-gray-500">Name</dt><dd className="font-medium text-gray-900">{me.firstname} {me.lastname}</dd></div>
            <div><dt className="text-gray-500">Username</dt><dd className="font-medium text-gray-900">{me.username}</dd></div>
            <div><dt className="text-gray-500">Role</dt><dd className="font-medium text-gray-900">{me.userrole ?? "—"}</dd></div>
            <div><dt className="text-gray-500">Department</dt><dd className="font-medium text-gray-900">{me.departmentName ?? "—"}</dd></div>
          </dl>
        ) : (
          <p className="text-sm text-gray-500">Loading…</p>
        )}
        <p className="mt-4 text-xs text-gray-500">To change your name, email or role, ask your facility administrator.</p>
      </Card>

      <Card title="Two-step sign-in">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-gray-600">
            {mfa?.enabled ? "On. You enter a code from your phone when you sign in." : "Off. Add a code from your phone to protect your account."}
            {mfa?.required && !mfa.enabled ? " Required for your role." : ""}
          </p>
          <Link href="/settings/security" className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50">
            {mfa?.enabled ? "Manage" : "Set up"}
          </Link>
        </div>
      </Card>

      <Card title="Facility verification">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-gray-600">Your facility&apos;s registration details, checked before patients can be registered.</p>
          <Link href="/settings/verification" className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50">
            View
          </Link>
        </div>
      </Card>

      <Card title="Password">
        <ChangePassword />
      </Card>
    </div>
  );
}
