/**
 * Whether a file satisfies an HTML `accept` list (`".pdf,image/*,text/csv"`).
 *
 * The `accept` attribute is only a hint to the file dialog: a drop bypasses it
 * entirely, and the dialog's "All files" option bypasses it too, so a component
 * that promises `accept` has to check every file itself (#789). `Dropzone` and
 * `FileUpload` share this rule so the two agree on what a type match is.
 *
 * Tokens follow the attribute's grammar: `.ext` matches the end of the file name,
 * `type/*` matches the MIME prefix and anything else is an exact MIME type, all
 * case-insensitive. Empty tokens are dropped — a trailing comma
 * (`"image/*,"`) used to yield a `""` token that matched every file the browser
 * could not type (`file.type === ""`), letting a `.bin` through an image-only
 * picker. An `accept` that is empty after trimming accepts everything, like the
 * attribute.
 *
 * Internal on purpose: the rule is the components' contract, not a public helper.
 *
 * @param file - The candidate file.
 * @param accept - The `accept` list, or `undefined` for no restriction.
 * @returns Whether the file matches at least one token.
 */
export function matchesAccept(file: File, accept: string | undefined): boolean {
    const tokens = (accept ?? "")
        .split(",")
        .map((token) => token.trim().toLowerCase())
        .filter((token) => token.length > 0);
    if (tokens.length === 0) return true;
    const name = file.name.toLowerCase();
    const type = file.type.toLowerCase();
    return tokens.some((token) => {
        if (token.startsWith(".")) return name.endsWith(token);
        if (token.endsWith("/*")) return type.startsWith(token.slice(0, -1));
        return type === token;
    });
}
