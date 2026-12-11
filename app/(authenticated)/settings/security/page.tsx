"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { fetcher } from "@/lib/fetcher";

type MfaStatus = { enabled: boolean; required: boolean };

function SecuritySettings() {
  const forced = useSearchParams().get("required") === "1";
  const { data, mutate } = useSWR<MfaStatus>("/api/user/mfa", fetcher);
  const [setup, setSetup] = useState<{ secret: string; qrDataUrl: string } | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const call = async (method: string, body: object) => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/user/mfa", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Something went wrong.");
        return null;
      }
      return json;
    } catch {
      setError("Network error. Please try again.");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const start = async () => {
    const json = await call("POST", { action: "start" });
    if (json) setSetup(json);
  };

  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    const json = await call("POST", { action: "confirm", code });
    if (json) {
      setSetup(null);
      setCode("");
      setDone(true);
      mutate();
    }
  };

  const disable = async (e: React.FormEvent) => {
    e.preventDefault();
    const json = await call("DELETE", { password, code });
    if (json) {
      setPassword("");
      setCode("");
      mutate();
    }
  };

  const inputClass =
    "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";

  return (
    <div className="max-w-2xl mx-auto p-4 sm:p-6 space-y-6">
      <div>
        <Link href="/settings" className="text-sm text-blue-600 hover:text-blue-800">← Settings</Link>
        <h1 className="mt-2 text-2xl font-bold text-gray-900">Two-step sign-in</h1>
        <p className="mt-1 text-sm text-gray-600">
          After your password, you&apos;ll also enter a 6-digit code from an authenticator app on your phone
          (Google Authenticator, Microsoft Authenticator or Authy). Someone who learns your password still
          can&apos;t sign in without your phone.
        </p>
      </div>

      {forced && !data?.enabled && !done && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Your role has full access to your facility&apos;s records, so two-step sign-in is required. Set it up
          below to continue using CareVault.
        </div>
      )}

      {done && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
          Two-step sign-in is on. You&apos;ll be asked for a code each time you sign in.{" "}
          <Link href="/dashboard" className="font-semibold underline">Continue to CareVault</Link>
        </div>
      )}

      <div className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
        {!data ? (
          <p className="text-sm text-gray-500">Loading…</p>
        ) : data.enabled ? (
          <div className="space-y-4">
            <p className="text-sm font-semibold text-green-700">● On</p>
            {data.required ? (
              <p className="text-sm text-gray-600">
                It&apos;s required for your role, so it can&apos;t be turned off. If you lose your phone, ask a platform
                administrator to reset it.
              </p>
            ) : (
              <form onSubmit={disable} className="space-y-3">
                <p className="text-sm text-gray-600">To turn it off, confirm your password and a current code.</p>
                <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
                <input inputMode="numeric" maxLength={6} placeholder="6-digit code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className={inputClass} />
                <button type="submit" disabled={busy} className="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60">
                  Turn off
                </button>
              </form>
            )}
          </div>
        ) : setup ? (
          <form onSubmit={confirm} className="space-y-4">
            <ol className="list-decimal pl-5 text-sm text-gray-700 space-y-1">
              <li>Open your authenticator app and add a new account.</li>
              <li>Scan this QR code, or type the key below.</li>
              <li>Enter the 6-digit code the app shows.</li>
            </ol>
            {/* eslint-disable-next-line @next/next/no-img-element -- data: URL generated on the server */}
            <img src={setup.qrDataUrl} alt="QR code for your authenticator app" className="h-[220px] w-[220px] rounded-lg border border-gray-200" />
            <p className="text-xs text-gray-500">
              Key: <code className="break-all rounded bg-gray-100 px-1.5 py-0.5 text-gray-800">{setup.secret}</code>
            </p>
            <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6-digit code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className={inputClass} />
            <button type="submit" disabled={busy || code.length !== 6} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
              Turn on
            </button>
          </form>
        ) : (
          <div className="space-y-3">
            <p className="text-sm font-semibold text-gray-500">● Off</p>
            <button onClick={start} disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
              Set up two-step sign-in
            </button>
          </div>
        )}
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      </div>
    </div>
  );
}

export default function SecuritySettingsPage() {
  return (
    <Suspense fallback={null}>
      <SecuritySettings />
    </Suspense>
  );
}
