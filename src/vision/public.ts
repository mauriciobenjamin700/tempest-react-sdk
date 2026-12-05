/**
 * Public surface of the `tempest-react-sdk/vision` subpath.
 *
 * This file is owned by this SDK, not vendored: edit it by hand. It combines the
 * vendored `ort-vision-sdk-web` inference API (re-exported from `./index`, which
 * `npm run vendor:vision` regenerates) with the SDK's own camera and luminance
 * primitives. It is the build entry for the subpath and is kept separate from
 * `./index` so a re-vendor never clobbers these re-exports; the vendor script only
 * rewrites the files it copies from upstream, and this one is not among them.
 *
 * `useCameraStream` (#721) and the luminance helpers (#790) are owned by `capture`
 * and ship at the root; they are re-exported here, as the same functions, for the
 * apps that already import them from this subpath. The root entry is the import
 * that is guaranteed never to reach `onnxruntime-web`: `scripts/check-dist-guards.mjs`
 * fails the build if it does, while this subpath depends on the vendored runtime
 * keeping its ONNX import lazy.
 */

export * from "./index";
export * from "../capture/use-camera-stream";
export * from "../capture/luminance";
export * from "../capture/use-live-luminance";
