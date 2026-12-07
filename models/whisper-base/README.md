# tempest-whisper-base

[`onnx-community/whisper-base`](https://huggingface.co/onnx-community/whisper-base)
(int8 ONNX, revision `27a07b4`) packaged for
[`tempest-react-sdk/speech`](https://mauriciobenjamin700.github.io/tempest-react-sdk/speech/):
on-device speech-to-text, 77 MB, 15.9 % WER in Portuguese.

The five files `loadWhisper` reads live in `model/`, unmodified. `model.json`
lists each one with its size and SHA-256.

## Use

```bash
npm install tempest-whisper-base
```

```ts
import { defineConfig } from "vite";
import { tempestModelAssets, tempestOrtAssets } from "tempest-react-sdk/vite";

export default defineConfig({
  plugins: [tempestOrtAssets(), tempestModelAssets({ from: "tempest-whisper-base" })],
});
```

The plugin serves the model at `/models/whisper-base/` in `vite dev` and emits
it into the build, so `loadWhisper({ baseUrl: "/models/whisper-base" })` works
with no download at build time.

## Maintainers

The model bytes are not in git. `make model-pack MODEL=whisper-base`, from the
repository root, downloads them at the pinned revision, refuses any file whose
size or SHA-256 differs from `model.json`, and shows the tarball. Then:

```bash
cd models/whisper-base && npm publish --access public
```

A new revision is a new `model.json` (revision, sizes, hashes) and a major
version: the files change under the same paths.

## License

Apache-2.0, as the export and the original
[`openai/whisper-base`](https://huggingface.co/openai/whisper-base). See
`LICENSE` and `NOTICE`.
