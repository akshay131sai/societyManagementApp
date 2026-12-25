import { CheckCircle2, Eye, EyeOff, KeyRound } from "lucide-react";
import * as React from "react";
import { Link, useSearchParams } from "react-router-dom";

import {
  NFButton,
  NFCard,
  NFCardBody,
  NFField,
  NFInput,
} from "@/components/nestflow/primitives";
import { ApiError, api } from "@/services/api";

export default function SetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";

  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [savedEmail, setSavedEmail] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!token) {
      setError("Missing password setup token. Please open the link from your email.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post<{ email: string; password_set: boolean }>(
        "/auth/set-password",
        { token, password },
      );
      setSavedEmail(res.email);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not save your password. The link may have expired.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[var(--nf-background)] px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <span
            className="mb-4 flex size-12 items-center justify-center rounded-full text-lg font-bold text-[var(--nf-primary-foreground)] nf-shadow-sm"
            style={{ backgroundColor: "var(--nf-primary)" }}
            aria-hidden
          >
            N
          </span>
          <h1 className="text-2xl font-medium tracking-[-0.02em] text-[var(--nf-text)]">
            Set your password
          </h1>
          <p className="mt-1.5 text-sm text-[var(--nf-text-muted)]">
            Create a password to activate your NestFlow account and sign in.
          </p>
        </div>

        <NFCard>
          <NFCardBody>
            {savedEmail ? (
              <div className="space-y-4 py-2 text-center">
                <CheckCircle2
                  className="mx-auto size-10 text-[var(--nf-success)]"
                  aria-hidden
                />
                <div>
                  <h2 className="text-base font-medium text-[var(--nf-text)]">
                    Password saved
                  </h2>
                  <p className="mt-1 text-sm text-[var(--nf-text-muted)]">
                    Your account (<span className="font-medium text-[var(--nf-text)]">{savedEmail}</span>) is ready. You can now sign in with your new password.
                  </p>
                </div>
                <Link
                  to="/login"
                  className="inline-flex w-full items-center justify-center rounded-full bg-[var(--nf-primary)] px-5 py-2.5 text-sm font-medium text-[var(--nf-primary-foreground)] transition-colors hover:bg-[var(--nf-primary-hover)]"
                >
                  Go to Sign in
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {!token && (
                  <div
                    role="alert"
                    className="rounded-[var(--nf-radius-sm)] border border-[var(--nf-warning)]/30 bg-[var(--nf-warning-subtle)] px-3.5 py-2.5 text-sm text-[var(--nf-warning)]"
                  >
                    No invite token found in this URL. Please open the full link sent to your email.
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="rounded-[var(--nf-radius-sm)] border border-[var(--nf-danger)]/25 bg-[var(--nf-danger-subtle)] px-3.5 py-2.5 text-sm text-[var(--nf-danger)]"
                  >
                    {error}
                  </div>
                )}

                <NFField label="New password" hint="At least 8 characters." required>
                  <div className="relative">
                    <NFInput
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="Enter your new password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pr-10"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--nf-text-muted)] transition-colors hover:bg-[var(--nf-text)]/[0.06] hover:text-[var(--nf-text)]"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </NFField>

                <NFField label="Confirm password" required>
                  <NFInput
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Re-enter your new password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    required
                  />
                </NFField>

                <NFButton
                  type="submit"
                  className="w-full rounded-full"
                  loading={submitting}
                  disabled={!token}
                >
                  <KeyRound className="size-4" aria-hidden /> Save password
                </NFButton>

                <p className="text-center text-xs text-[var(--nf-text-muted)]">
                  Already have a password?{" "}
                  <Link
                    to="/login"
                    className="font-medium text-[var(--nf-primary)] hover:underline"
                  >
                    Sign in
                  </Link>
                </p>
              </form>
            )}
          </NFCardBody>
        </NFCard>
      </div>
    </div>
  );
}
