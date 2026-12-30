import { z } from "zod";

/**
 * The sentences the auth schemas report, one per rule.
 *
 * The four preset forms build their schemas from the active `I18nProvider`
 * through {@link createAuthSchemas}, under the `tempest.auth.*` keys of the same
 * names; this type is what an app passes to build them in its own language
 * outside a form (a server action, a test).
 */
export interface AuthSchemaMessages {
    /** Empty e-mail. `"Informe seu e-mail"`. */
    emailRequired: string;
    /** Malformed e-mail. `"Informe um e-mail válido"`. */
    emailInvalid: string;
    /** Password under 8 characters. `"A senha deve ter no mínimo 8 caracteres"`. */
    passwordMin: string;
    /** Name under 3 characters. `"Informe seu nome completo"`. */
    nameRequired: string;
    /** Empty confirmation. `"Confirme a nova senha"`. */
    confirmPassword: string;
    /** Confirmation that differs from the password. `"As senhas não coincidem"`. */
    passwordMismatch: string;
}

/**
 * The pt-BR sentences — what the module-level schemas (`loginSchema`, …) carry.
 *
 * Ported from the `tempest.auth.*` pt-BR table; spelled out here so importing a
 * schema does not pull the catalog in.
 */
const PT_BR: AuthSchemaMessages = {
    emailRequired: "Informe seu e-mail",
    emailInvalid: "Informe um e-mail válido",
    passwordMin: "A senha deve ter no mínimo 8 caracteres",
    nameRequired: "Informe seu nome completo",
    confirmPassword: "Confirme a nova senha",
    passwordMismatch: "As senhas não coincidem",
};

/**
 * An e-mail field: trimmed and lower-cased *before* it is validated.
 *
 * The order is the point. Validating first rejects `" ana@x.com"` pasted with a
 * trailing space from a password manager, and a backend that compares e-mails
 * case-sensitively creates a second account for `Ana@x.com`. An empty value gets
 * its own sentence instead of "e-mail inválido", which reads like an accusation
 * on a field the user simply has not reached yet.
 *
 * @param messages - The two sentences. Default pt-BR.
 * @returns A schema producing the normalized address.
 */
export function authEmail(
    messages: Pick<AuthSchemaMessages, "emailRequired" | "emailInvalid"> = PT_BR,
): z.ZodPipe<z.ZodString, z.ZodEmail> {
    return z
        .string()
        .trim()
        .toLowerCase()
        .min(1, messages.emailRequired)
        .pipe(z.email(messages.emailInvalid));
}

/**
 * Optional upper-bound configuration for {@link authPassword}.
 *
 * Leave `maxLength` unset unless the backend enforces one (for example,
 * `bcrypt` silently truncates inputs longer than 72 UTF-8 bytes). Never impose
 * an artificial short cap such as `10` in the frontend: password managers and
 * passphrases routinely exceed it.
 */
export interface AuthPasswordOptions {
    /** Optional maximum character length. Unset by default. */
    maxLength?: number;
    /** Message shown when the password exceeds `maxLength`. */
    maxMessage?: string;
}

/**
 * A password field with the minimum length every Tempest backend enforces.
 *
 * No maximum length is enforced by default. Pass `options.maxLength` only to
 * mirror a real backend constraint (such as bcrypt's 72-byte limit), never an
 * artificial short cap like `10`.
 *
 * @param message - Sentence shown below 8 characters.
 * @param options - Optional maximum length and error message.
 * @returns The password schema.
 */
export function authPassword(
    message: string = PT_BR.passwordMin,
    options?: AuthPasswordOptions,
): z.ZodString {
    const schema = z.string().min(8, message);
    if (options?.maxLength === undefined) return schema;
    return schema.max(
        options.maxLength,
        options.maxMessage ?? `A senha deve ter no máximo ${options.maxLength} caracteres`,
    );
}

/**
 * The four schemas of the auth presets, worded in the given language.
 *
 * zod writes its messages into the schema when it is built, so a schema created
 * at module scope — `loginSchema` and the others below — can only ever speak one
 * language (pt-BR, as they always did). The presets call this instead, with the
 * `tempest.auth.*` sentences of the active `I18nProvider`, and rebuild only when
 * the language changes (#878).
 *
 * @param messages - The sentences. Default pt-BR.
 * @returns `login`, `signUp`, `forgotPassword` and `resetPassword`, the same shapes
 * as the module-level schemas.
 *
 * @example
 * const { login } = createAuthSchemas({
 *     emailRequired: "Enter your email",
 *     emailInvalid: "Enter a valid email",
 *     passwordMin: "At least 8 characters",
 *     nameRequired: "Enter your full name",
 *     confirmPassword: "Confirm the new password",
 *     passwordMismatch: "The passwords don't match",
 * });
 */
export function createAuthSchemas(messages: AuthSchemaMessages = PT_BR) {
    return {
        login: z.object({
            email: authEmail(messages),
            password: authPassword(messages.passwordMin),
        }),
        signUp: z.object({
            name: z.string().trim().min(3, messages.nameRequired),
            email: authEmail(messages),
            password: authPassword(messages.passwordMin),
        }),
        forgotPassword: z.object({
            email: authEmail(messages),
        }),
        resetPassword: z
            .object({
                password: authPassword(messages.passwordMin),
                confirmPassword: z.string().min(1, messages.confirmPassword),
            })
            .refine((values) => values.password === values.confirmPassword, {
                message: messages.passwordMismatch,
                path: ["confirmPassword"],
            }),
    };
}

/** The schemas of {@link createAuthSchemas}. */
export type AuthSchemas = ReturnType<typeof createAuthSchemas>;

const PT_BR_SCHEMAS: AuthSchemas = createAuthSchemas();

/** Default schema of `LoginForm`: normalized e-mail + password of at least 8 characters. */
export const loginSchema: AuthSchemas["login"] = PT_BR_SCHEMAS.login;

/**
 * Default schema of `SignUpForm`: name, e-mail and password.
 *
 * Exported so an app adds its own fields with `.extend()` instead of rewriting
 * the three it shares with every other app — see the phone and terms example in
 * the docs.
 */
export const signUpSchema: AuthSchemas["signUp"] = PT_BR_SCHEMAS.signUp;

/** Default schema of `ForgotPasswordForm`: the e-mail the reset link goes to. */
export const forgotPasswordSchema: AuthSchemas["forgotPassword"] = PT_BR_SCHEMAS.forgotPassword;

/**
 * Default schema of `ResetPasswordForm`: new password and its confirmation.
 *
 * The mismatch is reported on `confirmPassword` (`path`), so the message lands
 * under the field the user has to fix rather than in a form-level alert.
 */
export const resetPasswordSchema: AuthSchemas["resetPassword"] = PT_BR_SCHEMAS.resetPassword;
