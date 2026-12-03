"use client";

import { useState, useTransition, useRef, useEffect, useMemo } from "react";
import { useTranslations, useFormatter } from "next-intl";
import { AlertTriangle, Building2, Globe, UserCheck } from "lucide-react";
import { toast } from "sonner";

import { Link, useRouter } from "@/lib/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { InvitePreview, InvitationRole } from "@/features/invitations/types";
import type { CurrentUser } from "@/features/auth/types/current-user";
import { acceptInvitation } from "@/features/invitations/api/mutations";
import { wsHref } from '@/features/workspaces/lib/href';

// Language endonyms — proper nouns, not translated
const LANG_NAMES: Record<string, string> = {
  nb: "Norsk",
  en: "English",
  uk: "Українська",
  ru: "Русский",
  de: "Deutsch",
  fr: "Français",
  es: "Español",
  it: "Italiano",
  pl: "Polski",
  ar: "العربية",
};

/**
 * The role the invitee registers with. A teacher registers as a learner: `teacher` is never
 * self-assigned (plan 97, Р7) — accepting the invitation gives it.
 */
function inviteRoleToAuthRole(role: InvitationRole): 'school_admin' | 'student' {
  if (role === 'TEACHER' || role === 'STUDENT') return 'student';
  return 'school_admin';
}

type Props = {
  token: string;
  preview: InvitePreview;
  currentUser: CurrentUser | null;
};

function resolveWorkspacePath(preview: InvitePreview): string {
  if (preview.role === "STUDENT" || !preview.schoolSlug) {
    return "/student";
  }
  return wsHref(preview.schoolSlug);
}

export function InviteCard({ token, preview, currentUser }: Props) {
  // A tutoring invitation names no school — the tutor's own name is all there is.
  const isTutoring = preview.schoolName === null;
  const t = useTranslations("Invite");
  const tRoles = useTranslations("Invitations.roles");
  const formatter = useFormatter();
  const router = useRouter();

  const [now] = useState<number>(() => Date.now());
  const [isPending, startTransition] = useTransition();
  const [liveMessage, setLiveMessage] = useState("");
  const h1Ref = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    h1Ref.current?.focus();
  }, []);

  const workspacePath = resolveWorkspacePath(preview);
  const { expiresDate, expiringSoon } = useMemo(() => {
    const expires = new Date(preview.expiresAt);
    const days = (expires.getTime() - now) / (1000 * 60 * 60 * 24);
    return { expiresDate: expires, expiringSoon: days <= 2 };
  }, [preview.expiresAt, now]);

  const formattedExpiry = formatter.dateTime(expiresDate, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  const hasEmailMismatch =
    currentUser?.email != null &&
    currentUser.email.toLowerCase() !== preview.email.toLowerCase();

  // Derive greeting name from firstName + lastName
  const greetingName = [preview.firstName, preview.lastName]
    .filter(Boolean)
    .join(" ") || null;

  const showLanguages =
    preview.role === "TEACHER" &&
    Array.isArray(preview.teachingLanguages) &&
    preview.teachingLanguages.length > 0;

  function handleAccept() {
    setLiveMessage(t("accept.syncing"));
    startTransition(async () => {
      const result = await acceptInvitation(token);
      if (!result.ok) {
        if (result.reason === "unauthenticated") {
          router.replace(`/login?redirect=/invite/${token}`);
          return;
        }
        if (result.reason === "terminal") {
          setLiveMessage(t("accept.error"));
          router.refresh();
          return;
        }
        setLiveMessage(t("accept.error"));
        toast.error(t("accept.error"));
        return;
      }
      const message = result.alreadyMember
        ? t(isTutoring ? "accept.alreadyMemberTutoring" : "accept.alreadyMember")
        : isTutoring
          ? t("accept.successTutoring")
          : t("accept.success", { schoolName: preview.schoolName ?? "" });
      setLiveMessage(message);
      toast.success(message);
      router.replace(workspacePath);
    });
  }

  return (
    <div className="flex flex-col gap-6">

      {/* Greeting */}
      <div className="flex flex-col gap-1 text-center">
        <h1
          ref={h1Ref}
          tabIndex={-1}
          className="text-2xl font-semibold text-(--ssz-text-primary) outline-none"
        >
          {greetingName
            ? t("greeting.withName", { name: greetingName })
            : t("greeting.noName")}
        </h1>
        <p className="text-sm text-(--ssz-text-muted)">
          {isTutoring
            ? preview.invitedByName
              ? t("title.invitedByTutor", { tutorName: preview.invitedByName })
              : t("title.invitedByTutorUnnamed")
            : t("title.invited", { schoolName: preview.schoolName ?? "" })}
        </p>
      </div>

      {/* Invitation details card */}
      <div className="rounded-xl border border-border bg-surface divide-y divide-border">

        {/* School — a tutoring invitation has none */}
        {!isTutoring && (
          <div className="flex items-start gap-3 px-5 py-3.5">
            <Building2 className="size-4 shrink-0 mt-0.5 text-(--ssz-text-muted)" aria-hidden />
            <div className="min-w-0">
              <p className="text-xs text-(--ssz-text-muted) mb-0.5">{t("detail.school")}</p>
              <p className="text-sm font-medium text-(--ssz-text-primary)">{preview.schoolName}</p>
            </div>
          </div>
        )}

        {/* Role */}
        <div className="flex items-start gap-3 px-5 py-3.5">
          <UserCheck className="size-4 shrink-0 mt-0.5 text-(--ssz-text-muted)" aria-hidden />
          <div className="min-w-0">
            <p className="text-xs text-(--ssz-text-muted) mb-0.5">{t("detail.role")}</p>
            <p className="text-sm font-medium text-(--ssz-text-primary)">{tRoles(preview.role)}</p>
          </div>
        </div>

        {/* Teaching languages — teacher only */}
        {showLanguages && (
          <div className="flex items-start gap-3 px-5 py-3.5">
            <Globe className="size-4 shrink-0 mt-0.5 text-(--ssz-text-muted)" aria-hidden />
            <div className="min-w-0">
              <p className="text-xs text-(--ssz-text-muted) mb-1.5">{t("detail.languages")}</p>
              <div className="flex flex-wrap gap-1.5">
                {preview.teachingLanguages!.map(({ code, level }) => (
                  <Badge key={code} variant="muted" className="text-xs font-normal">
                    {LANG_NAMES[code] ?? code.toUpperCase()}
                    <span className="ml-1.5 font-medium text-(--ssz-text-muted)">{level}</span>
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Meta: invited by, email, expiry */}
        <div className="px-5 py-3.5 flex flex-col gap-1.5">
          {preview.invitedByName && (
            <p className="text-xs text-(--ssz-text-secondary)">
              <span className="text-(--ssz-text-muted)">{t("detail.invitedBy")}: </span>
              {preview.invitedByName}
            </p>
          )}
          <p className="text-xs text-(--ssz-text-secondary)">
            <span className="text-(--ssz-text-muted)">{t("detail.forEmail")}: </span>
            <span className="font-mono">{preview.email}</span>
          </p>
          <p className={`text-xs ${expiringSoon ? "font-medium text-amber-600 dark:text-amber-400" : "text-(--ssz-text-muted)"}`}>
            <span className={expiringSoon ? "" : "text-(--ssz-text-muted)"}>{t("detail.expiresAt")}: </span>
            {formattedExpiry}
          </p>
        </div>
      </div>

      {/* Email mismatch warning */}
      {hasEmailMismatch && (
        <div
          role="alert"
          className="flex gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-800 dark:bg-amber-950"
        >
          <AlertTriangle
            className="size-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5"
            aria-hidden
          />
          <div className="flex flex-col gap-1">
            <p className="text-sm font-medium text-amber-800 dark:text-amber-200">
              {t("mismatch.title")}
            </p>
            <p className="text-sm text-amber-700 dark:text-amber-300">
              {t("mismatch.body", {
                inviteEmail: preview.email,
                currentEmail: currentUser!.email!,
              })}
            </p>
          </div>
        </div>
      )}

      {/* Live region for accept status */}
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {liveMessage}
      </div>

      {/* CTA */}
      <div className="flex flex-col gap-2">
        {!currentUser ? (
          <>
            {preview.kind === "register" ? (
              <>
                <Button asChild className="w-full">
                  <Link
                    href={`/register?invite=${token}&email=${encodeURIComponent(preview.email)}&role=${inviteRoleToAuthRole(preview.role)}`}
                  >
                    {t("cta.createAccount")}
                  </Link>
                </Button>
                <Button asChild variant="ghost" className="w-full">
                  <Link href={`/login?redirect=/invite/${token}`}>
                    {t("cta.haveAccount")}
                  </Link>
                </Button>
              </>
            ) : (
              <Button asChild className="w-full">
                <Link href={`/login?redirect=/invite/${token}`}>
                  {t("cta.signInToAccept")}
                </Link>
              </Button>
            )}
          </>
        ) : hasEmailMismatch ? (
          <>
            <Button asChild variant="outline" className="w-full">
              <Link href={`/login?redirect=/invite/${token}`}>
                {t("cta.signInAsInvitee", { email: preview.email })}
              </Link>
            </Button>
            <Button asChild variant="ghost" className="w-full">
              <Link href={`/login?redirect=/invite/${token}`}>
                {t("cta.notYou")}
              </Link>
            </Button>
          </>
        ) : (
          <>
            <Button
              onClick={handleAccept}
              disabled={isPending}
              loading={isPending}
              aria-busy={isPending}
              className="w-full"
            >
              {isPending ? t("accept.syncing") : t("cta.accept")}
            </Button>
            <Button asChild variant="ghost" className="w-full">
              <Link href="/login">{t("cta.notYou")}</Link>
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
