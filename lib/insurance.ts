// Insurance vocabulary shared by the server and the browser (no db imports).

/**
 * patients.insuranceType values that mean "a payer covers this patient":
 * "hmo" (private HMO / corporate payer) and "nhia" (the national scheme,
 * formerly NHIS, or a state scheme). Both have a patient_coverages record.
 */
export function isInsured(insuranceType: string | null | undefined): boolean {
  return insuranceType === "hmo" || insuranceType === "nhia";
}

/** Payer types (hmos.payerType) that belong to public health insurance. */
export function isPublicScheme(payerType: string | null | undefined): boolean {
  return payerType === "nhia" || payerType === "state_scheme";
}

/** The patients.insuranceType that goes with a payer. */
export function insuranceTypeForPayer(payerType: string | null | undefined): "hmo" | "nhia" {
  return isPublicScheme(payerType) ? "nhia" : "hmo";
}

const INSURANCE_TYPE_LABEL: Record<string, string> = {
  private: "Private",
  hmo: "HMO",
  nhia: "NHIS / NHIA",
  corporate: "Corporate",
};

export function insuranceTypeLabel(insuranceType: string | null | undefined): string {
  if (!insuranceType) return "—";
  return INSURANCE_TYPE_LABEL[insuranceType] ?? insuranceType.charAt(0).toUpperCase() + insuranceType.slice(1);
}

/** "NHIS / NHIA — Hygeia (NHIA)" for insured patients, else just the type. */
export function insuranceDescription(insuranceType: string | null | undefined, payerName: string | null | undefined): string {
  const label = insuranceTypeLabel(insuranceType);
  return isInsured(insuranceType) && payerName ? `${label} — ${payerName}` : label;
}

/** NHIA programmes an enrollee can belong to (patient_coverages.programme). */
export const NHIA_PROGRAMMES = [
  { key: "public_sector", label: "Public sector (government workers)" },
  { key: "private_sector", label: "Organised private sector" },
  { key: "uniformed", label: "Armed forces, police & uniformed services" },
  { key: "gifship", label: "GIFSHIP (individual, family or group)" },
  { key: "nysc", label: "GIFSHIP — Youth corps member (NYSC)" },
  { key: "tiship", label: "TISHIP (tertiary students)" },
  { key: "bhcpf", label: "BHCPF / Vulnerable Group Fund" },
  { key: "state", label: "State health insurance scheme" },
  { key: "other", label: "Other" },
] as const;

export const NHIA_PROGRAMME_KEYS: string[] = NHIA_PROGRAMMES.map((p) => p.key);

export function programmeLabel(key: string | null | undefined): string | null {
  return NHIA_PROGRAMMES.find((p) => p.key === key)?.label ?? null;
}

/**
 * Programmes whose enrollees the NHIA guidelines (2023) exempt from the 10%
 * medicines co-payment: youth corps members and vulnerable groups. Used to
 * pre-tick the exemption; staff confirm it per patient.
 */
export function isCopayExemptProgramme(key: string | null | undefined): boolean {
  return key === "nysc" || key === "bhcpf";
}

/** The enrollee's usual share of medicines under NHIA. */
export const NHIA_MEDICINE_COPAY_PERCENT = 10;
