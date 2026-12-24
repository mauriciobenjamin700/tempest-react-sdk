import { render, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useModals } from "@/components/ModalsManager";
import { useToast } from "@/components/Toast";
import { ToggleGroupItem } from "@/components/ToggleGroup";
import { useDataProvider } from "@/data";
import { ErrorBoundary } from "@/error-boundary";
import { useFeatureFlag, useFlagValue } from "@/feature-flags";
import { useI18n, useTranslate } from "@/i18n";
import { useTheme } from "@/theme";
import { MissingProviderError } from "./missing-provider-error";

/** What `render` throws when nothing catches it. */
function thrownBy(run: () => unknown): unknown {
    try {
        run();
    } catch (error) {
        return error;
    }
    return undefined;
}

beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe("MissingProviderError", () => {
    it("carries a literal name, the hook and the provider", () => {
        const error = new MissingProviderError("useThing", "ThingProvider");
        expect(error).toBeInstanceOf(Error);
        expect(error.name).toBe("MissingProviderError");
        expect(error.hook).toBe("useThing");
        expect(error.provider).toBe("ThingProvider");
        expect(error.message).toBe("useThing must be used inside a <ThingProvider>");
    });

    it("takes a message of its own", () => {
        expect(new MissingProviderError("useThing", "ThingProvider", "custom").message).toBe(
            "custom",
        );
    });

    it.each([
        ["useTheme", "ThemeProvider", "useTheme must be used inside a <ThemeProvider>", useTheme],
        [
            "useFeatureFlag",
            "FeatureFlagsProvider",
            "useFeatureFlag requires <FeatureFlagsProvider>",
            () => useFeatureFlag("x"),
        ],
        [
            "useFlagValue",
            "FeatureFlagsProvider",
            "useFlagValue requires <FeatureFlagsProvider>",
            () => useFlagValue("x"),
        ],
        [
            "useDataProvider",
            "TempestDataProvider",
            "useDataProvider must be used within a <TempestDataProvider>",
            useDataProvider,
        ],
        ["useI18n", "I18nProvider", "useI18n must be used inside an <I18nProvider>", useI18n],
        ["useI18n", "I18nProvider", "useI18n must be used inside an <I18nProvider>", useTranslate],
        [
            "useModals",
            "ModalsProvider",
            "useModals must be used within a <ModalsProvider>",
            useModals,
        ],
        ["useToast", "ToastProvider", "useToast must be used inside a <ToastProvider>", useToast],
    ])("is what %s throws outside <%s>", (hook, provider, message, useHook) => {
        const error = thrownBy(() => renderHook(() => useHook()));
        expect(error).toBeInstanceOf(MissingProviderError);
        expect(error).toMatchObject({ hook, provider, message });
    });

    it("is what ToggleGroupItem throws outside a ToggleGroup", () => {
        const error = thrownBy(() => render(<ToggleGroupItem value="a">A</ToggleGroupItem>));
        expect(error).toBeInstanceOf(MissingProviderError);
        expect(error).toMatchObject({
            hook: "ToggleGroupItem",
            provider: "ToggleGroup",
            message: "ToggleGroupItem must be used within a ToggleGroup",
        });
    });

    it("reaches an error boundary with its fields", () => {
        const seen: unknown[] = [];
        function NeedsTheme(): null {
            useTheme();
            return null;
        }
        render(
            <ErrorBoundary
                fallback={({ error }) => {
                    seen.push(error);
                    return null;
                }}
            >
                <NeedsTheme />
            </ErrorBoundary>,
        );
        expect(seen.at(-1)).toMatchObject({ hook: "useTheme", provider: "ThemeProvider" });
    });
});
