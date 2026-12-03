/**
 * Versions of the legal texts a person accepts at registration (plan 97, Р8). auth-service stores
 * the version with the consent and does not check it against a "current" one — this file is the
 * only place that knows it, and `/terms` and `/privacy` show the same value. A new text is a new
 * version here: consents given to the old one stay as they were.
 *
 * The texts are placeholders until plan 91, phase 6 (the lawyer's texts).
 */
export const TERMS_VERSION = '2026-12-03-draft';
export const PRIVACY_VERSION = '2026-12-03-draft';
