# Vite Config

Todo app frontend Tempest começa com o mesmo `vite.config.ts`: o plugin React, o
alias `@` → `src` e os defaults do dev server. Copiar esse bloco de app em app é
chato, fácil de errar e diverge com o tempo. O helper `createViteConfig` mata esse
boilerplate: você chama uma função, recebe um objeto de config pronto e atribui
direto ao `export default`.

```ts
// vite.config.ts
import { createViteConfig } from "tempest-react-sdk/vite";

export default createViteConfig({
  proxy: { "/api": "http://127.0.0.1:8000" },
});
```

Pronto. Plugin React ligado, `@` resolvendo pra `src`, dev server escutando em
`127.0.0.1:5173` e as chamadas pra `/api` indo pro seu backend local. Tudo isso
em quatro linhas.

## O subpath `tempest-react-sdk/vite`

Repare no import: ele vem de `tempest-react-sdk/vite`, **não** do barrel principal
`tempest-react-sdk`.

```ts
import { createViteConfig } from "tempest-react-sdk/vite";
```

!!! info "Por que um subpath separado?"
    O barrel principal roda no **navegador** (componentes React, hooks). Já o
    `createViteConfig` roda no **Node**, dentro do `vite.config.ts`, durante o
    build. São ambientes diferentes, então o helper mora num subpath dedicado pra
    nunca arrastar código de config pro seu bundle de produção.

### Peer deps

`vite` e `@vitejs/plugin-react` são **peer dependencies opcionais** do SDK. Como
todo app Vite já tem os dois no `devDependencies`, não há nada extra pra instalar
— o helper apenas os reutiliza.

Só o `createViteConfig` precisa do `@vitejs/plugin-react`, e ele só o carrega
quando a config é montada. Os outros helpers deste subpath (`tempestVitest`,
`tempestCsp`, `tempestStyles`, …) funcionam sem ele — numa lib, ou num app com
`@vitejs/plugin-react-swc`. Até a 0.73.0 importar qualquer um deles exigia o
plugin React instalado (`ERR_MODULE_NOT_FOUND`,
[#401](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/401)).

## O exemplo mínimo

Sem nenhuma opção, você ainda ganha os defaults completos:

```ts
// vite.config.ts
import { createViteConfig } from "tempest-react-sdk/vite";

export default createViteConfig();
```

Isso te dá:

| Default       | Valor         |
| ------------- | ------------- |
| Plugin React  | ligado        |
| `tempestVitest()` | ligado    |
| Alias `@`     | → `src`       |
| `server.port` | `5173`        |
| `server.host` | `"127.0.0.1"` |
| `server.open` | `false`       |

## O alias `@` (e o tsconfig que precisa acompanhar)

O default mais útil é o alias `@`: ele aponta pro seu diretório de fontes, então
`@/components/Button` resolve pra `<raiz>/src/components/Button`. Chega de
`../../../components/Button`.

```ts
// src/main.tsx
import { Button } from "@/components/Button";
import { formatBRL } from "@/utils/money";
```

O caminho de origem é resolvido contra `process.cwd()` (a raiz do projeto, de onde
o Vite roda). Quer aliasar outra pasta? Use `srcDir`:

```ts
// vite.config.ts
import { createViteConfig } from "tempest-react-sdk/vite";

export default createViteConfig({
  srcDir: "app", // agora @ → <raiz>/app
});
```

!!! warning "O alias `@` também precisa estar no `tsconfig.json`"
    O Vite e o TypeScript resolvem caminhos de forma **independente**. O
    `createViteConfig` ensina o Vite a resolver `@`, mas o type-checker não sabe
    de nada até você declarar o mesmo alias em `compilerOptions.paths`. Sem isso, o
    `tsc` vai reclamar de "Cannot find module '@/...'" mesmo com o app rodando.

    ```jsonc
    // tsconfig.json — mantenha o alias @ em sincronia com o type-checker
    {
      "compilerOptions": {
        "paths": { "@/*": ["./src/*"] }
      }
    }
    ```

    Se você mudar o `srcDir`, mude o `paths` junto (ex.: `"@/*": ["./app/*"]`).

## Proxy: atalho de string vs. objeto

A opção `proxy` aceita dois formatos. Valores **string** são o atalho mais comum:
você passa só a URL de destino e o helper expande automaticamente pra
`{ target, changeOrigin: true }`.

```ts
// vite.config.ts
import { createViteConfig } from "tempest-react-sdk/vite";

export default createViteConfig({
  proxy: { "/api": "http://127.0.0.1:8000" },
});
// vira { "/api": { target: "http://127.0.0.1:8000", changeOrigin: true } }
```

Precisa de controle fino (rewrite de path, websocket, headers)? Passe um **objeto**
— ele segue cru como `ProxyOptions` do Vite, sem nenhuma mágica:

```ts
// vite.config.ts
import { createViteConfig } from "tempest-react-sdk/vite";

export default createViteConfig({
  proxy: {
    "/api": "http://127.0.0.1:8000", // atalho string
    "/ws": {
      target: "ws://127.0.0.1:8000", // objeto cru
      ws: true,
      changeOrigin: true,
    },
  },
});
```

!!! tip "Misture os dois à vontade"
    Cada chave do `proxy` é tratada de forma independente: strings são expandidas,
    objetos passam direto. Use o atalho onde der e o objeto onde precisar.

## O escape hatch: `overrides`

Os defaults cobrem a maioria dos apps, mas nenhum helper antecipa tudo. A opção
`overrides` recebe um `UserConfig` arbitrário do Vite e faz **deep-merge por
último**, depois de tudo o que o helper montou.

```ts
// vite.config.ts
import { createViteConfig } from "tempest-react-sdk/vite";

export default createViteConfig({
  srcDir: "app",
  port: 3000,
  alias: { "~": "/lib" },
  overrides: { build: { target: "es2020" } },
});
```

!!! note "Merge, não substituição"
    Em `overrides`, as chaves `plugins`, `resolve` e `server` são **mescladas** com
    o que o helper já configurou — não sobrescritas. Então um `overrides.server`
    com uma chave nova convive com o `port`/`host` que você passou nas opções de
    primeiro nível, e `overrides.plugins` são acrescentados aos seus. O resto do
    `UserConfig` (`build`, `define`, etc.) entra normalmente.

## Testes com Vitest

Cada componente do SDK importa a própria folha de estilo. No app, quem resolve esse
import é o Vite. Numa suíte Vitest, não: o Vitest entrega ao **Node** todo pacote
ESM que vem de `node_modules`, e o Node não sabe carregar `.css`. Qualquer teste que
importe o SDK cai antes de rodar:

```text
TypeError: Unknown file extension ".css" for …/node_modules/tempest-react-sdk/dist/styles/component/Accordion.css
```

Se o seu `vite.config.ts` é o `createViteConfig`, **não há nada a fazer**: ele já
inclui o `tempestVitest()`, que manda o Vitest transformar o SDK pelo pipeline do
Vite, como o app faz. Fora do Vitest o plugin é inerte — o Vite ignora a chave
`test`.

Com um `vitest.config.ts` próprio, adicione o plugin:

```ts
// vitest.config.ts
import { defineConfig } from "vitest/config";
import { tempestVitest } from "tempest-react-sdk/vite";

export default defineConfig({
  plugins: [tempestVitest()],
  test: { environment: "jsdom" },
});
```

Medido com `tempest-react-sdk@0.70.0` e um teste de uma linha que importa `Button`
(o repro da [#397](https://github.com/mauriciobenjamin700/tempest-react-sdk/issues/397)):

| Vitest | config default                        | com `tempestVitest()` |
| ------ | ------------------------------------- | --------------------- |
| 2.1.9  | ❌ `Unknown file extension ".css"`    | ✅ 1 passed           |
| 3.2.7  | ❌ `Unknown file extension ".css"`    | ✅ 1 passed           |
| 4.1.11 | ❌ `Unknown file extension ".css"`    | ✅ 1 passed           |
| 5.1.1  | ❌ `Unknown file extension ".css"`    | ✅ 1 passed           |

A linha do 5.1.1 foi medida em 20/11/2026 com o tarball da 0.90.0, pelo
`scripts/smoke-vitest.sh`, que desde então roda cada cenário no Vitest 4 **e** no 5.

!!! info "O que o plugin faz por baixo"
    Ele acrescenta `"tempest-react-sdk"` a `test.server.deps.inline`, somando à
    lista que você já tiver. Se a sua config já usa `inline: true` (inline de
    tudo), o plugin não mexe — juntar os dois quebraria o Vitest 4 com
    `ex.test is not a function`.

Na 0.81.0, com o Vitest 4.1.12, o quadro é o mesmo para **todo** arranjo sem o
plugin: `vitest.config.ts` próprio, `vite.config.ts` simples e projeto sem config
nenhuma caem no `.css`. Duas coisas garantem que você descubra antes do teste
vermelho:

- **`npx tempest doctor`** lê a config que o Vitest vai carregar (`vitest.config.*`,
  senão `vite.config.*`) e avisa na seção _Integration_ quando ela não tem
  `tempestVitest()`, `createViteConfig`, `inline: true` nem `"tempest-react-sdk"`
  na lista de `inline` — ou quando não há config nenhuma. Um `vitest.config.ts`
  que faz `mergeConfig` sobre um `vite.config.ts` com `createViteConfig` passa.
- **O smoke do tarball** (`scripts/smoke-vitest.sh`, no `make check`) roda a
  suíte de consumidor **sem** o plugin e exige o erro. Se um dia o SDK importar no
  Vitest sem ajuda, o smoke reprova e esta seção é revista.

## Vite DevTools

O [Vite DevTools](https://devtools.vite.dev/guide/) é um dock no canto da página que
mostra a config resolvida, os plugins e a análise do bundle. Vem desligado. Para ligar,
instale os pacotes (Vite 8.3 ou mais novo):

```bash
npm install -D @vitejs/devtools @vitejs/devtools-vite @vitejs/devtools-rolldown
```

```ts
// vite.config.ts
import { createViteConfig, tempestCsp } from "tempest-react-sdk/vite";

export default createViteConfig({
    devtools: true,
    plugins: [tempestCsp()],
});
```

Projeto novo: `create-tempest-app --devtools` já faz os dois passos
([Scaffold](./scaffold.md#vite-devtools-devtools)).

- **Só no `npm run dev`.** `true` vira `{ apply: "serve" }`; nada entra no build. Um objeto
  vai direto para a opção `devtools` do Vite (`{ apply: "all" }` liga no build também).
- **O dock pede um código de 6 dígitos**, impresso no terminal do `npm run dev`. Ele lê
  arquivos e executa comandos na sua máquina, então o SDK deixa essa autorização ligada.
- **A CSP já está resolvida.** O `tempestCsp()` libera `https://api.iconify.design`, de onde o
  dock baixa os ícones, só no dev e só com o DevTools ligado. A política de produção não muda.
- **Vite mais antigo que 8.3 é erro na config**, em vez de um dock que nunca aparece.

!!! note "`Install @vitejs/devtools-oxc`"
    É o botão do painel **Oxc** dentro do dock. Ele inspeciona o oxlint e o oxfmt; o app do
    scaffold usa ESLint e Prettier, então você pode ignorá-lo. Para escondê-lo:
    `devtools: { builtinDevTools: { integrations: { oxc: false } } }`.

## PWA: o service worker no build de produção

Um app PWA usa dois plugins do mesmo subpath: o `tempestPwaManifest()` emite o
`precache-manifest.json` que o `installPrecache` lê, e o `tempestPwaDevSw()`
compila o seu `src/sw.ts`. Com os dois, o `vite build` entrega o worker junto:

```ts
// vite.config.ts
import { createViteConfig, tempestPwaDevSw, tempestPwaManifest } from "tempest-react-sdk/vite";

export default createViteConfig({
    plugins: [
        tempestPwaManifest({ additionalUrls: ["/icon.svg"] }),
        tempestPwaDevSw({ swSrc: "src/sw.ts", swUrl: "/sw.js" }),
    ],
});
```

O que sai em `dist/`:

| Arquivo                  | Quem emite             | O que é                                                        |
| ------------------------ | ---------------------- | -------------------------------------------------------------- |
| `precache-manifest.json` | `tempestPwaManifest()` | Lista dos assets do build + `version` (hash da lista)          |
| `sw.js`                  | `tempestPwaDevSw()`    | `src/sw.ts` empacotado como worker clássico (IIFE), minificado |

- **Em dev**, o `tempestPwaDevSw()` serve `/sw.js` compilado na hora e um manifesto
  vazio. **No build**, empacota o mesmo `swSrc` com o `build()` do próprio Vite —
  não precisa de `esbuild` instalado nem de um `vite.sw.config.ts` separado.
- O `import.meta.env` do worker enxerga os mesmos `VITE_*` da página (mesmo `mode`,
  `envDir` e `envPrefix` do app).
- A primeira linha do `sw.js` é `/* tempest-precache-version: <version> */`. O
  navegador só reinstala um service worker quando os bytes do `sw.js` mudam; sem
  isso, um deploy que mexe no app mas não no `sw.ts` deixaria o precache antigo
  servindo a versão anterior offline.

### O build falha em vez de entregar um PWA quebrado

Até a 0.82.0 o `tempestPwaDevSw()` só rodava em dev, e um app com os dois plugins
terminava o `vite build` com código 0 **sem** `dist/sw.js` (#573): em produção o
registro dava 404, `navigator.serviceWorker.ready` nunca resolvia e push, update e
offline travavam sem mensagem. Agora três erros derrubam o build, com a correção
na mensagem:

| Situação                                                                             | Mensagem começa com                                    |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| `precache-manifest.json` emitido e nenhum arquivo em `/sw.js` (ou no `swUrl`)         | `[tempest-pwa-manifest] the build emitted …`           |
| `swSrc` não existe ou não compila                                                    | `[tempest-pwa-dev-sw] could not bundle …`              |
| Item de `additionalUrls` que não está em `public/` nem no bundle                     | `[tempest-pwa-manifest] additionalUrls lists …`        |

O terceiro pega a armadilha vizinha: um `manifest.webmanifest` linkado do
`index.html` mas guardado fora de `public/` sai com hash em
`assets/manifest-*.webmanifest` (e já entra no precache sozinho). Listar
`/manifest.webmanifest` em `additionalUrls` fazia o precache guardar o `index.html`
do fallback da SPA no lugar dele. URLs absolutas `http(s):` não são conferidas.

!!! note "Worker empacotado por outro passo"
    Se um segundo `vite build --config vite.sw.config.ts` (ou o `vite-plugin-pwa`)
    gera o `sw.js` **depois** deste build, diga isso explicitamente: use
    `tempestPwaDevSw({ build: false })` (continua servindo em dev) ou, sem o plugin
    de dev, `tempestPwaManifest({ serviceWorker: false })`. Com o `tempestPwaDevSw()`
    no build padrão, o `build:sw` separado fica redundante e pode sair do
    `package.json`.

| Opção                                  | Default                                      | O que faz                                                         |
| -------------------------------------- | -------------------------------------------- | ----------------------------------------------------------------- |
| `tempestPwaDevSw({ build })`           | `true`                                       | Empacota `swSrc` no build de produção em `swUrl`                  |
| `tempestPwaManifest({ serviceWorker })` | `swUrl` do `tempestPwaDevSw`, senão `/sw.js` | URL do worker exigido no build; `false` desliga a conferência     |

## Modelos ONNX no navegador: `tempestOrtAssets`

O ONNX Runtime Web (`/speech`, `/tabular`, `/vision`) **não embute** os `.wasm`, nem nos builds `.bundle`. Num app empacotado, a sessão falha com `Aborted(both async and sync fetching of the wasm failed)`, sem dizer qual arquivo faltou. O plugin serve os binários do `onnxruntime-web` que o app instalou, da sua própria origem:

```ts
import { createViteConfig, tempestOrtAssets } from "tempest-react-sdk/vite";

export default createViteConfig({
    plugins: [tempestOrtAssets({ crossOriginIsolation: true })],
});
```

Com `defineConfig` do Vite, o plugin entra do mesmo jeito em `plugins`.

- **`vite dev`:** responde `/ort/<arquivo>` direto de `node_modules/onnxruntime-web/dist/`.
- **Build:** emite os mesmos quatro arquivos (`ort-wasm-simd-threaded[.jsep].{wasm,mjs}`) em `dist/ort/`.
- **Workers como módulo ES** (`worker.format: "es"`), a menos que o app já tenha escolhido. O default do Vite, IIFE, não faz code-splitting, e o worker de um modelo sempre tem o `import("onnxruntime-web")` sob demanda: sem isso, o build quebra com `Invalid value "iife" for option "worker.format"`.
- **`crossOriginIsolation: true`** (default `false`): manda `Cross-Origin-Opener-Policy: same-origin` e `Cross-Origin-Embedder-Policy: credentialless` no `vite dev` e no `vite preview`. A página fica `crossOriginIsolated` e o WASM roda em várias threads, 2,3× mais rápido no whisper-base. `credentialless` mantém carregando imagem e fonte de outra origem (sem cookies), que o `require-corp` bloquearia. Em produção, quem manda os headers é o seu servidor; veja [Threads](speech.md#threads-isolamento-cross-origin).
- **Sem o pacote instalado:** falha no boot dizendo o que instalar. Numa versão que não traga um dos arquivos, falha nomeando o arquivo.

!!! warning "Em produção, o servidor precisa servir `.mjs` como JavaScript"
    O ONNX Runtime carrega `ort-wasm-simd-threaded.jsep.mjs` como módulo, e o `mime.types` padrão do **nginx** não conhece `.mjs`: o arquivo sai como `application/octet-stream`, o navegador recusa (`Failed to fetch dynamically imported module`) e o modelo não carrega. Achado servindo um app real pelo nginx. Adicione um `location ~* \.mjs$ { types { } default_type application/javascript; }`, ou `application/javascript mjs;` ao seu `mime.types`.

Aponte o runtime para o mesmo caminho, uma vez no boot: `configureOrtAssets("/ort/")` (ou `ortAssetsUrl: "/ort/"` em cada modelo). Os arquivos (~25 MB) **não** entram no precache do PWA, para não pesar na instalação de quem nunca usa o modelo. Para inferência offline desde o primeiro uso, passe `ortAssetUrls("/ort/")` em `additionalUrls` do `tempestPwaManifest`.

## Modelos como pacote npm: `tempestModelAssets`

Os modelos do `/speech` têm dezenas de MB. Copiar à mão para `public/models/`, ou baixar do Hugging Face num script de build, deixa todo build de imagem dependendo de um terceiro no ar. Um **pacote de modelo** traz os arquivos numa pasta `model/`, numa revisão fixa e com SHA-256 conferido na publicação, e o plugin serve essa pasta da origem do app:

```ts
import { createViteConfig, tempestModelAssets, tempestOrtAssets } from "tempest-react-sdk/vite";

export default createViteConfig({
    plugins: [tempestOrtAssets(), tempestModelAssets({ from: "tempest-whisper-base" })],
});
```

- **`from`:** o pacote, instalado no app (`npm install tempest-whisper-base`). Hoje existe o `tempest-whisper-base`, o modelo do [`/speech`](speech.md#1-sirva-o-modelo).
- **`path`:** onde servir. Default `/models/<pacote sem tempest->/`, ou seja, `/models/whisper-base/`, o mesmo `baseUrl` dos exemplos do `loadWhisper`.
- **`vite dev`:** responde só os arquivos que o pacote traz; qualquer outro caminho segue para o próximo middleware.
- **Build:** emite os mesmos arquivos em `dist/models/whisper-base/`.
- **Sem o pacote instalado:** falha no boot dizendo o que instalar. Pacote sem a pasta `model/` também falha no boot.

Os arquivos **não** entram no precache do PWA, pelo mesmo motivo do runtime: quem nunca usa o modelo não paga o download. No nginx, sirva `/models/` sem o fallback da SPA (`try_files $uri =404;`): arquivo que falta precisa ser `404`, não o `index.html` no lugar do JSON.

## Referência das opções

Todas as opções são opcionais.

| Opção       | Tipo                               | Default       | O que faz                                                                          |
| ----------- | ---------------------------------- | ------------- | ---------------------------------------------------------------------------------- |
| `srcDir`    | `string`                           | `"src"`       | Diretório aliasado pra `@`, resolvido contra `process.cwd()`.                      |
| `port`      | `number`                           | `5173`        | Porta do dev server.                                                               |
| `host`      | `string \| boolean`                | `"127.0.0.1"` | Host do dev server.                                                                |
| `open`      | `boolean`                          | `false`       | Abre o navegador ao iniciar o dev.                                                 |
| `proxy`     | `Record<string, string \| object>` | —             | Proxy do dev. Strings viram `{ target, changeOrigin: true }`; objetos passam crus. |
| `alias`     | `Record<string, string>`           | —             | Aliases extras mesclados por cima do `@` default.                                  |
| `plugins`   | `unknown[]`                        | —             | Plugins Vite acrescentados depois do plugin React.                                 |
| `overrides` | `Record<string, unknown>`          | —             | `UserConfig` arbitrário com deep-merge por último.                                 |


!!! tip "Content-Security-Policy"
    O `tempestCsp()` mora no mesmo subpath e deriva o `connect-src` das variáveis
    `VITE_*` que o app lê em runtime. Veja [Content-Security-Policy](csp.md).

!!! tip "Tema sem flash"
    O `tempestThemeInit()` também mora aqui: injeta o `themeInitScript()` no topo do
    `<head>`, e o `tempestCsp()` o libera pelo hash. Veja
    [No-flash](theme.md#no-flash-evitar-o-flash-do-tema-errado).

## Recap

- Importe `createViteConfig` de **`tempest-react-sdk/vite`** — subpath dedicado de
  Node, separado do barrel do navegador.
- Chame e atribua: `export default createViteConfig({ ... })`. Sem opções, você já
  ganha o plugin React, o alias `@` → `src` e o dev server em `127.0.0.1:5173`.
- Declare **também** o alias `@` no `tsconfig.json` (`"paths": { "@/*": ["./src/*"] }`)
  — Vite e TS resolvem caminhos de forma independente.
- No `proxy`, strings são atalho (`{ target, changeOrigin: true }`); objetos passam
  crus como `ProxyOptions`.
- Numa suíte Vitest, o `tempestVitest()` (já incluso) faz o SDK importar sem
  `Unknown file extension ".css"`; com `vitest.config.ts` próprio, adicione-o.
- `overrides` é o escape hatch: deep-merge por último, mesclando `plugins`/`resolve`/`server`
  em vez de substituí-los.
- `devtools: true` liga o Vite DevTools só no dev (Vite 8.3+, pacotes à parte).
- PWA: `tempestPwaManifest()` + `tempestPwaDevSw()` entregam `dist/sw.js` no `vite build`, e o
  build falha quando o manifesto sai sem worker ou `additionalUrls` aponta para o nada.
