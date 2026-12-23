// Yes/no choices of `create-tempest-app`. A `--<name>` / `--no-<name>` flag
// decides when given; otherwise an interactive terminal is asked, and anything
// else (a pipe, CI, a script) gets "no", so automation never blocks on stdin.
import { createInterface } from "node:readline/promises";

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
 * Decide one opt-in feature from its flags, asking only when nothing was said.
 *
 * @param {object} options
 * @param {string} options.name - Flag name without dashes, e.g. `"pwa"`.
 * @param {string} options.question - The question shown on the terminal.
 * @param {Set<string>} options.flags - The `--` arguments the CLI received.
 * @param {boolean} options.interactive - Whether stdin and stdout are both a TTY.
 * @param {(question: string) => Promise<string>} options.ask - Asks the question.
 * @returns {Promise<boolean>} Whether the feature is on.
 * @throws {Error} When `--<name>` and `--no-<name>` are both given.
 */
export async function resolveChoice({ name, question, flags, interactive, ask }) {
    const yes = flags.has(`--${name}`);
    const no = flags.has(`--no-${name}`);
    if (yes && no) throw new Error(`--${name} and --no-${name} are mutually exclusive`);
    if (yes || no) return yes;
    if (!interactive) return false;
    return isYes(await ask(question));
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
