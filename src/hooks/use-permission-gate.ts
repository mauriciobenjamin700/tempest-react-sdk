import { useContext, useMemo } from "react";

import { ModalsPresenterContext } from "@/components/ModalsManager/presenter";
import { askLazily } from "@/components/PermissionPrompt/ask-lazily";
import { MissingProviderError } from "@/utils/missing-provider-error";
import type {
    PermissionAsk,
    PermissionPromptOptions,
    PermissionPromptSetting,
} from "./permission-gate";
import { useLatestRef } from "./use-latest-ref";

/**
 * Turn a hook's `prompt` option into the `ask` that shows the prompt.
 *
 * Internal. The options the app passed are laid over the ones the hook asks with,
 * so an app's `driver` wins over the hook's.
 *
 * @param setting - The option as the app passed it.
 * @param hook - The hook's name, for the error.
 * @returns The `ask`, stable while the prompt stays on, or `null` when it is off.
 * @throws {MissingProviderError} When the prompt is on outside a `ModalsProvider`.
 */
export function usePermissionGate(
    setting: PermissionPromptSetting | undefined,
    hook: string,
): PermissionAsk | null {
    const presenter = useContext(ModalsPresenterContext);
    const enabled = Boolean(setting);
    if (enabled && presenter === null) {
        throw new MissingProviderError(
            hook,
            "ModalsProvider",
            `${hook} with \`prompt\` must be used within a <ModalsProvider>`,
        );
    }
    const settingRef = useLatestRef(setting);

    return useMemo<PermissionAsk | null>(() => {
        if (!enabled || presenter === null) return null;
        return (kind, own) => {
            const chosen: PermissionPromptOptions =
                typeof settingRef.current === "object" ? settingRef.current : {};
            return askLazily(presenter, kind, {
                ...own,
                ...chosen,
                driver: chosen.driver ?? own?.driver,
            });
        };
    }, [enabled, presenter, settingRef]);
}
