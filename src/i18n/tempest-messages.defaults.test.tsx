import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { AvatarGroup } from "@/components/AvatarGroup";
import { Calendar } from "@/components/Calendar";
import { Carousel } from "@/components/Carousel";
import { CopyButton } from "@/components/CopyButton";
import { DateRangePicker } from "@/components/DateRangePicker";
import {
    createAuthSchemas,
    loginSchema,
    LoginForm,
    LOGIN_FIELDS,
    resetPasswordSchema,
} from "@/components/AuthForm";
import { FilterPanel } from "@/components/FilterPanel";
import { InstallCopyLink, defaultInstallHint } from "@/components/InstallButton";
import { Kanban } from "@/components/Kanban";
import { Lightbox } from "@/components/Lightbox";
import { PinInput } from "@/components/PinInput";
import { RatingStars } from "@/components/RatingStars";
import { SignaturePad } from "@/components/SignaturePad";
import { Sparkline, describeSeries } from "@/components/Sparkline";
import { StorageUsage } from "@/components/StorageUsage";
import { TimePicker } from "@/components/TimePicker";
import { VideoPlayer } from "@/components/VideoPlayer";
import { Wizard } from "@/components/Wizard";
import { I18nProvider } from "./I18nProvider";
import type { Catalog } from "./create-i18n";
import { AUTH_MESSAGES } from "./messages/auth";
import { TEMPEST_MESSAGES } from "./tempest-messages";

/**
 * Render under an `I18nProvider` with nothing persisted.
 *
 * @param locale - Active locale.
 * @param ui - What to render.
 * @param messages - The app's catalog.
 * @returns The render result.
 */
function inLocale(locale: string, ui: ReactNode, messages: Catalog = { [locale]: {} }) {
    return render(
        <I18nProvider locale={locale} messages={messages} storageKey={null}>
            {ui}
        </I18nProvider>,
    );
}

const STEPS = [
    { id: "a", label: "A", content: <p>one</p> },
    { id: "b", label: "B", content: <p>two</p> },
];

const PEOPLE = [{ name: "Ada" }, { name: "Grace" }, { name: "Alan" }];

describe("components that printed English follow the SDK rule (#878)", () => {
    it("speaks pt-BR with no provider", () => {
        render(<Calendar month={new Date(2026, 0, 1)} />);
        expect(screen.getByText("janeiro de 2026")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Mês anterior" })).toBeInTheDocument();
        expect(screen.getByText("dom.")).toBeInTheDocument();
    });

    it("keeps the English names an English app always saw", () => {
        inLocale("en-US", <Calendar month={new Date(2026, 0, 1)} />);
        expect(screen.getByText("January 2026")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Previous month" })).toBeInTheDocument();
        expect(screen.getByText("Sun")).toBeInTheDocument();
    });

    it("names days and months in a third language through Intl, with no catalog", () => {
        inLocale("es", <Calendar month={new Date(2026, 0, 1)} />);
        expect(screen.getByText("enero de 2026")).toBeInTheDocument();
    });

    it("lets an explicit locale win over the provider", () => {
        inLocale("pt-BR", <Calendar month={new Date(2026, 0, 1)} locale="en" />);
        expect(screen.getByText("January 2026")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Next month" })).toBeInTheDocument();
    });

    it("labels the range picker's days in the active language", () => {
        render(
            <DateRangePicker
                value={{ start: null, end: null }}
                onChange={vi.fn()}
                defaultMonth={new Date(2026, 11, 1)}
                numberOfMonths={1}
            />,
        );
        expect(screen.getByRole("gridcell", { name: "6 de dezembro de 2026" })).toBeInTheDocument();
    });

    it("gives Carousel, Lightbox, SignaturePad, Wizard and AvatarGroup pt-BR defaults", () => {
        render(
            <>
                <Carousel>{[<p key="1">1</p>, <p key="2">2</p>]}</Carousel>
                <SignaturePad />
                <Wizard steps={STEPS} />
                <AvatarGroup items={PEOPLE} max={1} label="Equipe" />
            </>,
        );
        expect(screen.getByRole("button", { name: "Próximo slide" })).toBeInTheDocument();
        expect(screen.getByRole("tab", { name: "Ir para o slide 2" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Limpar" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Avançar" })).toBeInTheDocument();
        expect(screen.getByLabelText("Mais 2")).toBeInTheDocument();
    });

    it("gives Lightbox its pt-BR close button", () => {
        render(<Lightbox items={[{ src: "a.png", alt: "A" }]} open onClose={vi.fn()} />);
        expect(screen.getByRole("button", { name: "Fechar" })).toBeInTheDocument();
    });

    it("still lets an explicit label win over the provider", () => {
        inLocale("en", <Wizard steps={STEPS} nextLabel="Seguir" />);
        expect(screen.getByRole("button", { name: "Seguir" })).toBeInTheDocument();
    });
});

describe("pt-BR defaults outside the catalog until #878 now follow it", () => {
    it("speaks English for an English provider", () => {
        inLocale(
            "en",
            <>
                <StorageUsage usage={1024} quota={2048} />
                <RatingStars value={1} max={2} />
                <TimePicker value="10:00" onChange={vi.fn()} />
                <PinInput length={2} />
                <Sparkline data={[1, 3]} />
                <Kanban columns={[{ id: "todo", title: "To do", cards: [] }]} onMove={vi.fn()} />
            </>,
        );
        expect(screen.getByText("Storage")).toBeInTheDocument();
        expect(screen.getByRole("radiogroup", { name: "Rating" })).toBeInTheDocument();
        expect(screen.getByRole("radio", { name: "1 star" })).toBeInTheDocument();
        expect(screen.getByRole("radio", { name: "2 stars" })).toBeInTheDocument();
        expect(screen.getByRole("listbox", { name: "Hours" })).toBeInTheDocument();
        expect(screen.getByRole("textbox", { name: "Digit 1" })).toBeInTheDocument();
        expect(screen.getByRole("img")).toHaveAccessibleName(
            "2 points, rising. Start 1, end 3. Minimum 1, maximum 3.",
        );
        expect(screen.getByText("No cards")).toBeInTheDocument();
    });

    it("keeps the pt-BR sparkline sentence for the pure helper", () => {
        expect(describeSeries([1, 3])).toBe(
            "2 pontos, subindo. Início 1, fim 3. Mínimo 1, máximo 3.",
        );
    });

    it("keeps the install instruction's markup in the translated sentence", () => {
        inLocale("en", <p>{defaultInstallHint({ method: "ios", openInChromeIntent: null })}</p>);
        expect(screen.getByText("Share").tagName).toBe("STRONG");
        expect(screen.getByText("Add to Home Screen").tagName).toBe("STRONG");
        expect(screen.getByText(/^Tap/)).toHaveTextContent(
            "Tap Share and choose Add to Home Screen.",
        );
    });

    it("keeps the pt-BR install instruction with no provider", () => {
        render(<p>{defaultInstallHint({ method: "ios", openInChromeIntent: null })}</p>);
        expect(screen.getByText(/^Toque em/)).toHaveTextContent(
            "Toque em Compartilhar e escolha Adicionar à Tela de Início.",
        );
    });

    it("translates InstallCopyLink from the catalog", () => {
        inLocale("en", <InstallCopyLink url="https://x.test" />);
        expect(screen.getByRole("button", { name: "Copy link" })).toBeInTheDocument();
    });
});

describe("auth forms speak the active language, schema messages included (#878)", () => {
    it("labels the fields and reports zod errors in English", async () => {
        inLocale("en", <LoginForm onSubmit={vi.fn()} />);
        expect(screen.getByLabelText("Password")).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
        expect(await screen.findByText("Enter your email")).toBeInTheDocument();
        expect(
            screen.getByText("The password must have at least 8 characters"),
        ).toBeInTheDocument();
    });

    it("keeps pt-BR with no provider", async () => {
        render(<LoginForm onSubmit={vi.fn()} />);
        await userEvent.click(screen.getByRole("button", { name: "Entrar" }));
        expect(await screen.findByText("Informe seu e-mail")).toBeInTheDocument();
    });

    it("keeps the exported schemas and fields in pt-BR, equal to the catalog table", () => {
        const pt = AUTH_MESSAGES["pt-BR"];
        expect(loginSchema.safeParse({ email: "", password: "" }).error?.issues[0]?.message).toBe(
            pt["tempest.auth.emailRequired"],
        );
        const mismatch = resetPasswordSchema.safeParse({
            password: "12345678",
            confirmPassword: "87654321",
        });
        expect(mismatch.error?.issues[0]?.message).toBe(pt["tempest.auth.passwordMismatch"]);
        expect(LOGIN_FIELDS[1]?.label).toBe(pt["tempest.auth.password"]);
    });

    it("builds the schemas in any language", () => {
        const { signUp } = createAuthSchemas({
            emailRequired: "e",
            emailInvalid: "i",
            passwordMin: "p",
            nameRequired: "Indica tu nombre",
            confirmPassword: "c",
            passwordMismatch: "m",
        });
        const result = signUp.safeParse({ name: "", email: "a@b.co", password: "12345678" });
        expect(result.error?.issues[0]?.message).toBe("Indica tu nombre");
    });

    it("lists every auth key in the public catalog", () => {
        expect(TEMPEST_MESSAGES.en["tempest.auth.signIn"]).toBe("Sign in");
        expect(TEMPEST_MESSAGES["pt-BR"]["tempest.wizard.next"]).toBe("Avançar");
    });
});

describe("components with their own locale table read the catalog (#878)", () => {
    it("lets a third language translate them through tempest.* keys", () => {
        inLocale(
            "es",
            <>
                <FilterPanel onApply={vi.fn()}>
                    <span>campos</span>
                </FilterPanel>
                <VideoPlayer src="v.mp4" />
            </>,
            {
                es: {
                    "tempest.filterPanel.title": "Filtros de búsqueda",
                    "tempest.filterPanel.apply": "Aplicar",
                    "tempest.videoPlayer.play": "Reproducir",
                },
            },
        );
        expect(screen.getByText("Filtros de búsqueda")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Aplicar" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Reproducir" })).toBeInTheDocument();
    });

    it("falls back to the built-in table for a key the catalog lacks", () => {
        inLocale(
            "es",
            <FilterPanel onApply={vi.fn()} onClear={vi.fn()}>
                <span>campos</span>
            </FilterPanel>,
        );
        expect(screen.getByRole("button", { name: "Limpar filtros" })).toBeInTheDocument();
    });

    it("skips the catalog when the locale prop is explicit", () => {
        inLocale("es", <CopyButton value="x" locale="en" />, {
            es: { "tempest.copyButton.copy": "Copiar texto" },
        });
        const button = screen.getByRole("button");
        expect(within(button).getByText("Copy")).toBeInTheDocument();
    });
});
