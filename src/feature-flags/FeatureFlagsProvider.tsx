import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { MissingProviderError } from "@/utils/missing-provider-error";
import type { FeatureFlagsAdapter, FlagValue } from "./types";

const FeatureFlagsContext = createContext<FeatureFlagsAdapter | null>(null);

export interface FeatureFlagsProviderProps {
    adapter: FeatureFlagsAdapter;
    children: ReactNode;
}

/** Inject a feature flags adapter into the tree. */
export function FeatureFlagsProvider({ adapter, children }: FeatureFlagsProviderProps) {
    const value = useMemo(() => adapter, [adapter]);
    useEffect(() => undefined, [value]);
    return <FeatureFlagsContext.Provider value={value}>{children}</FeatureFlagsContext.Provider>;
}

/**
 * Read the adapter from context.
 *
 * @param hook - The public hook asking, named in the error.
 * @returns The adapter of the nearest {@link FeatureFlagsProvider}.
 * @throws {MissingProviderError} When there is no provider above.
 */
function useAdapter(hook: string): FeatureFlagsAdapter {
    const ctx = useContext(FeatureFlagsContext);
    if (!ctx) {
        throw new MissingProviderError(
            hook,
            "FeatureFlagsProvider",
            `${hook} requires <FeatureFlagsProvider>`,
        );
    }
    return ctx;
}

/**
 * Read a boolean flag and re-render when the adapter fires `onChange`.
 *
 * @example
 * const showNewFeed = useFeatureFlag("new-feed", false);
 *
 * @throws {MissingProviderError} When called outside a {@link FeatureFlagsProvider}.
 */
export function useFeatureFlag(key: string, defaultValue = false): boolean {
    const adapter = useAdapter("useFeatureFlag");
    const subscribe = (listener: () => void): (() => void) =>
        adapter.onChange ? adapter.onChange(listener) : () => undefined;
    const get = (): boolean => adapter.isEnabled(key, defaultValue);
    return useSyncExternalStore(subscribe, get, get);
}

/**
 * Read a typed flag value (string / number / boolean / null) and re-render
 * on change.
 *
 * @throws {MissingProviderError} When called outside a {@link FeatureFlagsProvider}.
 */
export function useFlagValue<T extends FlagValue = FlagValue>(key: string, defaultValue?: T): T {
    const adapter = useAdapter("useFlagValue");
    const subscribe = (listener: () => void): (() => void) =>
        adapter.onChange ? adapter.onChange(listener) : () => undefined;
    const get = (): T => adapter.get<T>(key, defaultValue);
    return useSyncExternalStore(subscribe, get, get);
}
