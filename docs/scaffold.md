# Scaffold — `create-tempest-app`

`create-tempest-app` é a CLI oficial de scaffolding da Tempest. Com **um comando** você cria um app React 19 + Vite + TypeScript já pré-cabeado com o `tempest-react-sdk`: providers, roteamento, store de autenticação e cliente HTTP saem prontos pra rodar. A CLI **não é um pacote separado** — ela vem **dentro do próprio `tempest-react-sdk`** como o `bin` do pacote (`create-tempest-app`), junto com um `template/` embutido no tarball.

```json
"bin": { "create-tempest-app": "./bin/create-tempest-app.mjs" }
```

Esta página é um tutorial: vamos do comando vazio até o app rodando no navegador, e depois passeamos por cada arquivo gerado pra entender qual recurso do SDK ele demonstra. 🚀

!!! info "Versionada junto com o SDK"
    Como a CLI mora dentro do `tempest-react-sdk`, ela é **versionada junto com o SDK**. Fixar uma versão é fixar a versão do SDK: `npx -p tempest-react-sdk@0.5.1 create-tempest-app …`. E o app gerado já nasce com a dependência `tempest-react-sdk` **carimbada na mesma versão** que o produziu — nada de número hardcoded que desatualiza.

## Crie seu primeiro app

O caminho **recomendado** é criar a pasta você mesmo e scaffoldar dentro dela com `.`:

```bash
mkdir my-app
cd my-app
npx -p tempest-react-sdk create-tempest-app .
npm install
cp .env.example .env
npm run dev            # http://127.0.0.1:5173
```

Abra **<http://127.0.0.1:5173>** — o app já está no ar com providers, rotas e store funcionando.

### O que cada pedaço do comando faz

| Pedaço                 | O que faz                                                                                                                    |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `npx`                  | Baixa e executa um binário **sem instalar nada global** — descarta o download depois.                                         |
| `-p tempest-react-sdk` | Diz **de qual pacote** vem o binário. Necessário porque a CLI mora dentro do SDK, com nome diferente do nome do pacote.        |
| `create-tempest-app`   | O nome do `bin` dentro daquele pacote — é o que roda de fato.                                                                 |
| `.`                    | O **destino**: o diretório atual (modo recomendado). Um nome no lugar do `.` cria a pasta e exige que ela esteja vazia.        |

!!! tip "Prefira `.` a `create-tempest-app my-app`"
    As duas formas funcionam, mas `.` é melhor no dia a dia:

    - **Você controla a pasta e o nome** — o `name` do `package.json` sai do nome do diretório atual, sem risco de acabar com `my-app/my-app` por já estar dentro da pasta.
    - **Convive com o que já existe** — `git init`, `README.md`, `LICENSE` e afins são **preservados** (a CLI lista o que pulou). O modo com nome **aborta** se a pasta não estiver vazia.
    - **Um comando só** pra pasta nova e pra projeto existente.

!!! info "Rodar sem argumento = `.`"
    `npx -p tempest-react-sdk create-tempest-app` (sem nada depois) faz exatamente o mesmo que passar `.`: scaffold no diretório atual. A CLI **não** pergunta nome de projeto.

!!! warning "`npm create tempest-app` não funciona"
    Não existe pacote `create-tempest-app` publicado no npm — a CLI é o `bin` do `tempest-react-sdk`, então `npm create tempest-app` falha com 404. Use `npx -p tempest-react-sdk create-tempest-app .`; dentro de um projeto que já tem o SDK instalado, o `-p` é dispensável.

!!! warning "No modo com nome, a pasta precisa estar vazia"
    Em `create-tempest-app my-app`, o diretório alvo **não pode existir** ou precisa estar **vazio** — isso evita sobrescrever um projeto seu por acidente. Se a pasta já tem arquivos, a CLI sugere usar `.` para **mesclar** no diretório atual em vez de abortar (veja a próxima seção). Um `my-app` que é **link simbólico** também é recusado, mesmo apontando para pasta vazia: o projeto seria criado onde o link aponta, não onde você o nomeou.

### Os dois modos, lado a lado

| Você digita                 | Destino           | Se a pasta tem arquivos                         | Nome do projeto     |
| --------------------------- | ----------------- | ----------------------------------------------- | ------------------- |
| `create-tempest-app .`      | diretório atual   | **preserva** os seus e reporta o que foi pulado | nome da pasta atual |
| `create-tempest-app` (só)   | diretório atual   | idem                                             | nome da pasta atual |
| `create-tempest-app my-app` | `./my-app`        | **aborta** se existir e não estiver vazia        | `my-app`            |

## Scaffold dentro de um projeto existente

Se você já tem um projeto que depende do SDK, dá pra gerar o `src/` + configs **no diretório atual**, sem criar uma pasta nova:

```bash
npm install tempest-react-sdk
npx create-tempest-app .
```

Aqui o `npx create-tempest-app` resolve o `bin` a partir do `tempest-react-sdk` que você acabou de instalar — não precisa do `-p`. Rodar **sem argumento** se comporta igual a `.`.

Nesse modo "diretório atual":

- **Arquivos existentes são preservados** — a CLI pula cada um que já existe e **reporta** o que foi pulado, sem sobrescrever nada seu.
- **Symlink no destino nunca é atravessado** — um `src -> ../outro-lugar` (comum em monorepo ou repositório clonado) é pulado e reportado inteiro, assim como um `package.json` que seja link: a CLI não escreve fora da pasta do projeto.
- Um `package.json` existente tem os scripts e deps da Tempest **mesclados**: seu `name`/`version` e os `scripts`/`dependencies` que já estavam lá são mantidos, e o `tempest-react-sdk` é fixado na **própria versão do SDK** que está rodando o scaffold. Os `overrides` do template entram junto (um override que você já declara para o mesmo pacote vence): são eles que mantêm o `npm audit` limpo enquanto uma dependência de ferramenta ainda não publicou a correção.
- As **`devDependencies` vão no sentido contrário: a faixa do template vence** a sua. O `eslint.config.js`, o `.prettierrc.json` e o `tsconfig.json` gerados são escritos para a toolchain que o template declara (ESLint 10 flat config, o piso do `typescript-eslint` que limpa o `npm audit`, TypeScript `~6.0`); manter uma faixa mais velha deixaria o `npm run lint` e o `npm audit` reprovando num app que passa nos dois quando nasce do zero. A CLI **lista cada faixa substituída**, com o antes e o depois:

    ```text
    Replaced 2 devDependency range(s) with the template's:
      · eslint: ^9.0.0 → ^10.15.0
      · typescript: ^5.4.0 → ~6.0.3
    ```

    Se você precisa da sua versão, devolva a faixa no `package.json` depois do scaffold — e ajuste a config gerada para ela.

!!! info "O `.env`"
    O `.env.example` declara `VITE_API_URL`, a base usada pelo cliente HTTP em `src/lib/api.ts`. Copie pra `.env` e ajuste pra apontar pro seu backend.

### Scripts disponíveis

O `package.json` gerado vem com estes scripts:

| Script              | O que faz                                                 |
| ------------------- | --------------------------------------------------------- |
| `npm run dev`       | `vite` — dev server em `127.0.0.1:5173`                   |
| `npm run build`     | `tsc --noEmit && vite build` — checa tipos e empacota     |
| `npm run preview`   | `vite preview` — serve o build de produção                |
| `npm run typecheck` | `tsc --noEmit` — só checagem de tipos                     |
| `npm run lint`      | `eslint .` — ESLint 10 flat config (react-hooks + refresh, imports ordenados) |
| `npm run lint:fix`  | `eslint . --fix` — autocorrige o que dá                   |
| `npm run format`    | `prettier --write .` — formata com o `.prettierrc.json` gerado (4 espaços; 2 em `.md`/`.json`) |
| `npm run format:check` | `prettier --check .` — só confere a formatação         |

O app nasce **verde** nas próprias ferramentas: `npm run lint` e `npm run format:check` passam sem nenhum ajuste, com e sem `--pwa`. O `test/scaffold-lint.test.ts` do SDK roda os dois sobre um scaffold novo a cada `make check`.

### Dependências que o app importa direto

Além dos peers (`react`, `react-dom`, `react-router`), o `package.json` gerado declara `@tanstack/react-query`, `lucide-react`, `react-hook-form` e `zod`. Todos já vêm com o SDK, mas a documentação importa deles no código do app (`useQuery`, `import { Save } from "lucide-react"`, `useForm`, `z.object`), e importar o que não se declara só funciona por acaso: no npm e no yarn resolve pela cópia que o SDK deixa na raiz do `node_modules`; no **pnpm**, que só expõe o que o app declara, o `tsc` reprova com `Cannot find module`. A faixa declarada é **a mesma do SDK**, então qualquer gerenciador instala uma cópia só — o que importa para `@tanstack/react-query` e `react-hook-form`, que carregam contexto React. Ao atualizar o SDK, rode `npx tempest doctor`: ele avisa quando uma faixa do app ficou para trás e o npm aninhou uma segunda cópia.

Para o `lucide-react`, a faixa igual à do SDK é também o que mantém uma cópia só das tabelas de ícone — veja [Ícones](icons.md#lucide-react-uma-copia-so-na-faixa-do-sdk).

## Tour pelo que foi gerado

O projeto gerado é enxuto de propósito: cada arquivo existe pra **demonstrar um recurso do SDK** que você vai reaproveitar. Esta é a estrutura completa:

```text
my-app/
├── index.html
├── package.json          # deps: react, react-dom, tempest-react-sdk; devDeps: vite, @vitejs/plugin-react, typescript, @types/*
├── tsconfig.json         # alias @ -> ./src em "paths"
├── vite.config.ts        # createViteConfig({ plugins: [tempestStyles({ reset: "global" }), tempestThemeInit(), tempestCsp()] })
├── .env.example          # VITE_API_URL
├── .gitignore
└── src/
    ├── main.tsx          # createRoot + "tempest-react-sdk/styles/auto.css" + <App/>
    ├── App.tsx           # <AppProviders> envolvendo <AppRouter routes fallback/>
    ├── routes.tsx        # defineRoutes([...]) com index, login e dashboard lazy + protegido
    ├── layouts/RootLayout.tsx   # nav (Link) + <Outlet/>, lê useAuth.use.isAuthenticated()
    ├── pages/Home.tsx
    ├── pages/Login.tsx          # fakeia uma sessão via useAuth.use.setSession() e navigate("/dashboard")
    ├── pages/Dashboard.tsx      # export default (lazy), rota protegida
    ├── stores/auth.ts           # createSelectors(createAuthStore<User>({ name: "app-auth" })) + configureApiAuth(...)
    └── lib/api.ts               # createApiClient + configureApiAuth({ getToken, onUnauthorized }) + createQueryKeys("app", { me })
```

### Cada arquivo → o recurso do SDK que ele mostra

| Arquivo              | Recurso do SDK demonstrado                                   |
| -------------------- | ------------------------------------------------------------ |
| `vite.config.ts`     | `createViteConfig` — config Vite pronta pro SDK              |
| `src/App.tsx`        | `AppProviders` + `AppRouter` — providers e roteamento        |
| `src/routes.tsx`     | `defineRoutes` com rota `lazy` + guard de autenticação       |
| `src/stores/auth.ts` | `createAuthStore` + `createSelectors` — store de auth tipada |
| `src/lib/api.ts`     | `createApiClient` + `createQueryKeys` — cliente HTTP + cache |

Vamos olhar os três mais importantes.

#### `vite.config.ts` → `createViteConfig`

```ts
import { createViteConfig, tempestCsp, tempestThemeInit } from "tempest-react-sdk/vite";

export default createViteConfig({
    plugins: [tempestThemeInit(), tempestCsp()],
});
```

Uma chamada. O `createViteConfig` já liga o plugin de React, o alias `@ -> ./src` e os defaults que o SDK espera. Veja a página [Vite Config](./vite-config.md) pra customizar. O `tempestCsp()` escreve a Content-Security-Policy no `index.html`, no dev e no build, com o `connect-src` tirado das URLs `VITE_*` do `.env` — por isso o `cp .env.example .env` do primeiro passo importa. Veja [Content-Security-Policy](./csp.md). O `tempestThemeInit()` põe o script anti-flash do tema no `<head>`, então quem escolheu o escuro não vê um quadro claro ao carregar. Veja [No-flash](./theme.md#no-flash-evitar-o-flash-do-tema-errado).

#### `src/App.tsx` → `AppProviders` + `AppRouter`

```tsx
import { AppProviders, AppRouter } from "tempest-react-sdk";
import { routes } from "@/routes";

export function App() {
  return (
    <AppProviders errorBoundary={{ fallback: <p>Something went wrong.</p> }}>
      <AppRouter routes={routes} fallback={<p>Loading…</p>} />
    </AppProviders>
  );
}
```

`AppProviders` monta numa tacada só o React Query, o error boundary, o tema e o roteador. `AppRouter` consome o array de rotas e renderiza o `fallback` enquanto rotas `lazy` carregam. Detalhes em [App Providers](./app-providers.md).

#### `src/stores/auth.ts` → `createAuthStore` + `createSelectors`

```ts
import { createAuthStore, createSelectors } from "tempest-react-sdk";
import { configureApiAuth } from "@/lib/api";

export interface User {
  id: string;
  name: string;
  email: string;
}

export const useAuth = createSelectors(createAuthStore<User>({ name: "app-auth" }));

configureApiAuth({
  getToken: () => useAuth.getState().token,
  onUnauthorized: () => useAuth.getState().logout(),
});
```

`createAuthStore<User>` cria uma store Zustand de autenticação persistida (`name: "app-auth"` é a chave de storage). `createSelectors` te dá acesso atômico via `useAuth.use.<campo>()` — é assim que `RootLayout.tsx` lê `useAuth.use.isAuthenticated()` e `Login.tsx` chama `useAuth.use.setSession()`. Mais padrões em [State](./state.md).

O `configureApiAuth` no fim liga a store ao cliente HTTP: o `lib/api.ts` não importa nada de auth, então um projeto sem login apaga `stores/auth.ts` e o cliente segue funcionando sem token.

!!! note "O resto se explica sozinho"
    `routes.tsx` usa `defineRoutes([...])` com uma rota index, uma de login e um `dashboard` que é ao mesmo tempo **lazy** e **protegido** por guard. `lib/api.ts` instancia `createApiClient` lendo o token pelo que o `configureApiAuth` registrou e exporta `queryKeys = createQueryKeys("app", { me })` pra você organizar as chaves de cache.

## Modo PWA (`--pwa`)

Quer que o app já nasça **instalável** (ícone na home screen), capaz de **emitir notificações web push** e **funcionar offline** (app shell + cache)? Responda `y` quando a CLI perguntar:

```text
Is this app a PWA (installable, offline cache, web push)? (y/N)
```

A resposta padrão é **não** (Enter mantém o app base). Para não ser perguntado —
num script, num CI ou porque você já sabe — passe a resposta como flag:

```bash
npx -p tempest-react-sdk create-tempest-app . --pwa      # PWA, sem perguntar
npx -p tempest-react-sdk create-tempest-app . --no-pwa   # app base, sem perguntar
```

Fora de um terminal interativo (stdin ou stdout que não é TTY) a CLI **não
pergunta**: sem flag, sai o app base, como antes da pergunta existir. `--pwa` e
`--no-pwa` juntos são recusados.

A escolha funciona nos dois modos (pasta nova **e** `.`/merge). Ela **sobrepõe** o template PWA por cima do base: tudo do app normal continua igual, mais alguns arquivos novos e alguns sobrescritos.

!!! info "Sem `vite-plugin-pwa`, sem Workbox"
    Instalação, push **e** o cache offline são montados com os próprios helpers do SDK (`tempest-react-sdk/sw` + `tempest-react-sdk/vite`) e empacotados por um build dedicado. Nada de dependência extra de PWA — o app PWA usa exatamente as mesmas deps do app base. (Comparação completa vs `vite-plugin-pwa` mais abaixo.)

### O que a flag adiciona

```text
my-app/
├── index.html                  # (sobrescrito) link do manifest + theme-color + metas apple
├── vite.config.ts              # (sobrescrito) createViteConfig + tempestPwaIcons + Manifest + DevSw + Csp
├── vite.sw.config.ts           # build dedicado que empacota src/sw.ts -> dist/sw.js
├── public/
│   ├── manifest.webmanifest    # metadados de instalação (aponta pros PNGs gerados)
│   └── icon.svg                # ícone-fonte (troque pelo seu — os PNGs saem daqui)
└── src/
    ├── sw.ts                   # service worker: push + notificationclick + skip-waiting + cache
    ├── sw-sync-scope.ts        # o que o background sync enfileira (e o que fica com a página)
    ├── main.tsx                # (sobrescrito) registra /sw.js em dev e produção
    ├── vite-env.d.ts           # (sobrescrito) tipa VITE_VAPID_PUBLIC_KEY
    └── pages/Dashboard.tsx     # (sobrescrito) botão Instalar + toggle de notificações
```

O `package.json` também é ajustado: o script `build` passa a empacotar o SW (`tsc --noEmit && vite build && npm run build:sw`) e ganha um `build:sw`; `sharp` entra como `devDependency` (gera os ícones). O build emite `dist/precache-manifest.json` (lista de assets pro cache offline) via `tempestPwaManifest()` e o set de ícones PNG (`dist/icons/*.png` + `apple-touch-icon.png`) via `tempestPwaIcons()`.

!!! warning "Em merge, seus arquivos são preservados"
    No modo `.` (mesclar em projeto existente), a CLI **nunca sobrescreve um arquivo seu** — só os que ela mesma acabou de gerar. Se você já tinha um `index.html`, ele é pulado e reportado, e a parte PWA dele fica por sua conta.

### As cinco peças

#### 1. Instalação → `useBeforeInstallPrompt`

O `index.html` linka o `manifest.webmanifest`, e o `Dashboard.tsx` mostra um botão **Instalar** só quando o navegador oferece o prompt:

```tsx
const install = useBeforeInstallPrompt();
// ...
{
  install.installable && <Button onClick={() => void install.prompt()}>Install app</Button>;
}
```

#### 2. Service worker → `tempest-react-sdk/sw`

O `src/sw.ts` é só cola em cima dos helpers do SDK:

```ts
/// <reference lib="webworker" />
import {
  installNotificationClickHandler,
  installPushHandler,
  installSkipWaitingListener,
} from "tempest-react-sdk/sw";

installPushHandler({ defaultTitle: "Notificação", defaultIcon: "/icon.svg" });
installNotificationClickHandler();
installSkipWaitingListener();
```

O `vite.sw.config.ts` empacota esse arquivo (e os helpers que ele importa) num **service worker clássico** em `dist/sw.js`, e o `main.tsx` registra ele via `registerServiceWorker`. Em **dev**, o plugin `tempestPwaDevSw()` compila o `sw.ts` na hora e serve em `/sw.js` — então push e cache funcionam também no `npm run dev` (sem ele, o SW só existiria no build). A compilação passa por **um** contexto incremental do esbuild, criado na primeira requisição: o browser rebusca o script do worker a cada navegação e nas checagens de update dele, então bundle a frio por requisição seria bundle a frio o dia inteiro. Veja os detalhes dos helpers em [Web Push](./push.md).

#### 3. Web push → `usePushSubscription`

O `Dashboard.tsx` liga o toggle de notificações ao hook, lendo a chave VAPID do `.env`:

```tsx
const push = usePushSubscription({
  vapidPublicKey: import.meta.env.VITE_VAPID_PUBLIC_KEY ?? "",
  onSubscribe: async (subscription) => {
    // mande a subscription pro seu backend entregar os pushes
    await api.post("/webpush/subscribe", { body: subscription });
  },
  onUnsubscribe: async () => {
    await api.delete("/webpush/my");
  },
});
```

#### 4. Offline → `installPrecache` + `installRuntimeCache`

O `vite.config.ts` adiciona o plugin `tempestPwaManifest()`, que emite um `dist/precache-manifest.json` com todos os assets do build (o equivalente sem-dependência ao `__WB_MANIFEST` do Workbox). No `sw.ts`, dois helpers consomem isso:

```ts
import { installPrecache, installRuntimeCache } from "tempest-react-sdk/sw";

// Rotas específicas PRIMEIRO (ganham do catch-all do precache):
installRuntimeCache([
  {
    match: (url) => url.pathname.startsWith("/api/"),
    strategy: "network-first", // ou "cache-first" / "stale-while-revalidate"
    cacheName: "tempest-api",
    networkTimeoutSeconds: 5,
    maxEntries: 50,
    maxAgeSeconds: 60 * 5,
  },
]);

// App shell por último — abre offline:
installPrecache({ navigateFallback: "/index.html", navigateFallbackDenylist: [/^\/api\//] });
```

- **`installPrecache`** cacheia o app shell no `install`, serve assets cache-first, e devolve o `navigateFallback` (SPA) quando a navegação acontece offline. Versiona o cache pelo `version` do manifest e limpa versões antigas no `activate`.
- **`installRuntimeCache`** aplica estratégias por rota (cache-first / network-first / stale-while-revalidate) com `maxEntries` e `maxAgeSeconds`.

#### 5. Ícones → `tempestPwaIcons`

O `vite.config.ts` adiciona o plugin `tempestPwaIcons({ source: "public/icon.svg" })`, que no build rasteriza **um único SVG-fonte** no set completo de ícones — o equivalente sem-dependência ao `@vite-pwa/assets-generator`:

```ts
import { tempestPwaIcons } from "tempest-react-sdk/vite";

tempestPwaIcons({ source: "public/icon.svg" });
// emite: dist/icons/icon-192.png, icon-512.png, maskable-512.png, dist/apple-touch-icon.png
```

A rasterização usa **`sharp`** (já incluído como `devDependency` do template). O `manifest.webmanifest` aponta pros PNGs gerados, e o `tempestPwaManifest()` os inclui no precache automaticamente. Trocar o ícone do app = trocar o `public/icon.svg`.

!!! note "`sharp` é opcional"
    O plugin importa `sharp` de forma preguiçosa: se ele não estiver instalado, o build **não falha** — só emite um aviso e pula a geração. O template já traz `sharp` como devDep, então funciona out-of-the-box.

!!! danger "Push e offline só valem num build de produção"
    A geração de ícones acontece **em tempo de build**, e o app shell só é precacheado depois de `npm run build`. No `npm run dev` o `tempestPwaDevSw()` serve o SW (push + runtime cache funcionam), mas o precache offline e os PNGs só existem no build. Pra testar instalação + offline completos, rode `npm run build && npm run preview` (e no DevTools › Network marque **Offline** pra ver o app shell servir).

### `--pwa` vs `vite-plugin-pwa`

O `--pwa` agora cobre o mesmo terreno do `vite-plugin-pwa` para o caso comum, sem dependência de runtime nova:

| Recurso                             | `vite-plugin-pwa` (Workbox) | `--pwa` (SDK)                               |
| ----------------------------------- | --------------------------- | ------------------------------------------- |
| Manifest + instalável               | ✅                          | ✅                                          |
| Install prompt                      | manual                      | ✅ `useBeforeInstallPrompt`                 |
| Web push + `notificationclick`      | você escreve                | ✅ helpers do SDK                           |
| Update flow (skip-waiting)          | ✅                          | ✅ `registerServiceWorker`                  |
| Precache do app shell               | ✅ (`__WB_MANIFEST`)        | ✅ `tempestPwaManifest` + `installPrecache` |
| Runtime caching (cache/network/SWR) | ✅                          | ✅ `installRuntimeCache`                    |
| `navigateFallback` (SPA offline)    | ✅                          | ✅                                          |
| Limpeza de caches antigos           | ✅                          | ✅ (versão no `activate`)                   |
| Geração automática de ícones        | ✅ (sharp)                  | ✅ `tempestPwaIcons` (sharp, opcional)      |
| SW em dev                           | ✅ (`devOptions`)           | ✅ `tempestPwaDevSw` (esbuild)              |
| Background Sync                      | ✅ (`BackgroundSyncPlugin`) | ✅ `installBackgroundSync`                  |
| Range requests (mídia)              | ✅ (`RangeRequestsPlugin`)  | ✅ `installRuntimeCache({ rangeRequests })` |
| Splash screens (Apple)              | ✅ (assets generator)       | ✅ `tempestPwaIcons({ appleSplash })`       |

Cobertura total do caso comum. Pra extremos muito específicos (range requests parciais de precache, estratégias Workbox exóticas), `vite-plugin-pwa` ainda existe e pode ser passado via `plugins: [...]` no `createViteConfig`.

### Recursos avançados

#### Background Sync — mutações offline que reenviam sozinhas

`installBackgroundSync` enfileira POST/PUT/PATCH/DELETE que falham offline (IndexedDB) e os **reenvia quando a conexão volta** — via Background Sync API onde existe, e oportunisticamente (no próximo request) onde não:

```ts
import { installBackgroundSync } from "tempest-react-sdk/sw";

installBackgroundSync({
  match: (url) => url.origin === self.location.origin && url.pathname.startsWith("/api/"),
});
```

O fetch original ainda **rejeita** no momento (seu app mostra estado offline), mas a requisição é replayada depois. `maxRetentionMinutes` descarta entradas velhas; respostas 4xx são dropadas (erro do cliente não se conserta sozinho).

!!! warning "Uma fila por mutação: o scaffold deixa para a página o que ela já reenvia"
    O worker não sabe o que a página faz depois da rejeição. Se a página também reenvia, a mesma mutação sai das **duas** filas: a outbox (`createOfflineSync`) manda a versão mais nova do registro quando a rede volta, e o worker reenvia depois, na ordem dele, cada tentativa feita offline — inclusive versões que a outbox já superou, passando por cima da política de conflito dela. Por isso o `--pwa` não usa o `match` acima: o `src/sw.ts` gerado chama `queuesInTheWorker` (`src/sw-sync-scope.ts`), que só enfileira o `/api/` da própria origem e **nunca**:

    - requisição **tus** (cabeçalho `Tus-Resumable`, que o `createResumableUpload` manda em todas): o cliente de upload já retoma sozinho, relendo o offset com `HEAD`; o `PATCH` guardado pelo worker volta com o `Upload-Offset` de quando falhou e com o chunk inteiro (5 MiB por padrão) salvo no IndexedDB a cada tentativa;
    - um prefixo de `RETRIED_BY_THE_PAGE`, que nasce vazio. **Quando o app ganhar uma outbox, acrescente ali o prefixo que ela entrega** (`"/api/visitas/"`).

#### Range requests — seek de áudio/vídeo offline

Marque uma rota com `rangeRequests: true` pra servir `206 Partial Content` fatiando o recurso cacheado — sem isso, mídia não dá seek offline:

```ts
installRuntimeCache([
  {
    match: (url) => /\.(mp3|mp4|webm)$/.test(url.pathname),
    strategy: "cache-first",
    cacheName: "tempest-media",
    rangeRequests: true,
  },
]);
```

O helper `createPartialResponse(request, response)` também é exportado pra uso manual.

#### Splash screens (Apple) — telas de abertura no iOS

`tempestPwaIcons({ appleSplash: true })` gera as launch images por device (iPhone/iPad, portrait) e injeta os `<link rel="apple-touch-startup-image" media=...>` no `index.html`. Passe um array pra customizar os tamanhos:

```ts
tempestPwaIcons({
  source: "public/icon.svg",
  appleSplash: [{ width: 390, height: 844, ratio: 3 }],
});
```

### Recap do modo PWA

`--pwa` te entrega manifest + service worker + push + **cache offline** + **ícones gerados** + **SW em dev** + **background sync** + **range requests** + **splash screens**, já cabeados sobre o mesmo app base, usando `tempest-react-sdk/sw` (`installPushHandler`, `installPrecache`, `installRuntimeCache`, `installBackgroundSync`, `createPartialResponse`), `tempest-react-sdk/vite` (`tempestPwaManifest`, `tempestPwaIcons`, `tempestPwaDevSw`), `usePushSubscription` e `useBeforeInstallPrompt` — sem `vite-plugin-pwa`. Gere o VAPID no backend, preencha `VITE_VAPID_PUBLIC_KEY` no `.env`, troque o `public/icon.svg`, e teste com `npm run build && npm run preview`. 🚀

## Vite DevTools (`--devtools`)

A CLI também pergunta se você quer o Vite DevTools, o dock de inspeção que roda só no
`npm run dev`:

```text
Add Vite DevTools (dev-only dock: Vite config, plugins, bundle analysis)? (y/N)
```

A resposta padrão é **não**. As flags e a regra fora do terminal são as mesmas do PWA, e as
duas opções combinam:

```bash
npx -p tempest-react-sdk create-tempest-app . --devtools           # com DevTools
npx -p tempest-react-sdk create-tempest-app . --pwa --devtools     # PWA com DevTools
npx -p tempest-react-sdk create-tempest-app . --no-pwa --no-devtools   # nada, sem perguntar
```

Com `--devtools`, o `package.json` ganha `@vitejs/devtools`, `@vitejs/devtools-vite` e
`@vitejs/devtools-rolldown`, e o `vite.config.ts` gerado ganha `devtools: true`. No modo merge,
um `vite.config.ts` que já era seu fica intocado e a CLI imprime a linha a acrescentar.

O que o dock faz, o código de autorização e a CSP estão em
[Vite & alias](./vite-config.md#vite-devtools).

## Próximos passos

Com o app rodando, aqui está como crescer a partir dele:

### 1. Adicione uma página

Crie `src/pages/Sobre.tsx` e registre a rota em `src/routes.tsx`:

```tsx
import { defineRoutes } from "tempest-react-sdk";

export const routes = defineRoutes([
  // ...rotas existentes
  { path: "/sobre", element: <Sobre /> },
]);
```

### 2. Adicione uma store

Pra estado que não é de autenticação, use `createStore` do SDK:

```ts
import { createStore } from "tempest-react-sdk";

export const useCounter = createStore<{ count: number; inc: () => void }>((set) => ({
  count: 0,
  inc: () => set((state) => ({ count: state.count + 1 })),
}));
```

### 3. Busque dados com React Query + queryKeys + api

O template só declara a chave `me`. Acrescente a sua em `src/lib/api.ts`:

```ts
export const queryKeys = createQueryKeys("app", {
  me: () => ["me"],
  users: () => ["users"],
});
```

E combine o cliente HTTP, a chave e o `useQuery` (já disponível pelo `AppProviders`):

```tsx
import { useQuery } from "@tanstack/react-query";
import { api, queryKeys } from "@/lib/api";

export function UserList() {
  const { data, isLoading } = useQuery({
    queryKey: queryKeys.users(),
    queryFn: () => api.get("/users"),
  });

  if (isLoading) return <p>Carregando…</p>;
  return <pre>{JSON.stringify(data, null, 2)}</pre>;
}
```

Aprofunde em [Query](./query.md) e [HTTP](./http.md).

## Recap

- A CLI é o **`bin` do próprio `tempest-react-sdk`** (`create-tempest-app`), com um `template/` embutido no tarball — versionada junto com o SDK, não um pacote separado. ✅
- Caminho recomendado: `mkdir my-app && cd my-app && npx -p tempest-react-sdk create-tempest-app .` — o `.` (igual a rodar **sem argumento**) gera no diretório atual, **preserva arquivos existentes** e tira o nome do projeto da pasta. Use `@X` no `-p` pra fixar a versão do SDK.
- Modo com nome: `npx -p tempest-react-sdk create-tempest-app my-app` cria a pasta, mas **aborta** se ela já existir e não estiver vazia. A CLI **não pergunta** nome de projeto em nenhum modo.
- Projeto existente: `npm install tempest-react-sdk` e `npx create-tempest-app .` (sem `-p`, o `bin` vem do `node_modules`) — o `package.json` tem scripts/deps **mesclados** (`tempest-react-sdk` fixado na versão do SDK).
- `npm install && cp .env.example .env && npm run dev` te leva a **<http://127.0.0.1:5173>** com providers, rotas e auth funcionando.
- Cada arquivo gerado **demonstra um recurso**: `createViteConfig`, `AppProviders` + `AppRouter`, `defineRoutes` (lazy + guard), `createAuthStore` + `createSelectors`, `createApiClient` + `createQueryKeys`.
- Pra crescer: adicione páginas em `pages/` + entradas em `routes.tsx`, crie stores com `createStore`, e busque dados com `useQuery` + `queryKeys` + `api`.
