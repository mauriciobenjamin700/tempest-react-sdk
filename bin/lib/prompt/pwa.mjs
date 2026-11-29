// Whether `create-tempest-app` overlays the PWA template. The flags decide when
// given; otherwise an interactive terminal is asked, and anything else (a pipe,
// CI, a script) keeps the base template, so automation never blocks on stdin.
import { createInterface } from "node:readline/promises";

/** The question shown when neither `--pwa` nor `--no-pwa` was passed. */
export const PWA_QUESTION = "Is this app a PWA (installable, offline cache, web push)? (y/N) ";

/**
 * Read a yes/no answer, defaulting to "no".
 *
 * @param {string} answer - What the user typed.
 * @returns {boolean} `true` only for `y`/`yes`/`s`/`sim` (any case, surrounding spaces ignored).
 */
export function isYes(answer) {
    return /^\s*(y|yes|s|sim)\s*$/i.test(answer);
}

/**
 * Decide the PWA mode from the flags, asking only when nothing was said.
 *
 * @param {object} options
 * @param {Set<string>} options.flags - The `--` arguments the CLI received.
 * @param {boolean} options.interactive - Whether stdin and stdout are both a TTY.
 * @param {(question: string) => Promise<string>} options.ask - Asks the question.
 * @returns {Promise<boolean>} Whether to scaffold the PWA template.
 * @throws {Error} When `--pwa` and `--no-pwa` are both given.
 */
export async function resolvePwa({ flags, interactive, ask }) {
    const yes = flags.has("--pwa");
    const no = flags.has("--no-pwa");
    if (yes && no) throw new Error("--pwa and --no-pwa are mutually exclusive");
    if (yes || no) return yes;
    if (!interactive) return false;
    return isYes(await ask(PWA_QUESTION));
}

/**
 * Ask one question on the terminal and return the line typed.
 *
 * @param {string} question - Prompt printed before reading.
 * @returns {Promise<string>} The answer, or `""` when stdin closes first.
 */
export async function askTerminal(question) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    try {
        return await rl.question(question);
    } catch {
        return "";
    } finally {
        rl.close();
    }
}
