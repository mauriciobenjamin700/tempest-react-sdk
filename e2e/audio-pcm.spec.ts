/**
 * PCM for audio models, in a real browser: decoding a `MediaRecorder` file
 * and streaming a live node through the `AudioWorklet`.
 *
 * jsdom has no Web Audio, so the unit tests run the worklet's source against
 * stand-ins; this spec is what proves the module loads from a `blob:` URL,
 * that the browser's decoder plus the SDK's resampler land on the right
 * length and pitch, and that the live path neither drops nor repeats frames.
 *
 * The CSP test waits for its frames instead of sleeping a fixed window: it only
 * needs to prove the shipped worklet file runs, and a 500 ms sleep counted 2
 * frames once under the load of a full `make check`, while the same spec passed
 * 9 of 9 alone (#850). The loop exits as soon as the sixth frame lands, so an
 * unloaded run takes as long as before.
 */

import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";

import { expect, test, type Page } from "@playwright/test";

/** Serve `dist/audio/*` from the repo through the page's origin. */
async function serveAudioDist(page: Page): Promise<void> {
    await page.route("**/audio-dist/**", (route) => {
        const url = new URL(route.request().url());
        const name = url.pathname.split("/audio-dist/")[1] as string;
        const path = fileURLToPath(new URL(`../dist/audio/${name}`, import.meta.url));
        route.fulfill({
            status: 200,
            contentType: "text/javascript",
            body: readFileSync(path, "utf8"),
        });
    });
}

test.describe("audio PCM for models", () => {
    test.beforeEach(async ({ page }) => {
        await serveAudioDist(page);
        await page.goto("/");
    });

    /**
     * The recording is stopped by the audio clock, and its length is checked
     * against that clock and against the browser's own decode.
     *
     * It used to stop after `setTimeout(1500)` and require more than 1.2 s of
     * PCM. A wall-clock sleep says nothing about how much audio the rendering
     * thread produced in it: under load it produced less, and the recording
     * follows the audio thread, not the wall. Measured with the old timer, 48
     * CPU burners and the browser at `nice -n 10` (load ~83, 10 runs): the
     * wall slept 1.500 s every time while `context.currentTime` advanced
     * 1.23–1.49 s, and the file came out 1.26–1.56 s long, so one run landed
     * 0.06 s from the bound; under a full `make check` at load ~45 it read
     * exactly 1.2 and failed (#889).
     *
     * So the loop now waits for `currentTime` to cover 1.5 s, which is the
     * audio actually rendered into the recorder, and the length is held to
     * two references instead of a wall-clock window: the browser's native
     * decode of the same file at 48 kHz (the resampler must keep the
     * duration to the sample) and the audio-clock span of the recording.
     * The file runs 0.016–0.051 s past that span (36 runs at the same load)
     * and grows in 60 ms steps, hence the band of −0.1 s to +0.3 s. A
     * stalled audio thread no longer shortens it: suspending the context
     * for 400 ms inside the window gave 1.14 s with the old timer and
     * 1.56 s with this loop.
     */
    test("decodes a MediaRecorder recording to 16 kHz mono at the recorded pitch", async ({
        page,
    }) => {
        const result = await page.evaluate(async () => {
            const { decodeAudioToPcm } = await import("/audio-dist/decode-pcm.js");
            const context = new AudioContext();
            await context.resume();
            const oscillator = context.createOscillator();
            oscillator.frequency.value = 440;
            const destination = context.createMediaStreamDestination();
            oscillator.connect(destination);
            oscillator.start();
            const recorder = new MediaRecorder(destination.stream);
            const chunks: Blob[] = [];
            recorder.ondataavailable = (event) => chunks.push(event.data);
            const started = new Promise((resolve) => (recorder.onstart = resolve));
            recorder.start();
            await started;
            const from = context.currentTime;
            const deadline = performance.now() + 20_000;
            while (context.currentTime - from < 1.5 && performance.now() < deadline) {
                await new Promise((resolve) => setTimeout(resolve, 25));
            }
            const recorded = context.currentTime - from;
            const stopped = new Promise((resolve) => (recorder.onstop = resolve));
            recorder.stop();
            await stopped;
            oscillator.stop();
            const blob = new Blob(chunks, { type: recorder.mimeType });
            const native = await new OfflineAudioContext(1, 1, 48_000).decodeAudioData(
                await blob.arrayBuffer(),
            );
            const pcm = await decodeAudioToPcm(blob, { sampleRate: 16_000 });
            const body = pcm.samples.subarray(1600, pcm.samples.length - 1600);
            let crossings = 0;
            for (let i = 1; i < body.length; i += 1) {
                if ((body[i - 1] as number) < 0 && (body[i] as number) >= 0) crossings += 1;
            }
            return {
                rate: pcm.sampleRate,
                seconds: pcm.samples.length / pcm.sampleRate,
                nativeSeconds: native.duration,
                recorded,
                hz: crossings / (body.length / 16_000),
                mime: recorder.mimeType,
            };
        });
        expect(result.rate).toBe(16_000);
        expect(result.recorded).toBeGreaterThanOrEqual(1.5);
        expect(Math.abs(result.seconds - result.nativeSeconds)).toBeLessThan(1 / 16_000 + 1e-9);
        expect(result.seconds).toBeGreaterThan(result.recorded - 0.1);
        expect(result.seconds).toBeLessThan(result.recorded + 0.3);
        expect(Math.abs(result.hz - 440)).toBeLessThan(5);
    });

    /**
     * Loss and repetition are asserted on the samples, not on a frame count.
     *
     * The old check compared the frames received in a 2 s sleep with
     * `elapsed × 16000 / 512` from `context.currentTime`, and frames still in
     * flight on the port when the sleep ended counted as lost: under the load of
     * another suite it read 3.22 frames off against a tolerance of 3 (#869),
     * after #850 had already moved the CSP test off a fixed window.
     *
     * The tone is 984.375 Hz, (31 + ½) × 16000 / 512, so a 512-sample frame
     * holds 31½ cycles: a frame dropped or delivered twice flips the phase by
     * half a cycle. Every sample of a sinusoid obeys
     * `x[n] = 2cos(ω)·x[n−1] − x[n−2]`; across a half-cycle flip the residual of
     * that recurrence is at least `2·A·sin(ω/2)` ≈ 0.19 for A = 0.5, and the
     * sinc resampler keeps it far below that on a continuous tone. The test
     * waits for its frames instead of sleeping, so a slow machine only takes
     * longer.
     */
    test("streams a live node as 512-sample frames without losing or repeating any", async ({
        page,
    }) => {
        const result = await page.evaluate(async () => {
            const { createPcmStream } = await import("/audio-dist/pcm-stream.js");
            const tone = 984.375;
            const context = new AudioContext();
            await context.resume();
            const oscillator = context.createOscillator();
            oscillator.frequency.value = tone;
            const gain = context.createGain();
            gain.gain.value = 0.5;
            oscillator.connect(gain);
            oscillator.start();
            const frames: Float32Array[] = [];
            const stream = await createPcmStream(gain, {
                sampleRate: 16_000,
                frameSize: 512,
                onFrame: (frame: Float32Array) => frames.push(frame),
            });
            const deadline = performance.now() + 20_000;
            while (frames.length < 48 && performance.now() < deadline) {
                await new Promise((resolve) => setTimeout(resolve, 25));
            }
            stream.release();
            oscillator.stop();
            const steady = frames.slice(5);
            const samples = new Float32Array(steady.length * 512);
            steady.forEach((frame, index) => samples.set(frame, index * 512));
            const twoCos = 2 * Math.cos((2 * Math.PI * tone) / 16_000);
            let sum = 0;
            let crossings = 0;
            let worstSeam = 0;
            let worstInside = 0;
            for (let i = 0; i < samples.length; i += 1) {
                const x = samples[i] as number;
                sum += x * x;
                if (i > 0 && (samples[i - 1] as number) < 0 && x >= 0) crossings += 1;
                if (i < 2) continue;
                const residual = Math.abs(
                    x - (twoCos * (samples[i - 1] as number) - (samples[i - 2] as number)),
                );
                if (i % 512 < 2) worstSeam = Math.max(worstSeam, residual);
                else worstInside = Math.max(worstInside, residual);
            }
            return {
                frames: frames.length,
                sizes: [...new Set(frames.map((frame) => frame.length))],
                worstSeam,
                worstInside,
                rms: Math.sqrt(sum / samples.length),
                hz: crossings / (samples.length / 16_000),
                tone,
            };
        });
        expect(result.frames).toBeGreaterThanOrEqual(48);
        expect(result.sizes).toEqual([512]);
        expect(result.worstInside).toBeLessThan(0.05);
        expect(result.worstSeam).toBeLessThan(0.05);
        expect(result.rms).toBeGreaterThan(0.34);
        expect(result.rms).toBeLessThan(0.37);
        expect(Math.abs(result.hz - result.tone)).toBeLessThan(10);
    });

    test("under the CSP tempestCsp() generates, names the fix and runs from the shipped worklet file", async ({
        page,
    }) => {
        const dist = fileURLToPath(new URL("../dist/", import.meta.url));
        const server = createServer((request, response) => {
            const path = request.url ?? "/";
            if (path === "/csp-audio.html") {
                response.setHeader(
                    "content-security-policy",
                    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' 'unsafe-inline'; worker-src 'self' blob:",
                );
                response.setHeader("content-type", "text/html");
                response.end("<!doctype html><title>csp</title>");
                return;
            }
            const file =
                path === "/pcm-worklet.js"
                    ? "pcm-worklet.js"
                    : path.replace("/audio-dist/", "audio/");
            response.setHeader("content-type", "text/javascript");
            response.end(readFileSync(`${dist}${file}`, "utf8"));
        });
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        const { port } = server.address() as AddressInfo;
        await page.unrouteAll();
        await page.goto(`http://127.0.0.1:${port}/csp-audio.html`);
        const result = await page.evaluate(async () => {
            const { createPcmStream } = await import("/audio-dist/pcm-stream.js");
            const context = new AudioContext();
            const oscillator = context.createOscillator();
            let inline = "loaded";
            try {
                await createPcmStream(oscillator, { onFrame: () => undefined });
            } catch (error) {
                inline = (error as Error).message;
            }
            const frames: number[] = [];
            const stream = await createPcmStream(oscillator, {
                workletUrl: "/pcm-worklet.js",
                onFrame: (frame: Float32Array) => frames.push(frame.length),
            });
            oscillator.start();
            await context.resume();
            const deadline = performance.now() + 10_000;
            while (frames.length <= 5 && performance.now() < deadline) {
                await new Promise((resolve) => setTimeout(resolve, 25));
            }
            stream.release();
            oscillator.stop();
            return { inline, frames: frames.length };
        });
        server.close();
        expect(result.inline).toMatch(/script-src.*pcm-worklet\.js\?url/s);
        expect(result.frames).toBeGreaterThan(5);
    });
});
