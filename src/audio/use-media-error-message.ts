import { useOptionalI18n } from "@/i18n/i18n-context";
import { useTempestText } from "@/i18n/use-tempest-text";
import type { MessageTable } from "@/i18n/use-tempest-text";

import type { MediaAccessErrorKind, MediaDeviceKindLabel } from "./media-access";

/**
 * The catalog sentence for a classified capture error, or `undefined` to keep
 * the classifier's own message.
 *
 * Internal, shared by `useMicrophone`, `useCameraStream` and `useScreenCapture`
 * (#888). Under an `I18nProvider` it reads `tempest.<device>.<kind>` from the
 * app's catalog, then the built-in table — English for `en`/`en-*`, pt-BR for any
 * other locale. With **no** provider it answers `undefined`, so the hook keeps
 * the English sentence `classifyMediaError` wrote: these hooks have printed
 * English with no provider since they shipped, and a consumer without a provider
 * sees no change. `unknown` is always `undefined`, because its message is the
 * browser's own error text, the only place the raw cause lives.
 *
 * @param table - The device's table (`MICROPHONE_MESSAGES`, …), passed in so
 *   each hook's slice carries only its own sentences.
 * @param device - Which device failed.
 * @param kind - The classified kind, or `undefined` when there is no error.
 * @returns The sentence, or `undefined`.
 */
export function useMediaErrorMessage(
    table: MessageTable<string>,
    device: MediaDeviceKindLabel,
    kind: MediaAccessErrorKind | undefined,
): string | undefined {
    const i18n = useOptionalI18n();
    const text = useTempestText(table);
    if (!i18n || kind === undefined || kind === "unknown") return undefined;
    return text.t(`tempest.${device}.${kind}`);
}
