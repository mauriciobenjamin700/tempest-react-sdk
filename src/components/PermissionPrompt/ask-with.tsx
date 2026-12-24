import type { ModalsPresenter } from "@/components/ModalsManager/presenter";
import {
    browserPermissionDriver,
    type PermissionKind,
    type PermissionStatus,
} from "@/hooks/permission-driver";
import type { PermissionPromptOptions } from "@/hooks/permission-gate";
import { isPromptCoolingDown, markPromptDismissed } from "./cooldown";
import { PermissionPrompt } from "./PermissionPrompt";

/**
 * Show one prompt and resolve its result.
 *
 * @param presenter - The provider's presenter.
 * @param kind - The permission.
 * @param options - Prompt content, `driver`, `cooldownDays` and `storage`.
 * @returns The resulting status.
 */
async function present(
    presenter: ModalsPresenter,
    kind: PermissionKind,
    { cooldownDays, storage, ...content }: PermissionPromptOptions,
): Promise<PermissionStatus> {
    const readStatus = (): Promise<PermissionStatus> =>
        (content.driver ?? browserPermissionDriver(kind)).get();

    if (cooldownDays && (await isPromptCoolingDown(storage, kind, cooldownDays))) {
        return readStatus();
    }
    return new Promise<PermissionStatus>((resolve, reject) => {
        const id = presenter.present(
            () => (
                <PermissionPrompt
                    {...content}
                    permission={kind}
                    open
                    onResult={(status, outcome) => {
                        if (outcome === "dismissed" && cooldownDays) {
                            void markPromptDismissed(storage, kind);
                        }
                        resolve(status);
                    }}
                    onError={reject}
                    onClose={() => presenter.close(id)}
                />
            ),
            () => readStatus().then(resolve, reject),
        );
    });
}

/**
 * Show the prompt of `kind` through a `ModalsProvider`.
 *
 * Internal, loaded by `askLazily`.
 * Asks for the same permission under one provider share a prompt and a promise.
 *
 * @param presenter - The provider's presenter.
 * @param kind - The permission.
 * @param options - Prompt content, `driver`, `cooldownDays` and `storage`.
 * @returns The resulting status.
 */
export function askWith(
    presenter: ModalsPresenter,
    kind: PermissionKind,
    options: PermissionPromptOptions = {},
): Promise<PermissionStatus> {
    const key = `permission:${kind === "location" ? "geolocation" : kind}`;
    const pending = presenter.shared.get(key) as Promise<PermissionStatus> | undefined;
    if (pending) return pending;
    const asked = present(presenter, kind, options).finally(() => presenter.shared.delete(key));
    presenter.shared.set(key, asked);
    return asked;
}
