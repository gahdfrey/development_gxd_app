"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import useSWR from "swr";
import { fetcher } from "@/lib/fetcher";

type Verification = { status: "unverified" | "submitted" | "verified" | "rejected" };

const MESSAGES: Record<Exclude<Verification["status"], "verified">, string> = {
  unverified: "Your facility isn't verified yet, so you can't register patients.",
  submitted: "Your facility's details are being reviewed. You can register patients once it's verified.",
  rejected: "Your facility's verification needs changes before you can register patients.",
};

// Shown on every page until the facility is verified (lib/facilityVerification.ts).
export default function FacilityVerificationBanner() {
  const pathname = usePathname();
  const { data } = useSWR<Verification>("/api/org/verification", fetcher, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });
  if (!data?.status || data.status === "verified" || pathname === "/settings/verification") return null;

  return (
    <div className="mx-4 sm:mx-6 mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 flex flex-wrap items-center justify-between gap-2">
      <span>{MESSAGES[data.status]}</span>
      <Link href="/settings/verification" className="font-semibold underline">
        {data.status === "submitted" ? "View details" : "Verify your facility"}
      </Link>
    </div>
  );
}
