/**
 * A hook that needs a provider was called outside of it.
 *
 * Every SDK hook that cannot work without its provider throws this, so an error
 * boundary or a telemetry adapter can tell a wiring mistake apart from a runtime
 * failure, and say which provider is missing, without parsing the message.
 *
 * `name` is a literal string: minifiers rename classes, so a derived name would
 * reach a production build as a stray letter.
 *
 * The message defaults to `"<hook> must be used inside a <Provider>"`. Hooks that
 * predate this class pass the sentence they always threw, so code matching on the
 * text keeps working.
 *
 * @example
 * ```tsx
 * <ErrorBoundary
 *     onError={(error) => {
 *         if (error instanceof MissingProviderError) console.error(error.hook, error.provider);
 *     }}
 *     fallback={null}
 * >
 *     <App />
 * </ErrorBoundary>
 * ```
 */
export class MissingProviderError extends Error {
    /** What was called outside its provider, e.g. `"useToast"`. */
    readonly hook: string;
    /** The provider it needs, e.g. `"ToastProvider"`. */
    readonly provider: string;

    /**
     * @param hook - What was called outside its provider.
     * @param provider - The provider component it must be rendered under.
     * @param message - Overrides the default message.
     */
    constructor(hook: string, provider: string, message?: string) {
        super(message ?? `${hook} must be used inside a <${provider}>`);
        this.name = "MissingProviderError";
        this.hook = hook;
        this.provider = provider;
    }
}
