"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useToast } from "@/app/contexts/ToastContext";
import { signIn } from "next-auth/react";
import { EyeIcon, EyeSlashIcon } from "@heroicons/react/24/outline";
import { Logo } from "@/app/components/ui/Logo";

const loginSchema = z.object({
  email: z
    .string()
    .min(1, "Email is required")
    .email("Please enter a valid email address"),
  password: z
    .string()
    .min(1, "Password is required"),
});

type LoginFormData = z.infer<typeof loginSchema>;

export default function LoginForm() {
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  // Shown after the password checks out for an account with two-step sign-in.
  const [needsCode, setNeedsCode] = useState(false);
  const [mfaCode, setMfaCode] = useState("");
  const router = useRouter();
  const { showToast } = useToast();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const onSubmit = async (data: LoginFormData) => {
    setIsLoading(true);

    try {
      const result = await signIn("credentials", {
        email: data.email,
        password: data.password,
        mfaCode: needsCode ? mfaCode : "",
        redirect: false,
      });

      if (result?.code === "password_reset_required") {
        setNeedsCode(false);
        showToast(
          "For your security, please set a new password. Use \"Forgot password?\" below and we'll email you a link.",
          "error",
        );
      } else if (result?.code === "mfa_required") {
        setNeedsCode(true);
      } else if (result?.code === "mfa_invalid") {
        setMfaCode("");
        showToast("That code didn't work. Enter the newest code from your authenticator app.", "error");
      } else if (result?.error) {
        setNeedsCode(false);
        setMfaCode("");
        showToast("Invalid email or password. Please try again.", "error");
      } else {
        showToast("Login successful! Redirecting...", "success");
        // Signal the welcome banner to show once, on the page we land on.
        try {
          sessionStorage.setItem("carevault:justLoggedIn", "1");
        } catch {
          /* sessionStorage unavailable — banner simply won't show */
        }

        // Fetch user permissions to determine redirect route
        try {
          const response = await fetch("/api/wai");
          if (response.ok) {
            const userData = await response.json();
            const { getDefaultRoute } = await import(
              "@/lib/utils/getDefaultRoute"
            );
            const defaultRoute = getDefaultRoute(userData.permissions);
            router.push(defaultRoute);
          } else {
            // Fallback to dashboard if we can't fetch permissions
            router.push("/dashboard");
          }
        } catch (error) {
          console.error("Error fetching user data:", error);
          router.push("/dashboard");
        }

        router.refresh();
      }
    } catch {
      showToast(
        "Network error. Please check your connection and try again.",
        "error"
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto bg-white rounded-2xl shadow-xl p-6 md:p-8 border border-gray-200">
      <div className="text-center mb-6">
        <Logo className="h-9 w-auto mx-auto mb-6" />
        <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mb-1">
          Welcome Back
        </h1>
        <p className="text-gray-500">Sign in to your account</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <label
            htmlFor="email"
            className="block text-xs font-semibold text-gray-700 mb-1"
          >
            Email Address *
          </label>
          <input
            type="email"
            id="email"
            {...register("email")}
            className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors ${
              errors.email ? "border-red-500 bg-red-50" : "border-gray-300"
            }`}
            placeholder="e.g., alex@company.com"
          />
          {errors.email && (
            <p className="mt-1 text-xs text-red-500">{errors.email.message}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="password"
            className="block text-xs font-semibold text-gray-700 mb-1"
          >
            Password *
          </label>
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              id="password"
              {...register("password")}
              className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors pr-10 ${
                errors.password ? "border-red-500 bg-red-50" : "border-gray-300"
              }`}
              placeholder="Your password"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-500 hover:text-gray-700"
            >
              {showPassword ? (
                <EyeSlashIcon className="h-5 w-5" aria-hidden="true" />
              ) : (
                <EyeIcon className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
          {errors.password && (
            <p className="mt-1 text-xs text-red-500">
              {errors.password.message}
            </p>
          )}
        </div>

        {needsCode && (
          <div>
            <label htmlFor="mfaCode" className="block text-xs font-semibold text-gray-700 mb-1">
              Authenticator code *
            </label>
            <input
              id="mfaCode"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={6}
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ""))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm tracking-[0.3em] focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="6-digit code"
            />
            <p className="mt-1 text-xs text-gray-500">Open your authenticator app and enter the code shown for CareVault.</p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 pt-2">
          <a
            href="/forgot-password"
            className="text-sm text-blue-600 hover:text-blue-800 font-medium transition-colors"
          >
            Forgot password?
          </a>
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold rounded-lg shadow-md transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed"
        >
          {isLoading ? (
            <span className="flex items-center justify-center">
              <svg
                className="animate-spin -ml-1 mr-3 h-5 w-5 text-white"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                ></circle>
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                ></path>
              </svg>
              Signing In...
            </span>
          ) : (
            "Sign In"
          )}
        </button>

        <p className="text-center text-xs text-gray-500">
          Don&apos;t have an account?{" "}
          <a
            href="/signup"
            className="text-blue-600 hover:text-blue-800 font-semibold transition-colors"
          >
            Sign up here
          </a>
        </p>
      </form>
    </div>
  );
}
