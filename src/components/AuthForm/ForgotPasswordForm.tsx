import type { ReactNode } from "react";
import type { z } from "zod";
import { AuthForm } from "./AuthForm";
import { useAuthDefaults } from "./auth-defaults";
import { AuthPrompt } from "./AuthLinks";
import type { forgotPasswordSchema } from "./auth-schemas";
import type { AuthField, AuthFieldName, AuthFormLabels, AuthPresetProps } from "./types";

/** Sentences of {@link ForgotPasswordForm}: `tempest.auth.*` catalog keys, pt-BR with no `I18nProvider`. */
export interface ForgotPasswordFormLabels extends AuthFormLabels {
    /** Default `"Lembrou a senha?"`. */
    signInPrompt: string;
    /** Default `"Entrar"`. */
    signIn: string;
}

/** Routes the forgot-password form links to. */
export interface ForgotPasswordFormLinks {
    /** "Entrar" link, under the form. */
    signIn?: string;
}

export interface ForgotPasswordFormProps<
    TSchema extends z.ZodTypeAny = typeof forgotPasswordSchema,
> extends AuthPresetProps<TSchema> {
    /** Where the links go. */
    links?: ForgotPasswordFormLinks;
    /** Overrides for the fixed sentences. */
    labels?: Partial<ForgotPasswordFormLabels>;
}

/**
 * "Forgot password" form: the e-mail the reset link goes to.
 *
 * The confirmation screen after a successful submit is the app's call — most
 * backends answer the same whether or not the address exists, so the copy
 * belongs next to the backend's policy, not here.
 *
 * @example
 * const [sent, setSent] = useState(false);
 * <ForgotPasswordForm
 *     onSubmit={async (values) => { await api.post("/auth/forgot-password", { body: values }); setSent(true); }}
 *     links={{ signIn: "/login" }}
 * />
 */
export function ForgotPasswordForm<TSchema extends z.ZodTypeAny = typeof forgotPasswordSchema>({
    schema,
    fields,
    links,
    labels,
    submitLabel,
    ...props
}: ForgotPasswordFormProps<TSchema>): ReactNode {
    const { t, schemas, fields: defaults } = useAuthDefaults();
    const text: Omit<ForgotPasswordFormLabels, keyof AuthFormLabels> = {
        signInPrompt: t("tempest.auth.rememberedPrompt"),
        signIn: t("tempest.auth.signIn"),
        ...labels,
    };
    return (
        <AuthForm<TSchema>
            {...props}
            schema={schema ?? (schemas.forgotPassword as unknown as TSchema)}
            fields={
                fields ?? (defaults.forgotPassword as readonly AuthField<AuthFieldName<TSchema>>[])
            }
            labels={labels}
            submitLabel={submitLabel ?? t("tempest.auth.sendLink")}
            afterSubmit={
                <AuthPrompt prompt={text.signInPrompt} label={text.signIn} to={links?.signIn} />
            }
        />
    );
}
