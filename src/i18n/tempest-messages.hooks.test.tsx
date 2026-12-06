import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    FakeSpeechRecognition,
    installAudioContext,
    installMediaDevices,
    installMediaRecorder,
    setSecureContext,
} from "../../test/audio-mocks";
import { classifyMediaError, missingCaptureApiError } from "@/audio/media-access";
import type { MediaAccessErrorKind, MediaDeviceKindLabel } from "@/audio/media-access";
import { useMicrophone } from "@/audio/use-microphone";
import { useCameraStream } from "@/capture/use-camera-stream";
import { useSpeechRecognition } from "@/capture/use-speech-recognition";
import { AudioRecorder } from "@/components/AudioRecorder";
import { useViaCEP } from "@/forms/use-viacep";
import { describeApiError } from "@/http/describe-api-error";
import { TempestApiError } from "@/http/errors";
import { uploadPresignedPost } from "@/http/presigned-post";
import type { PresignedPost } from "@/http/presigned-post";
import { useDescribeApiError } from "@/http/use-describe-api-error";
import { I18nProvider } from "./I18nProvider";
import type { Catalog } from "./create-i18n";
import { API_ERROR_MESSAGES } from "./messages/api-error";
import { CAMERA_MESSAGES, MICROPHONE_MESSAGES, SCREEN_MESSAGES } from "./messages/media-access";
import { TEMPEST_MESSAGES } from "./tempest-messages";

/**
 * A provider wrapper for `renderHook`.
 *
 * @param locale - Active locale.
 * @param messages - The app's catalog.
 * @returns The wrapper component.
 */
function wrapper(locale: string, messages: Catalog = { [locale]: {} }) {
    return function Wrapper({ children }: { children: ReactNode }) {
        return (
            <I18nProvider locale={locale} messages={messages} storageKey={null}>
                {children}
            </I18nProvider>
        );
    };
}

const POST: PresignedPost = {
    url: "https://storage.example.com/uploads",
    fields: { key: "a.jpg" },
    max_bytes: 100,
};

/**
 * The error `uploadPresignedPost` throws for a file over `max_bytes`, before any
 * request — an error the SDK wrote, not the server.
 *
 * @returns The rejection.
 */
async function overLimit(): Promise<unknown> {
    return uploadPresignedPost(POST, new Blob([new Uint8Array(150)])).catch(
        (error: unknown) => error,
    );
}

describe("hook error messages go through the catalog (#888)", () => {
    describe("useDescribeApiError and the errors the SDK throws itself", () => {
        it("keeps the pt-BR detail with no provider, exactly as error.detail", async () => {
            const error = await overLimit();
            const { result } = renderHook(() => useDescribeApiError());
            expect(result.current(error, "Falhou")).toBe(
                "Arquivo de 150 bytes excede o limite de 100 bytes.",
            );
            expect((error as TempestApiError).detail).toBe(
                "Arquivo de 150 bytes excede o limite de 100 bytes.",
            );
        });

        it("speaks English under an en provider, filling the same values", async () => {
            const error = await overLimit();
            const { result } = renderHook(() => useDescribeApiError(), {
                wrapper: wrapper("en-US"),
            });
            expect(result.current(error, "Failed")).toBe(
                "The 150-byte file exceeds the 100-byte limit.",
            );
        });

        it("reads a third language from the app's catalog under tempest.error.*", async () => {
            const error = await overLimit();
            const { result } = renderHook(() => useDescribeApiError(), {
                wrapper: wrapper("es", {
                    es: { "tempest.error.fileOverLimit": "{size} > {limit} bytes" },
                }),
            });
            expect(result.current(error, "Falló")).toBe("150 > 100 bytes");
        });

        it("lets an explicit codes entry win over the catalog", async () => {
            const error = await overLimit();
            const { result } = renderHook(() => useDescribeApiError(), {
                wrapper: wrapper("en"),
            });
            expect(result.current(error, "F", { codes: { FILE_TOO_LARGE: "Grande demais" } })).toBe(
                "Grande demais",
            );
        });

        it("never translates a detail the server wrote", () => {
            const fromServer = new TempestApiError({
                status: 413,
                code: "FILE_TOO_LARGE",
                detail: "Arquivo maior que o permitido.",
            });
            const { result } = renderHook(() => useDescribeApiError(), {
                wrapper: wrapper("en"),
            });
            expect(result.current(fromServer, "F")).toBe("Arquivo maior que o permitido.");
        });

        it("leaves the pure describeApiError in pt-BR, so no caller outside React changes", async () => {
            const error = await overLimit();
            expect(describeApiError(error, "F")).toBe(
                "Arquivo de 150 bytes excede o limite de 100 bytes.",
            );
        });

        it("ships the offline sentence in English too", () => {
            const { result } = renderHook(() => useDescribeApiError(), {
                wrapper: wrapper("en"),
            });
            expect(result.current(new TempestApiError({ status: 0, detail: "x" }), "F")).toBe(
                API_ERROR_MESSAGES.en["tempest.error.offline"],
            );
        });
    });

    describe("useViaCEP", () => {
        it("keeps the pt-BR sentence with no provider", async () => {
            const { result } = renderHook(() => useViaCEP());
            await act(() => result.current.lookup("123"));
            expect(result.current.errorCode).toBe("invalid");
            expect(result.current.error).toBe("CEP inválido.");
        });

        it("speaks English under an en provider", async () => {
            const { result } = renderHook(() => useViaCEP(), { wrapper: wrapper("en") });
            await act(() => result.current.lookup("123"));
            expect(result.current.error).toBe("Invalid CEP.");
        });

        it("reads the app's catalog under tempest.viaCep.*", async () => {
            const { result } = renderHook(() => useViaCEP(), {
                wrapper: wrapper("es", { es: { "tempest.viaCep.invalid": "CEP no válido." } }),
            });
            await act(() => result.current.lookup("123"));
            expect(result.current.error).toBe("CEP no válido.");
        });

        it("lets options.messages win over the catalog", async () => {
            const { result } = renderHook(
                () => useViaCEP({ messages: { invalid: "Confira o CEP." } }),
                { wrapper: wrapper("en") },
            );
            await act(() => result.current.lookup("123"));
            expect(result.current.error).toBe("Confira o CEP.");
        });
    });

    describe("useMicrophone and useCameraStream", () => {
        const restores: Array<() => void> = [];
        beforeEach(() => {
            restores.push(setSecureContext(true));
        });
        afterEach(() => {
            while (restores.length) restores.pop()?.();
        });

        /**
         * Make `getUserMedia` reject with a `NotAllowedError`.
         */
        function denyAccess(): void {
            const media = installMediaDevices({
                getUserMedia: () =>
                    Promise.reject(new DOMException("Permission denied", "NotAllowedError")),
            });
            restores.push(media.restore);
        }

        it("keeps the English sentence with no provider, as before", async () => {
            denyAccess();
            const { result } = renderHook(() => useMicrophone());
            act(() => result.current.start());
            await waitFor(() => expect(result.current.error).not.toBeNull());
            expect(result.current.error?.message).toBe(
                "Microphone permission denied. Enable access in your browser settings.",
            );
        });

        it("speaks pt-BR under a pt-BR provider", async () => {
            denyAccess();
            const { result } = renderHook(() => useMicrophone(), { wrapper: wrapper("pt-BR") });
            act(() => result.current.start());
            await waitFor(() => expect(result.current.error).not.toBeNull());
            expect(result.current.error).toEqual({
                kind: "permission-denied",
                message:
                    "Acesso ao microfone negado. Libere a permissão nas configurações do navegador.",
            });
        });

        it("lets options.messages win over the provider", async () => {
            denyAccess();
            const { result } = renderHook(
                () => useMicrophone({ messages: { "permission-denied": "Sem microfone." } }),
                { wrapper: wrapper("en") },
            );
            act(() => result.current.start());
            await waitFor(() => expect(result.current.error).not.toBeNull());
            expect(result.current.error?.message).toBe("Sem microfone.");
        });

        it("keeps the browser's own text for unknown, the only place the raw cause lives", async () => {
            const media = installMediaDevices({
                getUserMedia: () => Promise.reject(new Error("Could not start audio source")),
            });
            restores.push(media.restore);
            const { result } = renderHook(() => useMicrophone(), { wrapper: wrapper("pt-BR") });
            act(() => result.current.start());
            await waitFor(() => expect(result.current.error).not.toBeNull());
            expect(result.current.error).toEqual({
                kind: "unknown",
                message: "Could not start audio source",
            });
        });

        it("reads a camera's no-camera kind under tempest.camera.not-found", async () => {
            const media = installMediaDevices({
                getUserMedia: () => Promise.reject(new DOMException("none", "NotFoundError")),
            });
            restores.push(media.restore);
            const { result } = renderHook(() => useCameraStream(), {
                wrapper: wrapper("es", { es: { "tempest.camera.not-found": "Sin cámara." } }),
            });
            await waitFor(() => expect(result.current.error).not.toBeNull());
            expect(result.current.error).toEqual({ kind: "no-camera", message: "Sin cámara." });
        });

        it("keeps AudioRecorder locale='en' in English under a pt-BR provider", async () => {
            restores.push(installMediaRecorder(), installAudioContext());
            const media = installMediaDevices({
                getUserMedia: () => Promise.reject(new DOMException("busy", "NotReadableError")),
            });
            restores.push(media.restore);
            render(
                <I18nProvider locale="pt-BR" messages={{ "pt-BR": {} }} storageKey={null}>
                    <AudioRecorder locale="en" onRecorded={() => undefined} />
                </I18nProvider>,
            );
            act(() => screen.getByRole("button", { name: "Record" }).click());
            expect(
                await screen.findByText(
                    "The microphone is in use by another app. Close it and try again.",
                ),
            ).toBeInTheDocument();
        });
    });

    describe("useSpeechRecognition", () => {
        /**
         * Open a session on a fake engine and fail it.
         *
         * @param locale - Provider locale, or `null` for none.
         * @param onError - Spy for the callback.
         * @returns The hook result.
         */
        function failWith(locale: string | null, onError = vi.fn()) {
            const engine = new FakeSpeechRecognition();
            const hook = renderHook(
                () => useSpeechRecognition({ factory: () => engine, onError }),
                locale ? { wrapper: wrapper(locale) } : undefined,
            );
            act(() => hook.result.current.start());
            act(() => engine.emitError("network"));
            return hook.result;
        }

        it("keeps the English sentence with no provider", () => {
            expect(failWith(null).current.error?.message).toBe(
                "The recognition service could not be reached.",
            );
        });

        it("speaks pt-BR under a pt-BR provider, in state and in onError", () => {
            const onError = vi.fn();
            const result = failWith("pt-BR", onError);
            const sentence = "Não foi possível falar com o serviço de reconhecimento.";
            expect(result.current.error).toEqual({ kind: "network", message: sentence });
            expect(onError).toHaveBeenCalledWith({ kind: "network", message: sentence });
        });
    });

    describe("the built-in tables", () => {
        const MEDIA_EN: Readonly<Record<string, string>> = {
            ...MICROPHONE_MESSAGES.en,
            ...CAMERA_MESSAGES.en,
            ...SCREEN_MESSAGES.en,
        };
        const devices: MediaDeviceKindLabel[] = ["microphone", "camera", "screen"];
        const errors: Array<[Exclude<MediaAccessErrorKind, "unsupported" | "unknown">, unknown]> = [
            ["permission-denied", new DOMException("x", "NotAllowedError")],
            ["not-found", new DOMException("x", "NotFoundError")],
            ["in-use", new DOMException("x", "NotReadableError")],
        ];

        it("say in English exactly what classifyMediaError writes, so an en provider changes nothing", () => {
            const restore = setSecureContext(true);
            for (const device of devices) {
                for (const [kind, thrown] of errors) {
                    expect(MEDIA_EN[`tempest.${device}.${kind}`]).toBe(
                        classifyMediaError(thrown, device).message,
                    );
                }
                expect(MEDIA_EN[`tempest.${device}.unsupported`]).toBe(
                    missingCaptureApiError(device).message,
                );
            }
            restore();
            const insecure = setSecureContext(false);
            for (const device of devices) {
                expect(MEDIA_EN[`tempest.${device}.insecure`]).toBe(
                    classifyMediaError(null, device).message,
                );
            }
            insecure();
        });

        it("are all in TEMPEST_MESSAGES, in both languages", () => {
            for (const key of [
                "tempest.error.fileOverLimit",
                "tempest.viaCep.notFound",
                "tempest.camera.in-use",
                "tempest.speechRecognition.no-speech",
            ] as const) {
                expect(TEMPEST_MESSAGES["pt-BR"][key]).toBeTruthy();
                expect(TEMPEST_MESSAGES.en[key]).toBeTruthy();
            }
        });
    });
});
