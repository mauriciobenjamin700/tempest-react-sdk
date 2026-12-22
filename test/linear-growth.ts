/**
 * Highest growth that still reads as linear when the input grows fourfold:
 * halfway between a linear scan (about 4×) and a quadratic one (about 16×).
 */
export const LINEAR_GROWTH_CEILING = 10;

/**
 * Per-test timeout for the scaling checks. Each one times up to
 * `GROWTH_ATTEMPTS` attempts of five interleaved runs; under the gate's coverage
 * instrumentation on a loaded machine a single case at the old, eight times
 * larger, size took over 5 s, the default timeout, without any regression
 * (#948).
 */
export const SCALING_TEST_TIMEOUT_MS = 30_000;

/** Most measurements `growth` takes before it returns the closest ratio. */
export const GROWTH_ATTEMPTS = 5;

/**
 * Builds the input of a scaling check for a size factor. Factor 1 is the
 * **timed** size; `FULL_SIZE` is the size the check was written for.
 */
export type ScaledInput = (factor: number) => string;

/**
 * How many times larger than the timed input the original adversarial input
 * is. The checks used to time inputs of tens of thousands of characters; a run
 * of ~5 ms is longer than a scheduler slice, so on a machine with more runnable
 * threads than cores — the gate itself runs one test worker per core — nearly
 * every full-size run was preempted while the ~0.3 ms small runs slipped
 * through, and the ratio of linear cases drifted to 11–37× in every attempt.
 * Measured on 2026-12-22 under coverage with 30 busy loops beside it (load 55),
 * ten `measureGrowth` per case: at the old size, linear 11.5–37.6× and the
 * quadratic reference 8–104× (overlapping); at one eighth of it, linear
 * 3.7–4.6× (one 10.2×) and quadratic 14.6–16.8×.
 *
 * The growth is a property of the algorithm, not of the absolute size, so the
 * timed input is one eighth of the original; what only shows at the original
 * size, such as a stack overflow, is asserted once on `make(FULL_SIZE)`
 * without a clock.
 */
export const FULL_SIZE = 8;

/**
 * One measurement of how much slower `work` gets when its input grows
 * fourfold: a quarter-size and a full-size input run **interleaved**, five
 * times each, and each keeps its fastest run. Load only ever adds time, and a
 * burst lands on both sizes instead of on one.
 *
 * @param make - Builds the input for a size factor of 0.25 or 1.
 * @param work - Runs the code under test on one input.
 * @returns The ratio between the fastest full-size and the fastest quarter-size run.
 */
export function measureGrowth(make: ScaledInput, work: (input: string) => unknown): number {
    const small = make(0.25);
    const large = make(1);
    work(small);
    let smallBest = Number.POSITIVE_INFINITY;
    let largeBest = Number.POSITIVE_INFINITY;
    for (let run = 0; run < 5; run += 1) {
        let start = performance.now();
        work(small);
        smallBest = Math.min(smallBest, performance.now() - start);
        start = performance.now();
        work(large);
        largeBest = Math.min(largeBest, performance.now() - start);
    }
    return largeBest / smallBest;
}

/**
 * Run `measureGrowth` until one attempt lands on the expected side of
 * `LINEAR_GROWTH_CEILING`, at most `GROWTH_ATTEMPTS` times.
 *
 * The ratio replaces fixed wall-clock budgets (250 ms), which a busy machine
 * broke again and again without any regression: 532 ms (Markdown) and 256 ms
 * (tokenize) on 2026-11-01, 268 ms in the gate of #938 (#939), 259 ms in the
 * gate of #948. Load slows both sizes alike, so it mostly cancels out of the
 * ratio; what is left is noise on one attempt, which the retry absorbs in either
 * direction. Stopping at the first attempt on the expected side keeps a passing
 * case at a single measurement.
 *
 * Measured on 2026-12-21 for `tokenize`: every linear case between 1.7× and
 * 5.1× in three plain runs and one under coverage; under 18 concurrent copies
 * of the test file, a single attempt reached 14.6× on a linear case. For
 * `parseMarkdown` on 2026-12-22 the linear cases sat between 2.3× and 9.6×
 * (`measureGrowth` five times per case); with 18 concurrent copies and a load
 * average of 55, three attempts in a row once stayed above 10× (10.2×), hence
 * `GROWTH_ATTEMPTS`.
 *
 * @param make - Builds the input for a size factor of 0.25 or 1.
 * @param work - Runs the code under test on one input.
 * @param expected - Which side of the ceiling the ratio should land on.
 * @returns The first ratio on the expected side, or the closest of all attempts.
 */
export function growth(
    make: ScaledInput,
    work: (input: string) => unknown,
    expected: "linear" | "quadratic" = "linear",
): number {
    const pick = expected === "linear" ? Math.min : Math.max;
    let ratio = measureGrowth(make, work);
    for (let attempt = 1; attempt < GROWTH_ATTEMPTS; attempt += 1) {
        const settled =
            expected === "linear" ? ratio < LINEAR_GROWTH_CEILING : ratio > LINEAR_GROWTH_CEILING;
        if (settled) break;
        ratio = pick(ratio, measureGrowth(make, work));
    }
    return ratio;
}
