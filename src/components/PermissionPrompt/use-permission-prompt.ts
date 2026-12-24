import { useContext, useMemo } from "react";

import { ModalsPresenterContext } from "@/components/ModalsManager/presenter";
import type { PermissionAsk } from "@/hooks/permission-gate";
import { MissingProviderError } from "@/utils/missing-provider-error";
import { askLazily } from "./ask-lazily";

/** Value returned by {@link usePermissionPrompt}. */
export interface UsePermissionPromptResult {
    /** Show the prompt for a permission when needed and resolve the resulting status. */
    ask: PermissionAsk;
}

/**
 * The pre-permission prompt for a flow that starts in a handler: `ask("camera")`
 * shows a `PermissionPrompt` through the nearest `ModalsProvider` and resolves the
 * status once it closes.
 *
 * An already granted permission resolves `"granted"` without showing anything.
 * "Agora não" resolves the current status, `"prompt"`, without calling the
 * browser. Asks for the same permission at the same time share one prompt. With
 * `cooldownDays`, the asks after "Agora não" resolve without showing the prompt for
 * that many days.
 *
 * `ask` rejects when the permission could not be asked for a reason other than a
 * refusal: no camera, or a device in use. The prompt's code is loaded on the first
 * `ask`.
 *
 * @returns `{ ask }`, stable for the provider's lifetime.
 * @throws {MissingProviderError} When called outside a `ModalsProvider`.
 *
 * @example
 * const { ask } = usePermissionPrompt();
 *
 * async function onScan(): Promise<void> {
 *     if ((await ask("camera", { title: "Escanear o ingresso" })) === "granted") openScanner();
 * }
 */
export function usePermissionPrompt(): UsePermissionPromptResult {
    const presenter = useContext(ModalsPresenterContext);
    if (presenter === null) throw new MissingProviderError("usePermissionPrompt", "ModalsProvider");
    return useMemo<UsePermissionPromptResult>(
        () => ({ ask: (kind, options) => askLazily(presenter, kind, options) }),
        [presenter],
    );
}
