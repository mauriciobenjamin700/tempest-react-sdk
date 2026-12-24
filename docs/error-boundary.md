# Error Boundary

`ErrorBoundary` captura erros lançados durante o render de qualquer descendente e mostra um fallback no lugar de uma tela branca. `useErrorHandler` estende isso para erros assíncronos, que o React não captura sozinho.

!!! info "Por que isso importa"
    Sem um boundary, um erro de render em qualquer componente desmonta a árvore inteira — o usuário vê uma página em branco. Um boundary isola a falha: o ramo quebrado vira um fallback amigável (com botão de tentar de novo) e o resto do app continua de pé.

## Uso típico

`fallback` aceita um nó estático ou uma render-prop que recebe `{ error, reset }`. A render-prop é o caminho recomendado — você mostra a mensagem e oferece um botão de retry que limpa o boundary:

```tsx
import { useEffect } from "react";
import { ErrorBoundary, ErrorState } from "tempest-react-sdk";
import { useLocation } from "react-router";

export function Shell({ children }: { children: React.ReactNode }) {
  const location = useLocation();

  return (
    <ErrorBoundary
      resetKeys={[location.pathname]}
      onError={(error, info) => reportToSentry(error, info)}
      fallback={({ error, reset }) => (
        <ErrorState title="Algo deu errado" description={error.message} onRetry={reset} />
      )}
    >
      {children}
    </ErrorBoundary>
  );
}

declare function reportToSentry(error: Error, info: React.ErrorInfo): void;
```

As três props que importam:

- `fallback`: nó estático **ou** `({ error, reset }) => ReactNode`. `error` é o `Error` capturado; `reset()` limpa o estado e re-renderiza os filhos.
- `onError(error, info)`: chamado no `componentDidCatch`. Encaminhe para seu rastreador (Sentry, Datadog, console). `info.componentStack` mostra onde estourou.
- `resetKeys`: array observado por igualdade `Object.is`. Quando **qualquer** valor muda, o boundary reseta sozinho.

!!! tip "Página de erro pronta: `fallback={ErrorPage}`"
    A [`ErrorPage`](./components/status-pages.md#errorpage-o-fallback-do-errorboundary) é uma página de erro de tela cheia que recebe `{ error, reset }` direto. A render-prop é **chamada**, não renderizada como componente: um fallback seu com hook precisa da forma `fallback={(props) => <MeuFallback {...props} />}`, senão quebra com "Invalid hook call".

!!! tip "`resetKeys` limpa o erro ao navegar"
    Passando `resetKeys={[location.pathname]}`, o boundary se recupera automaticamente quando o usuário troca de rota — sem isso, o fallback ficaria preso na tela até um `reset()` manual.

## Erros assíncronos

Boundaries só capturam erros lançados **durante o render**. Falhas em callbacks, timers, websockets ou promises acontecem fora do render, então o React não as vê. `useErrorHandler` resolve isso: ele re-lança o erro dentro de um `setState`, forçando uma passada de render que o boundary acima intercepta.

```tsx
import { useEffect } from "react";
import { useErrorHandler } from "tempest-react-sdk";

export function LiveFeed({ socket }: { socket: WebSocket }) {
  const throwError = useErrorHandler();

  useEffect(() => {
    const onError = (event: Event) => throwError(event);
    socket.addEventListener("error", onError);
    return () => socket.removeEventListener("error", onError);
  }, [socket, throwError]);

  return <Feed />;
}
```

!!! note "Aceita qualquer valor"
    `throwError` recebe `unknown` e normaliza para `Error`: se você passar algo que não é `Error` (uma string, um objeto), ele embrulha em `new Error(String(value))` antes de propagar.

!!! check "Abort não derruba a tela"
    Um `AbortError`, um `SessionSupersededError` ou um `ResumableUploadSupersededError` passado ao `throwError` é **descartado**, não propagado (#895): a request que a pessoa cancelou, ou que era de uma sessão que já acabou, não é um crash, e subir com ela trocaria a tela pelo fallback do boundary. A regra é a do [`isAbortLikeError`](./http.md#abort-nao-e-erro-isabortlikeerror).

## Hook fora do provider: `MissingProviderError`

Todo hook do SDK que exige provider (`useTheme`, `useI18n`, `useToast`, `useModals`, `useDataProvider`, `useFeatureFlag`, `useFlagValue`) lança `MissingProviderError` quando chamado fora dele, e o `ToggleGroupItem` faz o mesmo fora de um `ToggleGroup`. A mensagem é a de sempre; os campos `hook` e `provider` dizem o que faltou sem você ler texto:

```tsx
import type { ReactNode } from "react";
import { ErrorBoundary, MissingProviderError, useTelemetry } from "tempest-react-sdk";

export function Shell({ children }: { children: ReactNode }) {
  const telemetry = useTelemetry();

  return (
    <ErrorBoundary
      fallback={<p>Algo deu errado.</p>}
      onError={(error) => {
        const context =
          error instanceof MissingProviderError
            ? { kind: "wiring", hook: error.hook, provider: error.provider }
            : { kind: "runtime" };
        telemetry?.captureException(error, context);
      }}
    >
      {children}
    </ErrorBoundary>
  );
}
```

É erro de montagem, não de uso: aparece no primeiro render da tela que esqueceu o provider. Hook seu que exige provider pode lançar a mesma classe: `new MissingProviderError("useCart", "CartProvider")`.

## Como o AppProviders monta o boundary

`AppProviders` já posiciona o `ErrorBoundary` como **a camada mais externa** (acima de Query, Theme e i18n), de modo que um erro de qualquer provider ou da própria UI cai no fallback. Ele é opt-in: o boundary só monta se você passar `errorBoundary` com um `fallback`.

```tsx
import { AppProviders, ErrorState } from "tempest-react-sdk";

<AppProviders
  errorBoundary={{
    fallback: ({ error, reset }) => <ErrorState description={error.message} onRetry={reset} />,
    onError: (error, info) => reportToSentry(error, info),
  }}
  i18n={{ locale: "pt-BR", messages }}
>
  <App />
</AppProviders>;
```

A ordem interna é `ErrorBoundary → QueryProvider → ThemeProvider → I18nProvider`, ou seja, o boundary global cobre tudo.

## Onde colocar boundaries

- **Um global** no shell do app (via `AppProviders` ou manual), com fallback genérico — a rede de segurança.
- **Locais** ao redor de widgets opcionais (feed lateral, gráficos, embeds) para que um erro isolado não derrube a tela inteira. Cada boundary local pode ter seu próprio `fallback` e `resetKeys`.

## Recap

- `ErrorBoundary` captura erros de **render**; `fallback` é nó estático ou render-prop `({ error, reset })`.
- `onError(error, info)` encaminha para telemetria; `info.componentStack` localiza a falha.
- `resetKeys` reseta o boundary quando qualquer valor (por `Object.is`) muda — ótimo com `location.pathname`.
- `useErrorHandler()` cobre erros **assíncronos** re-lançando no render; aceita `unknown` e normaliza para `Error`; descarta abort (`isAbortLikeError`).
- `MissingProviderError` (`hook`, `provider`) é o que um hook do SDK lança fora do provider dele.
- `AppProviders` monta o boundary como camada mais externa quando você passa `errorBoundary={{ fallback }}`.
- Combine um boundary global com boundaries locais ao redor de widgets opcionais.

## Veja também

- [Componentes — ErrorState](./components.md) — fallback pronto com retry
- [Telas de estado — ErrorPage](./components/status-pages.md) — página de erro de tela cheia para o `fallback`
- [App Providers](./app-providers.md) — onde o boundary global é montado
- [Logger](./logger.md) / [Telemetry](./telemetry.md) — destinos para o `onError`
