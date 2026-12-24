import { isInsured } from "@/lib/insurance";

/** The register/edit patient form (shared by Create/EditPatientModal and the
 * field groups they render). Consent is only asked for on registration. */
export interface PatientFormData {
  firstname: string;
  lastname: string;
  gender: string;
  dob: string;
  maidenName: string;
  nin: string;
  email: string;
  countryCode: string;
  phone: string;
  insuranceType: string;
  hmoId?: string;
  policyNumber?: string;
  // NHIS / NHIA patients only (NhiaFields).
  programme: string;
  registeredHere: "" | "yes" | "no";
  primaryProvider: string;
  copayExempt: boolean;
  nextOfKinFirstname: string;
  nextOfKinLastname: string;
  nextOfKinRelationship: string;
  nextOfKinAddress: string;
  nextOfKinPhone: string;
  nextOfKinEmail: string;
  consentGiven?: boolean;
}

export const EMPTY_NHIA_FIELDS: Pick<PatientFormData, "programme" | "registeredHere" | "primaryProvider" | "copayExempt"> = {
  programme: "",
  registeredHere: "",
  primaryProvider: "",
  copayExempt: false,
};

/** The form as the patients API expects it (registeredHere as a boolean). */
export function toPatientPayload(data: PatientFormData) {
  const { programme, registeredHere, primaryProvider, copayExempt, ...rest } = data;
  if (data.insuranceType !== "nhia") return rest;
  return { ...rest, programme, registeredHere: registeredHere === "yes", primaryProvider, copayExempt };
}

/** Payer + number are required for insured patients; returns what's missing. */
export function insuranceFieldErrors(data: PatientFormData): { field: "hmoId" | "policyNumber"; message: string } | null {
  if (!isInsured(data.insuranceType)) return null;
  const nhia = data.insuranceType === "nhia";
  if (!data.hmoId) {
    return { field: "hmoId", message: nhia ? "Please select the NHIA HMO or state scheme" : "Please select an HMO" };
  }
  if (!data.policyNumber?.trim()) {
    return { field: "policyNumber", message: nhia ? "NHIS / NHIA number is required" : "Policy number is required for HMO insurance" };
  }
  return null;
}
