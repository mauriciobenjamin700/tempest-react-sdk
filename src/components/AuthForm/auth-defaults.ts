import { useMemo } from "react";

import { AUTH_MESSAGES } from "@/i18n/messages/auth";
import { fill, useTempestText } from "@/i18n/use-tempest-text";
import { createAuthSchemas, type AuthSchemas } from "./auth-schemas";
import type { AuthField, AuthFormLabels } from "./types";

/** A `tempest.auth.*` key. */
type AuthMessageKey = keyof (typeof AUTH_MESSAGES)["en"];

/** Resolves one auth sentence. */
type AuthText = (key: AuthMessageKey) => string;

/** The default field lists of the four presets, in one language. */
interface AuthFieldLists {
    login: readonly AuthField<"email" | "password">[];
    signUp: readonly AuthField<"name" | "email" | "password">[];
    forgotPassword: readonly AuthField<"email">[];
    resetPassword: readonly AuthField<"password" | "confirmPassword">[];
}

/**
 * Build the presets' default fields from a resolver.
 *
 * One function for both the exported pt-BR constants and the lists a preset builds
 * from the active `I18nProvider`, so the two never drift apart.
 *
 * @param t - Resolves a `tempest.auth.*` sentence.
 * @returns The four lists.
 */
function authFields(t: AuthText): AuthFieldLists {
    const email = {
        name: "email",
        type: "email",
        label: t("tempest.auth.email"),
        placeholder: t("tempest.auth.emailPlaceholder"),
    } as const;
    return {
        login: [email, { name: "password", type: "password", label: t("tempest.auth.password") }],
        signUp: [
            { name: "name", label: t("tempest.auth.name"), autoComplete: "name" },
            email,
            {
                name: "password",
                type: "password",
                label: t("tempest.auth.password"),
                autoComplete: "new-password",
                showStrength: true,
            },
        ],
        forgotPassword: [{ ...email, helperText: t("tempest.auth.forgotHelper") }],
        resetPassword: [
            {
                name: "password",
                type: "password",
                label: t("tempest.auth.newPassword"),
                autoComplete: "new-password",
                showStrength: true,
            },
            {
                name: "confirmPassword",
                type: "password",
                label: t("tempest.auth.confirmPassword"),
                autoComplete: "new-password",
            },
        ],
    };
}

/**
 * The pt-BR table as a resolver.
 *
 * @param key - The sentence.
 * @returns The pt-BR sentence.
 */
function ptBR(key: AuthMessageKey): string {
    return fill(AUTH_MESSAGES["pt-BR"][key]);
}

const PT_BR_FIELDS: AuthFieldLists = authFields(ptBR);

/** PT-BR defaults of {@link AuthFormLabels}. `AuthForm` itself follows the `I18nProvider`. */
export const DEFAULT_AUTH_FORM_LABELS: AuthFormLabels = {
    divider: ptBR("tempest.auth.divider"),
    error: ptBR("tempest.auth.error"),
};

/**
 * Default fields of `LoginForm`: e-mail and password, in pt-BR.
 *
 * Exported, like the other presets' lists, so an app extends the defaults
 * (`[...LOGIN_FIELDS, { name: "remember", type: "checkbox", … }]`) instead of
 * retyping them. The form itself, without a `fields` prop, builds the same list
 * in the active `I18nProvider`'s language.
 */
export const LOGIN_FIELDS: readonly AuthField<"email" | "password">[] = PT_BR_FIELDS.login;

/** Default fields of `SignUpForm`: name, e-mail and a password with strength meter (pt-BR). */
export const SIGN_UP_FIELDS: readonly AuthField<"name" | "email" | "password">[] =
    PT_BR_FIELDS.signUp;

/** Default fields of `ForgotPasswordForm`: the e-mail, with a line saying what happens next (pt-BR). */
export const FORGOT_PASSWORD_FIELDS: readonly AuthField<"email">[] = PT_BR_FIELDS.forgotPassword;

/** Default fields of `ResetPasswordForm`: new password (with strength meter) and confirmation (pt-BR). */
export const RESET_PASSWORD_FIELDS: readonly AuthField<"password" | "confirmPassword">[] =
    PT_BR_FIELDS.resetPassword;

/** What the auth forms read from the active `I18nProvider`. */
export interface AuthDefaults {
    /** Resolves a `tempest.auth.*` sentence. */
    t: AuthText;
    /** The presets' schemas, with messages in the active language. */
    schemas: AuthSchemas;
    /** The presets' default fields, in the active language. */
    fields: AuthFieldLists;
}

/**
 * The auth forms' defaults in the active language (#878).
 *
 * Internal. Schemas and fields are rebuilt only when the language changes —
 * `useTempestText` keeps `t` stable while the locale is — so `useZodForm` gets the
 * same resolver on every render.
 *
 * @returns The resolver, schemas and fields.
 */
export function useAuthDefaults(): AuthDefaults {
    const { t } = useTempestText(AUTH_MESSAGES);
    return useMemo<AuthDefaults>(
        () => ({
            t,
            fields: authFields(t),
            schemas: createAuthSchemas({
                emailRequired: t("tempest.auth.emailRequired"),
                emailInvalid: t("tempest.auth.emailInvalid"),
                passwordMin: t("tempest.auth.passwordMin"),
                nameRequired: t("tempest.auth.nameRequired"),
                confirmPassword: t("tempest.auth.confirmPassword"),
                passwordMismatch: t("tempest.auth.passwordMismatch"),
            }),
        }),
        [t],
    );
}
