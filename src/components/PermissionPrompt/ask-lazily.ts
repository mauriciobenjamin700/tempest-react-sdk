import type { ModalsPresenter } from "@/components/ModalsManager/presenter";
import type { PermissionKind, PermissionStatus } from "@/hooks/permission-driver";
import type { PermissionPromptOptions } from "@/hooks/permission-gate";

/**
 * Show the prompt of `kind`, loading its code on the first ask.
 *
 * Internal, and the only importer of `ask-with`: a bundler splits the prompt out
 * only while nothing imports that module statically, and the hooks that take a
 * `prompt` option would otherwise carry the dialogs into every app that uses them.
 *
 * @param presenter - The provider's presenter.
 * @param kind - The permission.
 * @param options - Prompt content, `driver`, `cooldownDays` and `storage`.
 * @returns The resulting status.
 */
export async function askLazily(
    presenter: ModalsPresenter,
    kind: PermissionKind,
    options?: PermissionPromptOptions,
): Promise<PermissionStatus> {
    const { askWith } = await import("./ask-with");
    return askWith(presenter, kind, options);
}
