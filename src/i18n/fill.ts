import type { InterpolationValues } from "./create-i18n";

/**
 * Fill `{name}` placeholders, leaving unknown ones untouched.
 *
 * Internal; exported for the pure helpers that build a sentence outside React
 * (`describeSeries`, the errors `uploadPresignedPost` throws) and default to the
 * pt-BR table. In its own module, apart from `use-tempest-text`, so a pure throw
 * site does not pull the React context in with it (#888).
 *
 * @param template - The sentence.
 * @param params - Values per placeholder.
 * @returns The filled sentence.
 */
export function fill(template: string, params?: InterpolationValues): string {
    if (!params) return template;
    return template.replace(/\{(\w+)\}/g, (match, name: string) => {
        const value = params[name];
        return value === undefined ? match : String(value);
    });
}
