"use client";

import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { Link, useRouter } from "@/lib/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { registerAction } from "../actions/register";
import { passwordSchema } from "../schemas";
import { track } from "@/lib/analytics/track";
import { useErrorMessage } from '@/lib/errors/use-error-message';
import { useValidationMessage } from '@/features/auth/lib/validation-message';

const schoolSchema = z
  .object({
    email: z.string().email("emailInvalid"),
    password: passwordSchema,
    passwordConfirm: z.string(),
    acceptedTerms: z.literal(true, { message: "termsRequired" }),
  })
  .refine((d) => d.password === d.passwordConfirm, {
    message: "passwordsMismatch",
    path: ["passwordConfirm"],
  });

type SchoolInput = z.infer<typeof schoolSchema>;

type Props = {
  role: 'student' | 'teacher' | 'tutor' | 'school_admin';
  /** Pre-fill and lock the email field (invite flow). */
  prefillEmail?: string;
  /** Where to redirect after successful registration (invite flow). */
  next?: string;
  /** Invite token stored server-side as httpOnly cookie to survive email-link click. */
  inviteToken?: string;
};

export function UserRegisterForm({ role, prefillEmail, next, inviteToken }: Props) {
  const t = useTranslations("Auth.Register");
  const tErrors = useErrorMessage();
  const tv = useValidationMessage();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<SchoolInput>({
    resolver: zodResolver(schoolSchema),
    defaultValues: prefillEmail ? { email: prefillEmail } : undefined,
  });

  function onSubmit(data: SchoolInput) {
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
        ? `/verify-email?next=${encodeURIComponent(next)}`
        : '/verify-email';
      router.replace(verifyPath);
    });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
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
        <Input
          id="password"
          type="password"
          autoComplete="new-password"
          hasError={!!errors.password}
          disabled={isPending}
          {...register("password")}
        />
      </Field>

      <Field
        label={t("passwordConfirm")}
        htmlFor="passwordConfirm"
        error={tv(errors.passwordConfirm?.message)}
        required
      >
        <Input
          id="passwordConfirm"
          type="password"
          autoComplete="new-password"
          hasError={!!errors.passwordConfirm}
          disabled={isPending}
          {...register("passwordConfirm")}
        />
      </Field>

      <Field error={tv(errors.acceptedTerms?.message)}>
        <Controller
          control={control}
          name="acceptedTerms"
          render={({ field }) => (
            <div className="flex items-center gap-2">
              <Checkbox
                id="acceptedTerms"
                checked={field.value === true}
                onCheckedChange={(val) => field.onChange(val === true)}
                disabled={isPending}
              />
              <Label htmlFor="acceptedTerms" className="font-normal">
                {t("acceptedTerms")}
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
