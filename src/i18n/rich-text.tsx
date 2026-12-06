import { Fragment, type ReactNode } from "react";

/**
 * Fill a sentence's `{placeholders}` with markup instead of text.
 *
 * Internal. Some default texts carry markup in the middle of the sentence — a
 * bold menu entry, a link, a `<kbd>` — and the position of that markup changes
 * with the language ("Toque em {share}" / "Tap {share}"). Splitting the sentence
 * into fragments per language would hand a translator half-sentences; keeping it
 * whole with named slots lets the catalog reorder them (#878). A placeholder
 * without a part is left as written, so a missing slot shows up instead of
 * vanishing.
 *
 * @param template - The resolved sentence, placeholders still in braces.
 * @param parts - Markup per placeholder.
 * @returns The sentence as nodes, ready to render.
 */
export function richText(template: string, parts: Readonly<Record<string, ReactNode>>): ReactNode {
    return template
        .split(/\{(\w+)\}/g)
        .map((piece, index) =>
            index % 2 === 1 ? (
                <Fragment key={index}>{parts[piece] ?? `{${piece}}`}</Fragment>
            ) : (
                piece
            ),
        );
}
