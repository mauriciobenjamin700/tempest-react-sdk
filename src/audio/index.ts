export { createAudioPlayer, playAudio, stopAudio } from "./audio-player";
export type { AudioPlayerHandle, PlayAudioOptions } from "./audio-player";
export { useAudio } from "./use-audio";
export type { UseAudioResult } from "./use-audio";

export { createSfxPool } from "./sfx-pool";
export type { PlaySfxOptions, SfxPool, SfxPoolOptions } from "./sfx-pool";
export { useSfxPool } from "./use-sfx-pool";

export { isAudioOutputSelectionSupported, setAudioOutput } from "./audio-output";

export { createAudioBus, DEFAULT_MAX_GAIN } from "./audio-bus";
export type { AudioBus, AudioBusHandle, AudioBusOptions, LimiterSettings } from "./audio-bus";
export { useAudioBus } from "./use-audio-bus";

export { isMediaCaptureSupported } from "./media-access";
export type { MediaAccessError, MediaAccessErrorKind, MediaDeviceKindLabel } from "./media-access";

export { useMicrophone } from "./use-microphone";
export type { MicrophoneStatus, UseMicrophoneOptions, UseMicrophoneResult } from "./use-microphone";

export {
    AUDIO_MIME_CANDIDATES,
    createAudioRecorder,
    isAudioRecordingSupported,
    pickAudioMimeType,
} from "./audio-recorder";
export type {
    AudioRecorderHandle,
    AudioRecorderOptions,
    AudioRecorderStatus,
    AudioRecording,
} from "./audio-recorder";

export { useAudioRecorder } from "./use-audio-recorder";
export type { UseAudioRecorderOptions, UseAudioRecorderResult } from "./use-audio-recorder";

export {
    createVoiceChain,
    isVoiceChainIdle,
    monitorVoiceChain,
    DEFAULT_VOICE_CHAIN,
} from "./voice-chain";
export type {
    VoiceChain,
    VoiceChainOptions,
    VoiceChainSettings,
    VoiceMonitor,
} from "./voice-chain";
export { measureNoiseFloor, suggestGateThreshold } from "./noise-floor";
export type { NoiseFloorOptions } from "./noise-floor";

export { monitorVoiceActivity } from "./voice-activity";
export type { VoiceActivityMonitor, VoiceActivityOptions } from "./voice-activity";

export { createLevelMeter } from "./level-meter";
export type { LevelMeter, LevelMeterOptions } from "./level-meter";

export { blobToWav, encodeWav } from "./wav";
export type { PcmAudio, WavOptions } from "./wav";

export { decodeAudioToPcm, framePcm } from "./decode-pcm";
export type { DecodeAudioOptions, MonoPcm } from "./decode-pcm";
export { createSincResampler, resamplePcm } from "./resample";
export type { SincResampler } from "./resample";
export { createPcmStream, isPcmStreamSupported, pcmWorkletSource } from "./pcm-stream";
export { createPcmPlayer, DEFAULT_PCM_START_DELAY_MS, PCM_PLAYER_SAMPLE_RATE } from "./pcm-player";
export type { PcmPlayer, PcmPlayerOptions } from "./pcm-player";
export { usePcmPlayer } from "./use-pcm-player";
export type { UsePcmPlayerResult } from "./use-pcm-player";
export type { PcmFrameInfo, PcmStream, PcmStreamOptions } from "./pcm-stream";
export { WHISPER_LOG_MEL_128, WHISPER_LOG_MEL_80, logMelSpectrogram } from "./log-mel";
export type { LogMelConfig, LogMelScaling, LogMelSpectrogram } from "./log-mel";
