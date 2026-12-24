import type { FieldErrors, UseFormRegister, UseFormSetValue } from "react-hook-form";
import { BuildingOffice2Icon, IdentificationIcon } from "@heroicons/react/24/outline";
import { isCopayExemptProgramme, NHIA_PROGRAMMES } from "@/lib/insurance";
import FormInput from "./form/FormInput";
import FormSelect from "./form/FormSelect";
import type { PatientFormData } from "./patientForm";

interface NhiaFieldsProps {
  register: UseFormRegister<PatientFormData>;
  setValue: UseFormSetValue<PatientFormData>;
  errors: FieldErrors<PatientFormData>;
  registeredHere: PatientFormData["registeredHere"];
}

/**
 * NHIS / NHIA details on the registration form that decide how the patient is
 * billed: their programme, whether this hospital is their registered primary
 * provider (capitation), and whether they're exempt from the medicines co-pay.
 */
export default function NhiaFields({ register, setValue, errors, registeredHere }: NhiaFieldsProps) {
  return (
    <div className="space-y-4 rounded-xl border border-gray-200 bg-gray-50 p-4 animate-fade-in">
      <FormSelect
        id="programme"
        label="NHIA Programme"
        icon={<IdentificationIcon className="h-4 w-4" />}
        options={[{ value: "", label: "Select programme" }, ...NHIA_PROGRAMMES.map((p) => ({ value: p.key, label: p.label }))]}
        error={errors.programme}
        register={register("programme", {
          required: "Select the NHIA programme",
          onChange: (e) => setValue("copayExempt", isCopayExemptProgramme(e.target.value)),
        })}
      />

      <fieldset>
        <legend className="text-sm font-semibold text-gray-700">Is this hospital the patient&apos;s registered NHIS hospital? *</legend>
        <p className="mt-0.5 text-xs text-gray-500">
          It&apos;s named on their NHIA card or in the MyNHIA app. Their HMO pays this hospital a fixed amount for primary
          care only if they&apos;re registered here.
        </p>
        <div className="mt-2 flex flex-wrap gap-4">
          {([["yes", "Yes, registered here"], ["no", "No, registered at another hospital"]] as const).map(([value, label]) => (
            <label key={value} className="inline-flex items-center gap-2 text-sm text-gray-800">
              <input
                type="radio"
                value={value}
                {...register("registeredHere", { required: "Choose whether the patient is registered here" })}
                className="h-4 w-4 border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              {label}
            </label>
          ))}
        </div>
        {errors.registeredHere && <p className="mt-1 text-sm text-red-600">{errors.registeredHere.message}</p>}
      </fieldset>

      {registeredHere === "no" && (
        <FormInput
          id="primaryProvider"
          label="Registered hospital"
          icon={<BuildingOffice2Icon className="h-4 w-4" />}
          placeholder="Name of the hospital they're registered with"
          optional
          error={errors.primaryProvider}
          register={register("primaryProvider")}
        />
      )}

      <label className="flex items-start gap-2 text-sm text-gray-800">
        <input
          type="checkbox"
          {...register("copayExempt")}
          className="mt-0.5 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
        />
        <span>
          Exempt from the medicines co-pay
          <span className="block text-xs text-gray-500">Applies to youth corps members and vulnerable groups.</span>
        </span>
      </label>
    </div>
  );
}
