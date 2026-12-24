// @ts-check

/**
 * The phone side of `scripts/bench-device.mjs`: runs `/speech` from the built
 * `dist/speech.js` in the phone's browser and posts every number back to the
 * server, which keeps them in `results.jsonl`.
 *
 * Whisper is measured cold (the Cache Storage bucket emptied first, so the
 * model comes over the network), then warm on `jfk.flac` (11 s of English
 * speech, the first transcription discarded as warm-up), then loaded again
 * from the cache. `missesDeadline` is the `createSpeechToText` verdict at its
 * defaults: a transcription slower than `max(4000 ms, audio × 1)` would be
 * cancelled and sent to the server. Runs on the page, not in a worker —
 * import maps do not reach module workers, and the compute cost is the same.
 */

const PREFIX = document.body.dataset.prefix ?? "";
const SPEECH = `${PREFIX}/dist/speech.js`;
const ORT = `${PREFIX}/ort/`;
const JFK = `${PREFIX}/models/jfk.flac`;

/** @type {HTMLElement} */
const log = document.createElement("pre");

/**
 * Show a line on the phone and keep it scrolled into view.
 *
 * @param {string} line - What to show.
 */
function say(line) {
    log.textContent += `${line}\n`;
    log.scrollTop = log.scrollHeight;
}

/**
 * Send a result to the server.
 *
 * @param {Record<string, unknown>} result - The measurement.
 * @returns {Promise<void>} Resolves once the server stored it.
 */
async function post(result) {
    await fetch(`${PREFIX}/results`, { method: "POST", body: JSON.stringify(result) });
}

/**
 * Run one step, reporting a failure to the page and the server instead of
 * stopping the whole run.
 *
 * @param {string} step - Name of the step.
 * @param {() => Promise<void>} run - The step.
 * @returns {Promise<void>} Resolves when the step finished or failed.
 */
async function guarded(step, run) {
    say(`▶ ${step}`);
    try {
        await run();
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        /** @type {string[]} */
        const causes = [];
        /** @type {any} */
        let cause = error instanceof Error ? error.cause : undefined;
        while (cause !== undefined && causes.length < 5) {
            causes.push(cause instanceof Error ? `${cause.name}: ${cause.message}` : String(cause));
            cause = cause instanceof Error ? cause.cause : undefined;
        }
        const storage = navigator.storage?.estimate ? await navigator.storage.estimate() : null;
        say(`✗ ${step}: ${message}${causes.length ? ` ← ${causes.join(" ← ")}` : ""}`);
        await post({ kind: "error", step, message, causes, storage });
    }
}

/**
 * Empty every Cache Storage bucket of this origin, so the next load downloads.
 *
 * @returns {Promise<void>} Resolves when the buckets are gone.
 */
async function clearCaches() {
    if (!("caches" in globalThis)) return;
    for (const name of await caches.keys()) await caches.delete(name);
}

/**
 * Duration of a recording, decoded by the browser.
 *
 * @param {Blob} blob - The recording.
 * @returns {Promise<number>} Milliseconds of audio.
 */
async function durationMs(blob) {
    const context = new AudioContext();
    try {
        return (await context.decodeAudioData(await blob.arrayBuffer())).duration * 1000;
    } finally {
        await context.close();
    }
}

/**
 * What the phone is, what it supports and how it is set up for ONNX Runtime.
 *
 * @returns {Promise<void>} Resolves once the facts were posted.
 */
async function device() {
    const { assessSpeechDevice } = await import(SPEECH);
    /** @type {any} */
    const nav = navigator;
    const hints = nav.userAgentData?.getHighEntropyValues
        ? await nav.userAgentData.getHighEntropyValues([
              "model",
              "platformVersion",
              "fullVersionList",
          ])
        : null;
    let gpu = null;
    if (nav.gpu) {
        const adapter = await nav.gpu.requestAdapter();
        gpu = adapter ? { ...adapter.info, features: [...adapter.features].length } : "no adapter";
    }
    const facts = {
        assessment: assessSpeechDevice(),
        model: hints?.model ?? null,
        android: hints?.platformVersion ?? null,
        browser:
            hints?.fullVersionList?.map((/** @type {any} */ b) => `${b.brand} ${b.version}`) ??
            null,
        userAgent: navigator.userAgent,
        crossOriginIsolated: globalThis.crossOriginIsolated,
        secureContext: globalThis.isSecureContext,
        cacheStorage: "caches" in globalThis,
        storage: navigator.storage?.estimate ? await navigator.storage.estimate() : null,
        gpu,
    };
    say(JSON.stringify(facts, null, 1));
    await post({ kind: "device", device: facts });
}

/**
 * Load, transcribe twice and reload one Whisper variant.
 *
 * @param {"tiny" | "base"} model - Which export.
 * @param {"int8" | "fp16"} dtype - Which weights.
 * @param {string[]} providers - ONNX Runtime execution providers.
 * @returns {Promise<void>} Resolves once the result was posted.
 */
async function whisper(model, dtype, providers) {
    const { loadWhisper } = await import(SPEECH);
    await clearCaches();
    const options = {
        baseUrl: `${PREFIX}/models/whisper-${model}`,
        dtype,
        providers,
        ortAssetsUrl: ORT,
    };
    let downloaded = 0;
    let started = performance.now();
    const loaded = await loadWhisper({
        ...options,
        onProgress: (/** @type {{loaded: number, total: number | null}} */ p) => {
            if (p.total && p.loaded === p.total) downloaded += p.total;
        },
    });
    const loadMs = performance.now() - started;
    const audio = await (await fetch(JFK)).blob();
    started = performance.now();
    await loaded.transcribe(audio, { language: "en" });
    const firstMs = performance.now() - started;
    started = performance.now();
    const warm = await loaded.transcribe(audio, { language: "en" });
    const transcribeMs = performance.now() - started;
    await loaded.release();
    started = performance.now();
    await (await loadWhisper(options)).release();
    const cachedLoadMs = performance.now() - started;
    const result = {
        kind: "whisper",
        model,
        dtype,
        providers: providers.join("+"),
        downloadedMb: Math.round(downloaded / 1e5) / 10,
        loadMs,
        cachedLoadMs,
        firstMs,
        transcribeMs,
        audioMs: warm.audioMs,
        rtf: transcribeMs / warm.audioMs,
        missesDeadline: transcribeMs > Math.max(4000, warm.audioMs),
        timings: warm.timings,
        tokens: warm.tokens.length,
        degenerate: warm.degenerate,
        text: warm.text,
    };
    say(
        `  load ${Math.round(loadMs)} ms (${result.downloadedMb} MB), cache ${Math.round(cachedLoadMs)} ms, ` +
            `11 s → ${Math.round(transcribeMs)} ms (rtf ${result.rtf.toFixed(2)}) "${warm.text}"`,
    );
    await post(result);
}

/**
 * Whisper split across backends: the fp16 encoder on WebGPU, the int8 decoder
 * on WASM. Built from `createWhisperModel`, because `loadWhisper` gives both
 * sessions the same weights and providers. The fp16 export keeps float32
 * inputs and outputs, so the encoder's states feed the int8 decoder as is.
 *
 * @param {"tiny" | "base"} model - Which export.
 * @returns {Promise<void>} Resolves once the result was posted.
 */
async function hybrid(model) {
    const { createWhisperModel, createWhisperTokenizer } = await import(SPEECH);
    const ort = await import("onnxruntime-web");
    ort.env.wasm.wasmPaths = ORT;
    const base = `${PREFIX}/models/whisper-${model}`;
    const json = async (/** @type {string} */ file) => (await fetch(`${base}/${file}`)).json();
    const bytes = async (/** @type {string} */ file) =>
        new Uint8Array(await (await fetch(`${base}/${file}`)).arrayBuffer());
    let started = performance.now();
    const [config, generation, tokenizer, encoderBytes, decoderBytes] = await Promise.all([
        json("config.json"),
        json("generation_config.json"),
        json("tokenizer.json"),
        bytes("onnx/encoder_model_fp16.onnx"),
        bytes("onnx/decoder_model_merged_int8.onnx"),
    ]);
    const encoder = await ort.InferenceSession.create(encoderBytes, {
        executionProviders: ["webgpu"],
    });
    const decoder = await ort.InferenceSession.create(decoderBytes, {
        executionProviders: ["wasm"],
    });
    const loaded = createWhisperModel({
        runtime: ort,
        encoder,
        decoder,
        config,
        generation,
        tokenizer: createWhisperTokenizer(tokenizer),
        dtype: "int8",
        providers: ["webgpu", "wasm"],
    });
    const loadMs = performance.now() - started;
    const audio = await (await fetch(JFK)).blob();
    started = performance.now();
    await loaded.transcribe(audio, { language: "en" });
    const firstMs = performance.now() - started;
    started = performance.now();
    const warm = await loaded.transcribe(audio, { language: "en" });
    const transcribeMs = performance.now() - started;
    await loaded.release();
    const result = {
        kind: "whisper",
        model,
        dtype: "fp16-encoder+int8-decoder",
        providers: "webgpu(encoder)+wasm(decoder)",
        downloadedMb: Math.round((encoderBytes.length + decoderBytes.length) / 1e5) / 10,
        loadMs,
        cachedLoadMs: null,
        firstMs,
        transcribeMs,
        audioMs: warm.audioMs,
        rtf: transcribeMs / warm.audioMs,
        missesDeadline: transcribeMs > Math.max(4000, warm.audioMs),
        timings: warm.timings,
        tokens: warm.tokens.length,
        degenerate: warm.degenerate,
        text: warm.text,
    };
    say(
        `  11 s → ${Math.round(transcribeMs)} ms (rtf ${result.rtf.toFixed(2)}) ${JSON.stringify(warm.timings)} "${warm.text}"`,
    );
    await post(result);
}

/**
 * Load YAMNet and classify `jfk.flac` three times, keeping the fastest.
 *
 * @returns {Promise<void>} Resolves once the result was posted.
 */
async function yamnet() {
    const { loadSoundClassifier } = await import(SPEECH);
    await clearCaches();
    let started = performance.now();
    const classifier = await loadSoundClassifier({
        modelUrl: `${PREFIX}/models/yamnet/yamnet.onnx`,
        labelsUrl: `${PREFIX}/models/yamnet/yamnet_class_map.csv`,
        ortAssetsUrl: ORT,
    });
    const loadMs = performance.now() - started;
    const audio = await (await fetch(JFK)).blob();
    const audioMs = await durationMs(audio);
    let classifyMs = Infinity;
    /** @type {any} */
    let last = null;
    for (let run = 0; run < 3; run++) {
        started = performance.now();
        last = await classifier.classify(audio);
        classifyMs = Math.min(classifyMs, performance.now() - started);
    }
    await classifier.release();
    const top = last.top
        .slice(0, 3)
        .map(
            (/** @type {{label: string, score: number}} */ s) => `${s.label} ${s.score.toFixed(2)}`,
        )
        .join(", ");
    say(`  load ${Math.round(loadMs)} ms, 11 s → ${Math.round(classifyMs)} ms, ${top}`);
    await post({ kind: "yamnet", loadMs, classifyMs, audioMs, frames: last.frames.length, top });
}

/** @type {any} */
let recordingModel = null;

/**
 * Record a phrase, transcribe it on the phone with whisper-base int8 and upload
 * the audio with its reference text for the WER bench.
 *
 * @param {HTMLButtonElement} button - The record button, toggled while recording.
 * @param {HTMLInputElement} reference - What the speaker is going to say.
 * @param {HTMLInputElement} prompt - Optional vocabulary prompt.
 * @returns {Promise<void>} Resolves once the phrase was recorded and posted.
 */
async function record(button, reference, prompt) {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/mp4";
    const recorder = new MediaRecorder(stream, { mimeType });
    /** @type {Blob[]} */
    const chunks = [];
    recorder.ondataavailable = (event) => chunks.push(event.data);
    const stopped = new Promise((resolve) => (recorder.onstop = resolve));
    recorder.start();
    button.textContent = "⏹ Parar";
    await new Promise((resolve) => (button.onclick = resolve));
    recorder.stop();
    await stopped;
    for (const track of stream.getTracks()) track.stop();
    button.textContent = "⏺ Gravar frase";
    const audio = new Blob(chunks, { type: mimeType });
    const upload = await fetch(
        `${PREFIX}/recording?ext=${mimeType.startsWith("audio/mp4") ? "mp4" : "webm"}&reference=${encodeURIComponent(reference.value)}`,
        { method: "POST", body: audio },
    );
    const { file } = await upload.json();
    if (!recordingModel) {
        say("  carregando whisper-base int8…");
        const { loadWhisper } = await import(SPEECH);
        recordingModel = await loadWhisper({
            baseUrl: `${PREFIX}/models/whisper-base`,
            ortAssetsUrl: ORT,
        });
    }
    const started = performance.now();
    const result = await recordingModel.transcribe(audio, {
        language: "pt",
        prompt: prompt.value || undefined,
    });
    const transcribeMs = performance.now() - started;
    say(
        `  ${file}: "${result.text}" (${Math.round(transcribeMs)} ms para ${Math.round(result.audioMs)} ms)`,
    );
    await post({
        kind: "recording",
        file,
        reference: reference.value,
        prompt: prompt.value,
        text: result.text,
        transcribeMs,
        audioMs: result.audioMs,
        rtf: transcribeMs / result.audioMs,
        degenerate: result.degenerate,
        timings: result.timings,
        visibility: document.visibilityState,
    });
    say(
        `  etapas ${JSON.stringify(result.timings, (_k, v) => (typeof v === "number" ? Math.round(v) : v))}`,
    );
    reference.value = "";
}

/**
 * A button that runs `action` and is disabled while it runs.
 *
 * @param {string} label - Button text.
 * @param {() => Promise<void>} action - What it does.
 * @returns {HTMLButtonElement} The button.
 */
function button(label, action) {
    const element = document.createElement("button");
    element.textContent = label;
    element.onclick = async () => {
        element.disabled = true;
        await action();
        element.disabled = false;
    };
    return element;
}

/**
 * Every cost measurement, in the order the issues ask for them. WebGPU runs
 * last because a GPU driver crash can take the tab with it.
 *
 * @returns {Promise<void>} Resolves when every step ran.
 */
async function everything() {
    await guarded("aparelho", device);
    await guarded("whisper-tiny int8 wasm", () => whisper("tiny", "int8", ["wasm"]));
    await guarded("whisper-base int8 wasm", () => whisper("base", "int8", ["wasm"]));
    await guarded("yamnet wasm", yamnet);
    if ("gpu" in navigator) {
        await guarded("whisper-tiny fp16 webgpu", () =>
            whisper("tiny", "fp16", ["webgpu", "wasm"]),
        );
        await guarded("whisper-base fp16 webgpu", () =>
            whisper("base", "fp16", ["webgpu", "wasm"]),
        );
    } else {
        say("sem navigator.gpu: WebGPU pulado");
        await post({ kind: "error", step: "webgpu", message: "navigator.gpu ausente" });
    }
    say("✓ fim. Pode gravar frases abaixo.");
}

const style = document.createElement("style");
style.textContent =
    "body{font:15px system-ui;margin:12px}button,input{font:inherit;padding:10px;margin:4px 0;width:100%;box-sizing:border-box}" +
    "pre{white-space:pre-wrap;word-break:break-word;background:#111;color:#ddd;padding:8px;max-height:55vh;overflow:auto;font-size:12px}";
document.head.append(style);

const heading = document.createElement("h3");
heading.textContent = "Benchmark /speech no aparelho";
const reference = document.createElement("input");
reference.placeholder = "Frase que você vai falar (texto de referência)";
const vocabulary = document.createElement("input");
vocabulary.placeholder = "Prompt de vocabulário (opcional, ex.: cidades)";
const recordButton = document.createElement("button");
recordButton.textContent = "⏺ Gravar frase";
recordButton.onclick = () => guarded("gravação", () => record(recordButton, reference, vocabulary));

document.body.append(
    heading,
    button("▶ Rodar todos os custos (deixe a tela ligada)", everything),
    button("Só o aparelho", () => guarded("aparelho", device)),
    button("tiny int8 wasm", () =>
        guarded("whisper-tiny int8 wasm", () => whisper("tiny", "int8", ["wasm"])),
    ),
    button("base int8 wasm", () =>
        guarded("whisper-base int8 wasm", () => whisper("base", "int8", ["wasm"])),
    ),
    button("yamnet", () => guarded("yamnet wasm", yamnet)),
    button("tiny fp16 webgpu", () =>
        guarded("whisper-tiny fp16 webgpu", () => whisper("tiny", "fp16", ["webgpu", "wasm"])),
    ),
    button("tiny híbrido (encoder webgpu + decoder wasm)", () =>
        guarded("whisper-tiny híbrido", () => hybrid("tiny")),
    ),
    button("base híbrido (encoder webgpu + decoder wasm)", () =>
        guarded("whisper-base híbrido", () => hybrid("base")),
    ),
    button("base fp16 webgpu", () =>
        guarded("whisper-base fp16 webgpu", () => whisper("base", "fp16", ["webgpu", "wasm"])),
    ),
    document.createElement("hr"),
    reference,
    vocabulary,
    recordButton,
    log,
);
say(
    `isSecureContext=${globalThis.isSecureContext} crossOriginIsolated=${globalThis.crossOriginIsolated}`,
);
