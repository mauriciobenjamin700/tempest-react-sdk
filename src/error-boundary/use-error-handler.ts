import { useCallback, useState } from "react";

import { isAbortLikeError } from "../http/errors";

/**
 * Hook that propagates errors to the nearest {@link ErrorBoundary}.
 *
 * React error boundaries only catch errors thrown during render. Async errors
 * (failed mutations, websocket failures, etc.) need to be re-thrown in a
 * render pass — that is what `throwError` does.
 *
 * An abort ({@link isAbortLikeError}: an `AbortError`, a
 * `SessionSupersededError`, a `ResumableUploadSupersededError`) is dropped
 * instead of thrown: a request the person called off, or one that belonged to a
 * session that already ended, is not a crash, and escalating it would replace
 * the screen with the boundary's fallback (#895).
 *
 * @example
 * const throwError = useErrorHandler();
 * useEffect(() => {
 *     stream.on("error", throwError);
 * }, []);
 */
export function useErrorHandler(): (error: unknown) => void {
    const [, setState] = useState<Error | null>(null);
    return useCallback((error: unknown) => {
        if (isAbortLikeError(error)) return;
        setState(() => {
            throw error instanceof Error ? error : new Error(String(error));
        });
    }, []);
}
