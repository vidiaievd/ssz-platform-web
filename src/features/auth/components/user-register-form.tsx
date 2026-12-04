"use client";

import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";

import { Link, useRouter } from "@/lib/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { registerAction } from "../actions/register";
import { registerSchema, type RegisterInput, type SelfRegisterRole } from "../schemas";
import { track } from "@/lib/analytics/track";
import { useErrorMessage } from '@/lib/errors/use-error-message';
import { useValidationMessage } from '@/features/auth/lib/validation-message';

type Props = {
  role: SelfRegisterRole;
  /** Pre-fill and lock the email field (invite flow). */
  prefillEmail?: string;
  /** Where the confirmed account lands (invite flow, joining a school). */
  next?: string;
  /** Invite token stored server-side as httpOnly cookie to survive email-link click. */
  inviteToken?: string;
  /** A line above the fields, e.g. the school being joined. */
  notice?: string;
};

/**
 * The one registration form (plan 97, §3) — learners, tutors and schools alike: email, the
 * password once, the terms and privacy policy, "I am 18 or older". The address is confirmed on
 * the next screen with the code from the letter.
 */
export function UserRegisterForm({ role, prefillEmail, next, inviteToken, notice }: Props) {
  const t = useTranslations("Auth.Register");
  const tErrors = useErrorMessage();
  const tv = useValidationMessage();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: prefillEmail ? { email: prefillEmail } : undefined,
  });

  function onSubmit(data: RegisterInput) {
    setServerError(null);
    track({ name: 'register_submitted', role });
    startTransition(async () => {
      const result = await registerAction({ ...data, role, inviteToken });
      if (!result.ok) {
        if (result.error.code === "conflict") {
          track({ name: 'register_email_conflict' });
          setError("email", { message: t("emailTaken") });
          toast.error(t("emailTaken"));
        } else {
          const details = result.error.details as Record<string, unknown> | null | undefined;
          const backendErrors = details?.errors as Record<string, string[]> | undefined;
          const firstBackendMessage = backendErrors
            ? Object.values(backendErrors).flat()[0]
            : (details?.detail as string | undefined);
          const message = firstBackendMessage ?? tErrors(result.error);
          setServerError(message);
          toast.error(message);
        }
        return;
      }
      const verifyPath = next
        ? `/verify-email?sent=1&next=${encodeURIComponent(next)}`
        : '/verify-email?sent=1';
      router.replace(verifyPath);
    });
  }

  const legalLink = (href: '/terms' | '/privacy') =>
    function LegalLink(chunks: React.ReactNode) {
      return (
        <Link href={href} target="_blank" className="text-(--ssz-text-link) underline-offset-4 hover:underline">
          {chunks}
        </Link>
      );
    };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      {notice && (
        <p className="rounded-lg bg-muted px-4 py-3 text-sm text-(--ssz-text-secondary)">{notice}</p>
      )}

      <Field label={t("email")} htmlFor="email" error={tv(errors.email?.message)} required>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          hasError={!!errors.email}
          disabled={isPending || !!prefillEmail}
          readOnly={!!prefillEmail}
          {...register("email")}
        />
      </Field>

      <Field label={t("password")} htmlFor="password" error={tv(errors.password?.message)} required>
        <div className="relative">
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            hasError={!!errors.password}
            disabled={isPending}
            className="pr-10"
            {...register("password")}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? t("hidePassword") : t("showPassword")}
            aria-pressed={showPassword}
            className="absolute inset-y-0 right-0 flex items-center px-3 text-(--ssz-text-muted) hover:text-(--ssz-text-primary)"
          >
            {showPassword ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
          </button>
        </div>
      </Field>

      {/* Radix renders a button: `register()`'s onChange never fires on it, so the value goes through Controller. */}
      <Field error={tv(errors.acceptedTerms?.message)}>
        <Controller
          control={control}
          name="acceptedTerms"
          render={({ field }) => (
            <div className="flex items-start gap-2">
              <Checkbox
                id="acceptedTerms"
                checked={field.value === true}
                onCheckedChange={(val) => field.onChange(val === true)}
                onBlur={field.onBlur}
                disabled={isPending}
                className="mt-0.5"
              />
              <Label htmlFor="acceptedTerms" className="font-normal leading-snug">
                {t.rich("acceptedTerms", { terms: legalLink('/terms'), privacy: legalLink('/privacy') })}
              </Label>
            </div>
          )}
        />
      </Field>

      <Field error={tv(errors.ageConfirmed?.message)}>
        <Controller
          control={control}
          name="ageConfirmed"
          render={({ field }) => (
            <div className="flex items-start gap-2">
              <Checkbox
                id="ageConfirmed"
                checked={field.value === true}
                onCheckedChange={(val) => field.onChange(val === true)}
                onBlur={field.onBlur}
                disabled={isPending}
                className="mt-0.5"
              />
              <Label htmlFor="ageConfirmed" className="font-normal leading-snug">
                {t("ageConfirmed")}
              </Label>
            </div>
          )}
        />
      </Field>

      {serverError && (
        <p role="alert" className="text-sm text-error">
          {serverError}
        </p>
      )}

      <Button type="submit" loading={isPending} className="w-full">
        {t("submit")}
      </Button>

      <p className="text-center text-sm text-(--ssz-text-muted)">
        {t("hasAccount")}{" "}
        <Link href="/login" className="text-(--ssz-text-link) hover:underline">
          {t("signIn")}
        </Link>
      </p>
    </form>
  );
}
