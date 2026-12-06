import type { InterpolationValues } from "../i18n/create-i18n";
import { fill } from "../i18n/fill";
import type { MessageTable } from "../i18n/use-tempest-text";
import { TempestApiError } from "./errors";
import type { ApiError } from "./types";

/** Which catalog sentence an SDK-authored error carries, where it lives, and its values. */
export interface SdkErrorText {
    /** The catalog key, `tempest.error.*`. */
    key: string;
    /** The built-in table the key belongs to, in both languages. */
    table: MessageTable<string>;
    /** The values the sentence was filled with. */
    params?: InterpolationValues;
}

const AUTHORED = new WeakMap<object, SdkErrorText>();

/**
 * Build a `TempestApiError` whose `detail` the SDK wrote, remembering which
 * sentence it is.
 *
 * Internal (#888). The throw sites are pure functions with no React tree, so
 * they can only write the pt-BR sentence — which is also what every consumer
 * read before. `useDescribeApiError` asks {@link sdkErrorText} for the key and
 * re-reads the sentence in the active locale, so an `en` provider shows English
 * while `error.detail`, `error.message` and the pure `describeApiError` stay
 * exactly as they were. A detail the **server** sent is never registered: it is
 * already the backend's sentence, in the backend's language.
 *
 * A `WeakMap` and not a field on the error, so the public `ApiError` shape does
 * not grow and a copied or serialized error simply keeps its pt-BR text. The
 * table travels with the error, so its sentences are paid for by the slice that
 * throws them (`uploadPresignedPost`), not by every screen that shows an error.
 *
 * @param init - Everything but `detail`.
 * @param table - The throwing module's sentences, in both languages.
 * @param key - The sentence.
 * @param params - Values for its `{placeholders}`.
 * @returns The error, with the pt-BR `detail`.
 */
export function sdkApiError<K extends string>(
    init: Omit<ApiError, "detail">,
    table: MessageTable<K>,
    key: K,
    params?: InterpolationValues,
): TempestApiError {
    const error = new TempestApiError({ ...init, detail: fill(table["pt-BR"][key], params) });
    AUTHORED.set(error, { key, table, params });
    return error;
}

/**
 * The sentence an error built by {@link sdkApiError} carries.
 *
 * @param error - Any caught value.
 * @returns The key, its table and values, or `undefined` for anything the SDK
 *   did not author.
 */
export function sdkErrorText(error: unknown): SdkErrorText | undefined {
    return typeof error === "object" && error !== null ? AUTHORED.get(error) : undefined;
}
