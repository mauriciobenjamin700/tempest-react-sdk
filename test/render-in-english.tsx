import { render, type RenderResult } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";

import { I18nProvider } from "@/i18n/I18nProvider";

/**
 * Wrap a tree in an English `I18nProvider`, with nothing persisted.
 *
 * @param props - The tree.
 * @returns The provider around it.
 */
function inEnglish({ children }: { children: ReactNode }) {
    return (
        <I18nProvider locale="en" messages={{ en: {} }} storageKey={null}>
            {children}
        </I18nProvider>
    );
}

/**
 * `render` under an English `I18nProvider` — `rerender` keeps the provider.
 *
 * For the suites of `Calendar`, `DateRangePicker`, `Carousel`, `Lightbox`,
 * `SignaturePad`, `Wizard` and `AvatarGroup`, written when those components
 * printed English with no provider. Since #878 they follow the SDK rule (pt-BR
 * with no provider, English for `en`/`en-*`), so the English assertions keep
 * their meaning by rendering where English is what the app asked for; the pt-BR
 * default has its own cases in `src/i18n/tempest-messages.components.test.tsx`.
 *
 * @param ui - The element to render.
 * @returns The render result.
 */
export function renderInEnglish(ui: ReactElement): RenderResult {
    return render(ui, { wrapper: inEnglish });
}
