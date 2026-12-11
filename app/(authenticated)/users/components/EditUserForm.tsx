"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { EyeIcon, EyeSlashIcon } from "@heroicons/react/24/outline";
import useSWR from "swr";
import { fetcher } from "@/lib/fetcher";
import { userSchema, UserFormData, LICENSE_COUNCILS } from "./schema";
import { passwordProblem } from "@/lib/passwordPolicy";
import { User } from "@/lib/db/schema";

interface EditUserFormProps {
  user: User;
  onSubmit: (data: UserFormData) => Promise<void>;
  onCancel: () => void;
}

export default function EditUserForm({ user, onSubmit, onCancel }: EditUserFormProps) {
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<UserFormData>({
    resolver: zodResolver(userSchema),
    defaultValues: {
      firstname:    user.firstname    || "",
      lastname:     user.lastname     || "",
      gender:       user.gender       || "",
      username:     user.username     || "",
      email:        user.email        || "",
      password:     "",
      roleId:       user.roleId       ? String(user.roleId)       : "",
      departmentId: user.departmentId ? String(user.departmentId) : "",
      licenseNumber:  user.licenseNumber  || "",
      licenseCouncil: user.licenseCouncil || "",
    },
  });

  const { data: roles, isLoading: rolesLoading } = useSWR<{ id: number; name: string }[]>(
    "/api/roles",
    fetcher,
  );
  const { data: depts = [] } = useSWR<{ id: number; name: string }[]>("/api/departments", fetcher);

  const onFormSubmit = async (data: UserFormData) => {
    const passwordError = data.password ? passwordProblem(data.password) : null;
    if (passwordError) {
      setError("password", { type: "manual", message: passwordError });
      return;
    }
    try {
      await onSubmit({ ...data, roleId: data.roleId ? data.roleId : undefined });
    } catch (err) {
      console.error(err);
    }
  };

  // Wait for roles before mounting the form so defaultValues finds a matching <option>
  if (rolesLoading || !roles) {
    return (
      <div className="flex justify-center items-center h-48">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onFormSubmit)} className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">First Name</label>
          <input
            type="text"
            {...register("firstname")}
            className={`w-full px-3 py-2 border rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 ${errors.firstname ? "border-red-500" : "border-gray-300"}`}
          />
          {errors.firstname && <p className="mt-1 text-xs text-red-500">{errors.firstname.message}</p>}
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Last Name</label>
          <input
            type="text"
            {...register("lastname")}
            className={`w-full px-3 py-2 border rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 ${errors.lastname ? "border-red-500" : "border-gray-300"}`}
          />
          {errors.lastname && <p className="mt-1 text-xs text-red-500">{errors.lastname.message}</p>}
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Gender</label>
        <select
          {...register("gender")}
          className={`w-full px-3 py-2 border rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 ${errors.gender ? "border-red-500" : "border-gray-300"}`}
        >
          <option value="">Select gender</option>
          <option value="male">Male</option>
          <option value="female">Female</option>
          <option value="other">Other</option>
        </select>
        {errors.gender && <p className="mt-1 text-xs text-red-500">{errors.gender.message}</p>}
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Username</label>
        <input
          type="text"
          {...register("username")}
          className={`w-full px-3 py-2 border rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 ${errors.username ? "border-red-500" : "border-gray-300"}`}
        />
        {errors.username && <p className="mt-1 text-xs text-red-500">{errors.username.message}</p>}
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
        <input
          type="email"
          {...register("email")}
          className={`w-full px-3 py-2 border rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 ${errors.email ? "border-red-500" : "border-gray-300"}`}
        />
        {errors.email && <p className="mt-1 text-xs text-red-500">{errors.email.message}</p>}
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
        <select
          {...register("roleId")}
          className={`w-full px-3 py-2 border rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 ${errors.roleId ? "border-red-500" : "border-gray-300"}`}
        >
          <option value="">Select a role</option>
          {roles.map((role) => (
            <option key={role.id} value={String(role.id)}>
              {role.name}
            </option>
          ))}
        </select>
        {errors.roleId && <p className="mt-1 text-xs text-red-500">{errors.roleId.message}</p>}
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Department <span className="text-gray-400 font-normal">(optional)</span>
        </label>
        <select
          {...register("departmentId")}
          className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
        >
          <option value="">No department</option>
          {depts.map((d) => (
            <option key={d.id} value={String(d.id)}>{d.name}</option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Professional Council <span className="text-gray-400 font-normal">(optional)</span>
          </label>
          <select
            {...register("licenseCouncil")}
            className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="">Not a licensed clinician</option>
            {LICENSE_COUNCILS.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Licence / Registration No. <span className="text-gray-400 font-normal">(optional)</span>
          </label>
          <input
            type="text"
            placeholder="e.g. MDCN/R/12345"
            {...register("licenseNumber")}
            className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          New Password (leave blank to keep current)
        </label>
        <div className="relative">
          <input
            type={showPassword ? "text" : "password"}
            {...register("password")}
            className={`w-full px-3 py-2 border rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 pr-10 ${errors.password ? "border-red-500" : "border-gray-300"}`}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-500 hover:text-gray-700"
          >
            {showPassword ? <EyeSlashIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
          </button>
        </div>
        {errors.password && <p className="mt-1 text-xs text-red-500">{errors.password.message}</p>}
      </div>

      <div className="rounded-md border border-gray-200 p-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-gray-600">Lost their phone? Reset two-step sign-in so they can set it up again.</p>
        <button
          type="button"
          onClick={async () => {
            if (!window.confirm(`Reset two-step sign-in for ${user.firstname} ${user.lastname}?`)) return;
            const res = await fetch(`/api/users/${user.id}/mfa`, { method: "DELETE" });
            const json = await res.json().catch(() => ({}));
            window.alert(res.ok ? "Two-step sign-in has been reset." : json.error || "Couldn't reset it.");
          }}
          className="px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
        >
          Reset two-step sign-in
        </button>
      </div>

      <div className="flex justify-end gap-3 pt-4">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
        >
          {isSubmitting ? "Saving..." : "Update User"}
        </button>
      </div>
    </form>
  );
}
