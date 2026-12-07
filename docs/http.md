# HTTP

Camada de fetch tipada com tratamento de 401 + refresh, parse JSON automático e upload com progresso. Inspirada no `RequestHandler` do alofans-frontend, mas factory-based pra cada app instanciar o seu próprio cliente.

!!! info "Por que um factory em vez de um singleton global?"
    Cada app tem seu próprio `baseURL`, sua forma de guardar o token e sua estratégia de logout. Um factory deixa você criar o cliente uma vez, injetar essas dependências, e exportar uma instância pronta — sem `import` de estado global espalhado pelo código.

<!-- gallery:recipe-http -->
[![HTTP client na gallery](assets/gallery/recipe-http.webp)](gallery.md)

*Seção `recipe-http` da [gallery](gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

## Quando usar

- Toda chamada HTTP do app passa por `createApiClient`.
- Pra validar a resposta contra um schema, combine com `parseResponse`.
- Pra upload com barra de progresso, use `uploadWithProgress`.
- Pra retentar operações instáveis, use `retry`; pra acompanhar um job, `usePoll`.

> Diagrama editável: [request-flow.drawio](./diagrams/request-flow.drawio) (abra no [draw.io](https://app.diagrams.net)).

## `createApiClient`

Crie o cliente uma vez (ex.: `src/services/api.ts`) e exporte:

```ts
import { createApiClient } from "tempest-react-sdk";
import { useAuthStore } from "./auth-store";
import { AuthService } from "./auth-service";

export const api = createApiClient({
  baseURL: import.meta.env.VITE_API_URL,
  getToken: () => useAuthStore.getState().token,
  onUnauthorized: () => useAuthStore.getState().logout(),
  refresh: async () => {
    await AuthService.refresh(); // refresh seta novo token no store
  },
  withCredentials: true,
  headers: { "X-Client": "web" },
});
```

Opções (todas exceto `baseURL` são opcionais):

- `baseURL` — prefixo de toda requisição. **Obrigatório.** Pode carregar caminho (`https://api.exemplo.com/api`) e pode ser relativo (`"/api"`, resolvido contra a origem atual). Ver [Base URL e prefixo](#base-url-e-prefixo).
- `prefix` — segmento sob o qual toda requisição fica aninhada, tipo `"/api"`. Ver [Base URL e prefixo](#base-url-e-prefixo).
- `getToken()` — chamado a cada request; retornar string injeta `Authorization: Bearer <token>`.
- `onUnauthorized(response, context)` — disparado sempre que a requisição termina sem autorização: 401 sem `refresh`, `refresh()` que rejeitou, ou repetição que voltou 401 de novo. Use pra deslogar. O `context` descreve a tentativa que voltou 401 (a repetição, quando foi ela); lançar `SessionSupersededError` ali faz a request rejeitar com esse erro. Com `getSessionEpoch`, um 401 que chega **depois** de a época em que a tentativa saiu ter mudado — com ou sem token — não chama nem `refresh` nem `onUnauthorized`: a request rejeita com `SessionSupersededError`. Esse 401 é da sessão que acabou, e deslogar por ele derrubaria a conta que entrou depois (auditoria run-17 — até a 0.90.0 um `createApiClient` próprio derrubava a sessão de B pelo 401 atrasado de A). A época é lida na chegada, antes dos hooks, então um `onUnauthorized` que desloga por causa **deste** 401 continua deixando o chamador com o 401 (#646).
- `getSessionEpoch()` — contador que muda a cada troca de sessão (logout, login). O cliente o lê quando cada tentativa sai e o entrega em `context.epoch` para `refresh` e `onUnauthorized` — é o que deixa distinguir um 401 de uma sessão que já acabou. Também decide o destino de uma resposta — de sucesso ou de erro: se a tentativa saiu **com** token e o contador mudou antes de ela chegar, a request rejeita com `SessionSupersededError` em vez de resolver com dados da sessão que acabou (#609) ou de rejeitar com o envelope de erro dela (`detail`, `code`), que levaria os dados da conta anterior ao `onError` da atual. O `createTempestAuth` já o configura. Com `retry` ligado, também impede que uma repetição saia em outra sessão — veja [Retentativa embutida](#retentativa-embutida). A proteção segue o bearer: um cliente só com cookie (`withCredentials`, sem `getToken`) não manda token, e nenhuma dessas checagens se aplica a ele — o navegador anexa o cookie que estiver valendo, e o cliente não tem como distinguir uma request deslogada de uma logada.
- `refresh(context)` — quando presente e o request der 401, o cliente aguarda `refresh()` e repete a requisição **uma vez**. O `context` (`RequestAuthContext`) traz `token`, o token com que a request rejeitada saiu, e `epoch`, o valor de `getSessionEpoch` naquela hora — o que deixa a fila distinguir um 401 atrasado (o token já foi trocado: só repetir) de um novo. Um `refresh` que lança `SessionSupersededError` faz a request rejeitar com esse erro **sem** chamar `onUnauthorized`: a sessão do refresh acabou, e a atual não deve ser encerrada por isso — veja [Auth → Refresh em voo e troca de conta](./auth.md#refresh-em-voo-e-troca-de-conta-sessionsupersedederror). E se o `refresh` **resolver** depois de a sessão da request rejeitada ter acabado (o `getSessionEpoch` mudou e ela tinha saído com token), a request rejeita com `SessionSupersededError` em vez de repetir: a repetição sairia com a credencial de quem está logado agora. Isso vale também para um `refresh` próprio que ignora o `context`. Um `refresh` que **lança** depois de outra conta entrar durante ele (o contador mudou e o token atual não é o da request nem vazio) também rejeita com `SessionSupersededError`, sem chamar `onUnauthorized` — senão o envelope 401 da conta anterior chegaria ao `onError` da atual, e um `onUnauthorized` que chama `logout()` derrubaria a sessão nova (#657). Isso vale também para a request que saiu **sem** token: um `login(B)` durante o `refresh` que falha dela não deixa o `onUnauthorized` derrubar B — até a 0.92.0 a checagem só olhava tentativas com token, e um `createApiClient` próprio deslogava B pelo 401 anônimo (#696). Se o refresh que falha deslogou por causa deste 401 (nenhum token instalado), o chamador continua vendo o 401 (#646). Só o `refresh` que falha conta como sessão que falhou: uma falha de rede **na repetição**, depois de um `refresh` que deu certo, rejeita com o erro de rede, como numa primeira tentativa, sem chamar `onUnauthorized` — até a 0.91.0 ela caía no mesmo tratamento e um soluço de rede logo depois do refresh deslogava o usuário (#684).
- `retry` — `true` ou `RetryOptions`. **Desligado por default.** Ver [Retentativa embutida](#retentativa-embutida).
- `logger` — para onde o cliente reporta cada requisição que terminou. **Desligado por default.** Ver [Log de requisição](#log-de-requisicao).
- `withCredentials` — envia cookies em cross-origin (default `false`).
- `trustedOrigins` — origens, além da da `baseURL`, que podem receber o token de `getToken`. Ver [Escopo da credencial](#escopo-da-credencial-o-token-nao-atravessa-origem).
- `csrf` — `true` ou `CsrfOptions`: ecoa o cookie `csrf_token` no header `X-CSRF-Token` em toda escrita. **Desligado por default.** Ver [CSRF](#csrf-o-cookie-de-sessao-precisa-de-um-par).
- `headers` — headers default mesclados em toda request.
- `fetcher` — implementação de `fetch` alternativa (default `globalThis.fetch`) — útil em testes.

Métodos: `get`, `post`, `put`, `patch`, `delete`, `blob`, `arrayBuffer`, `upload`, `request`, mais `url(path, params?)`, que devolve a URL absoluta que uma requisição a `path` atingiria — mesmo `baseURL`, mesmo `prefix` — sem enviar nada e sem credencial, para o que não passa por `fetch` (`EventSource`, `<img src>`, link de download). Os métodos de requisição aceitam `RequestOptions` (`body`, `params`, e qualquer campo de `RequestInit` exceto `body`):

```ts
// GET com query params (serializados automaticamente)
const users = await api.get<User[]>("/users", {
  params: { page: 1, size: 20, active: true },
});

// POST com body JSON
const created = await api.post<User>("/users", {
  body: { name: "Ana", email: "ana@x.com" },
});

// DELETE
await api.delete<void>(`/users/${encodeIdSegment(id)}`);

// URL absoluta, sem enviar nada (EventSource, <img src>, link de download)
api.url("/files/relatorio.pdf", { inline: true });
// → "<VITE_API_URL>/files/relatorio.pdf?inline=true" — sem Authorization, sem token na query
// URL do WebSocket no mesmo servidor: http → ws, https → wss
api.wsUrl("/trips/42/watch");
// → "wss://<host de VITE_API_URL>/trips/42/watch" quando a base é https
```

`wsUrl(path, params?)` (0.84.0, #706) é o `url()` com o esquema trocado — `http:` vira `ws:`, `https:` vira `wss:`, e host, porta, `prefix` e query ficam iguais. É para o [`useWebSocket`](./websocket.md), que recebe URL e não cliente: o socket servido ao lado da API REST fica sob o mesmo `baseURL`, sem uma segunda variável de ambiente para o staging apontar para a produção. Com `baseURL` relativo (`"/api"`), resolve contra a página. Um esquema sem par de WebSocket (`blob:`, `data:`) lança `TypeError` na chamada, em vez de virar "URL de WebSocket inválida" lá no `new WebSocket`. O `.replace(/^http/, "ws")` à mão acertava os dois casos comuns e deixava esse passar.

Comportamento:

- `Content-Type: application/json` automático (exceto `FormData`).
- `Authorization: Bearer <token>` quando `getToken()` retorna string.
- Em 401 com `refresh` configurado: aguarda `refresh()`, repete o request 1x. Se falhar, chama `onUnauthorized` e lança `ApiError`.
- Em 401 sem `refresh`: chama `onUnauthorized` e lança `ApiError`.
- 204 retorna `undefined`.
- `Content-Type: application/json` na resposta → `JSON.parse`; `text/*`, XML, CSV e form-urlencoded → texto cru; qualquer outro tipo (imagem, PDF, octet-stream) → `Blob`. Ver [Download de binário](#download-de-binario).

!!! warning "`refresh` só repete uma vez"
    Se o `refresh()` rodar mas o retry ainda devolver 401, o cliente desiste, chama `onUnauthorized` e lança. Isso evita loop infinito de refresh quando a sessão realmente expirou.

    **Esse segundo 401 é o caso que importa.** Um `refresh()` que resolve não prova que a sessão está viva: o backend pode devolver um token que ele mesmo recusa — refresh token revogado, permissão retirada, corrida entre abas. Sem `onUnauthorized` aí, o app ficaria com um store dizendo "autenticado" enquanto toda requisição dá 401, e o usuário veria um erro genérico sem caminho de volta pro login.

!!! warning "`onUnauthorized` não deveria fazer requisição"
    O trabalho do hook é **local**: limpar store, storage e cache. `POST /auth/logout` pertence ao logout explícito do usuário, quando o token ainda vale — chamar de dentro do `onUnauthorized` é mandar a requisição com o token que o backend acabou de recusar, e ela volta 401/422.

    **O erro do hook não vaza mais.** O cliente aguarda o `onUnauthorized` e captura o que ele lançar, então quem chamou continua recebendo o `ApiError` da requisição original — antes da v0.48.0 o throw do hook tomava o lugar do 401, e o console mostrava dois erros onde havia um, o segundo sem relação com a requisição que falhou. Com um `logger` configurado, a falha do hook sai como `warn` em vez de desaparecer.

### Id dinâmico no path: `encodeIdSegment`

Todo exemplo desta página que põe um id no path passa por `encodeIdSegment` — e o seu código também deveria:

```ts
import { createApiClient, encodeIdSegment } from "tempest-react-sdk";

const api = createApiClient({ baseURL: import.meta.env.VITE_API_URL });

export async function removeUser(id: string): Promise<void> {
  await api.delete<void>(`/users/${encodeIdSegment(id)}`);
}
```

O id é a parte da URL que pode vir de fora do app: um search param, o hash, um param de rota decodificado, um valor que outro usuário gravou. Interpolado cru, `"../../admin/users"` leva a requisição — **com o `Authorization` anexado** — para outro endpoint, `"7?role=admin"` injeta query string e `"7#x"` corta o path. `encodeIdSegment` aplica `encodeURIComponent` (neutraliza `/`, `?`, `#` e `%`) e lança `TypeError` para `""`, `"."`, `".."`, `null` e `undefined`, que o parser de URL resolveria como outro caminho ou viraria o segmento literal `"null"`.

| `id`          | Path                                 |
| ------------- | ------------------------------------ |
| `42`          | `/users/42`                          |
| `"../admin"`  | `/users/..%2Fadmin`                  |
| `"7?role=x"`  | `/users/7%3Frole%3Dx`                |
| `".."`        | `TypeError`, sem requisição          |

É o mesmo helper que o [data provider](./data-provider.md#o-id-nunca-sai-do-proprio-segmento) aplica em todo id desde a 0.77.0 (#438), e que o código gerado pelo `tempest gen api` usa (#499). Só valores que **não** são id — query string — vão em `params`, que o cliente já serializa.

!!! warning "Mock de `ApiClient` escrito à mão: acrescente `url` (0.80.0) e `wsUrl` (0.84.0)"
    O `url(path, params?)` e depois o `wsUrl(path, params?)` entraram na
    interface `ApiClient` como métodos obrigatórios. Quem usa `createApiClient` não muda nada; um objeto que
    **finge** ser o cliente — o mock de teste mais comum — passa a dar erro de
    tipo até ganhar o método:

    ```ts
    import { vi } from "vitest";
    import type { ApiClient } from "tempest-react-sdk";

    export const apiFalso: ApiClient = {
        request: vi.fn(),
        get: vi.fn(),
        post: vi.fn(),
        put: vi.fn(),
        patch: vi.fn(),
        delete: vi.fn(),
        blob: vi.fn(),
        arrayBuffer: vi.fn(),
        upload: vi.fn(),
        url: (path) => `https://api.exemplo.com${path}`,
        wsUrl: (path) => `wss://api.exemplo.com${path}`,
    };
    ```

## Download de binário

Baixar uma imagem, um PDF ou um `.zip` **não sai do cliente**: `blob()` e `arrayBuffer()` rodam o mesmo caminho de `request()` — base URL, `Authorization`, refresh na 401, `onUnauthorized`, log, timeout e retentativa — e só trocam o parse pelo corpo cru.

```ts
import { encodeIdSegment, createApiClient } from "tempest-react-sdk";

const api = createApiClient({
  baseURL: import.meta.env.VITE_API_URL,
  getToken: () => useAuthStore.getState().token,
  refresh,
});

const imagem = await api.blob(`/analyses/${encodeIdSegment(id)}/image`);
const url = URL.createObjectURL(imagem);

const pesos = await api.arrayBuffer("/models/classifier.onnx");
```

Use `blob()` quando o destino é um `<img src>`, um download ou um `FormData`; use `arrayBuffer()` quando algo vai ler os bytes — um decoder, um hash, um `Uint8Array` para o `onnxruntime-web`.

Erro continua sendo erro tipado: um 404 no download lança `ApiError` com `status` e `detail`, igual a qualquer outra chamada.

!!! danger "Antes da v0.65.0 o binário chegava corrompido"
    `request()` decodificava **todo** corpo não-JSON com `response.text()`, o que lê os bytes como UTF-8. Medido no cabeçalho de um JPEG — `ff d8 ff e0 00 10 4a 46 49 46` —, os 10 bytes que chegaram voltavam como 18 depois do round-trip, 4 deles substituídos por `U+FFFD`. A perda é irreversível: nenhum `TextEncoder` no caller reconstrói o original.

    Por isso todo app acabava com um `fetch` cru ao lado do cliente configurado — refazendo o header `Authorization`, refazendo o tratamento de erro, e **sem** o refresh na 401, que é a razão de o cliente existir.

    Hoje `request()` devolve `Blob` nesse caso, em vez de texto quebrado, e avisa uma vez em build de desenvolvimento apontando para `blob()`/`arrayBuffer()` — que é como o tipo passa a bater com o que chega.

## Base URL e prefixo

Um serviço FastAPI da Tempest quase nunca fica na raiz do host: ele é montado sob um `root_path`, tipicamente `/api`. Você diz isso ao cliente de duas formas equivalentes — escrevendo o caminho no `baseURL`, ou passando `prefix`:

```ts
// as duas chegam em https://api.exemplo.com/api/auth/login
createApiClient({ baseURL: "https://api.exemplo.com/api" });
createApiClient({ baseURL: "https://api.exemplo.com", prefix: "/api" });

await api.post("/auth/login", { body: credentials });
```

!!! tip "Quando preferir `prefix`"
    Quando a variável de ambiente é usada por mais coisa que o cliente HTTP — um endpoint SSE, um host de mídia, um link que você mostra na tela. Deixe `VITE_API_URL` sendo a origem pura e ponha o prefixo só no cliente; nada mais precisa saber dele.

A barra inicial no caminho da chamada é indiferente — `"/auth/login"` e `"auth/login"` chegam no mesmo lugar:

```ts
const api = createApiClient({ baseURL: "https://api.exemplo.com", prefix: "/api" });

await api.get("/orders"); // https://api.exemplo.com/api/orders
await api.get("orders"); //  https://api.exemplo.com/api/orders
```

!!! warning "Isso mudou na v0.45.0"
    Até a v0.44.0 o cliente resolvia o caminho com `new URL(path, baseURL)`. Pela spec de URL, um caminho iniciado por `/` é absoluto **contra a origem**, então ele descartava em silêncio o caminho do `baseURL`: um cliente em `https://api.exemplo.com/api` pedindo `"/auth/login"` batia em `https://api.exemplo.com/auth/login` e tomava 404 em toda requisição, sem nada na config parecendo errado. O único jeito de acertar era escrever todo caminho sem a barra inicial.

    Se o seu app fez isso — caminhos relativos por causa do bug —, nada quebra: eles continuam resolvendo igual. Você pode voltar a escrever `/auth/login` quando quiser.

O prefixo é aplicado **no máximo uma vez**. Um caminho que já começa com ele passa direto, então dá pra migrar as chamadas aos poucos:

```ts
const api = createApiClient({ baseURL: "https://api.exemplo.com", prefix: "/api" });

await api.get("/api/orders"); // https://api.exemplo.com/api/orders — não vira /api/api
await api.get("/api-keys"); //  https://api.exemplo.com/api/api-keys — comparação por segmento
```

Duas escapadas úteis:

- **Caminho absoluto vence tudo.** `api.get("https://cdn.exemplo.com/arquivo")` ignora `baseURL` e `prefix` — é assim que se alcança um segundo host (upload assinado, CDN) sem criar um segundo cliente.
- **`baseURL` relativo** (`"/api"`) resolve contra a origem atual, que é a forma certa atrás do proxy do dev server ou de um reverse proxy servindo app e API do mesmo host. Fora do browser (sem `location`) isso lança um `TypeError` dizendo qual config corrigir, em vez de um `Invalid base URL` genérico.

Para montar a mesma URL fora do cliente — um `EventSource` de SSE, um `<img>` — o helper é exportado:

```ts
import { buildApiUrl } from "tempest-react-sdk";

const stream = new EventSource(
  buildApiUrl(import.meta.env.VITE_API_URL, "/sse/events", {
    prefix: "/api",
    params: { access_token: token },
  }),
);
```

## Escopo da credencial — o token não atravessa origem

O `path` que você passa pode ser uma **URL absoluta**, e nesse caso ela vence a `baseURL` inteira — é assim que um mesmo cliente alcança um segundo host sem você criar outro. O preço disso, até a 0.65.0, era que o destino de uma requisição autenticada podia vir de um valor lido da rede: um link de paginação, um `download_url`, um header `Location`.

Desde a **0.66.0** o token é preso à origem da `baseURL`:

```ts
const api = createApiClient({
  baseURL: "https://api.exemplo.com",
  getToken: () => useAuthStore.getState().token,
});

await api.get("/me");
// → Authorization: Bearer <token>

await api.get("https://cdn.outro.com/arquivo.json");
// → a requisição vai, o Authorization não
```

A requisição **continua saindo**. Chamar outra origem não é ataque — é o que o segundo host existe para servir. O que muda é que ela sai sem a credencial da sua API.

!!! tip "Declare o segundo host quando ele precisa do token"
    ```ts
    const api = createApiClient({
      baseURL: "https://api.exemplo.com",
      getToken: () => useAuthStore.getState().token,
      trustedOrigins: ["https://cdn.exemplo.com"],
    });
    ```
    A comparação é por **origem**, então caminho e barra final são ignorados: `"https://cdn.exemplo.com"` e `"https://cdn.exemplo.com/uploads/"` valem a mesma coisa. Porta e esquema contam — `https://api.x` e `https://api.x:8443` são origens diferentes.

Em build de desenvolvimento, a primeira supressão por origem escreve uma linha no console dizendo qual origem ficou sem o header e a qual origem a credencial está presa. Em produção não escreve nada: a origem que um app conversa não é coisa para ir parar no console do usuário nem no seu rastreador de erros.

!!! info "`baseURL` relativa não precisa de nada"
    Atrás de um proxy de dev-server, `baseURL: "/api"` resolve contra o documento — mesma origem da página. Os dois lados são resolvidos antes de comparar, então a checagem passa.

!!! info "`baseURL` relativa e `<base href>`"
    O destino é resolvido como o `fetch`/XHR resolvem — contra o `document.baseURI` —, e a referência contra o endereço da própria página. Um `<base href>` injetado muda para onde a requisição vai, mas não muda a âncora: a requisição que ele desvia sai sem o token.

Um `Authorization` que **você** escreveu à mão nos `headers` **da chamada** nunca é tocado: o escopo governa o header derivado de `getToken` e os `headers` fixos do cliente.

### O que mais segue o escopo (0.82.0)

Desde a **0.82.0** o escopo do token também governa:

- **Os `headers` fixos do cliente.** Um `X-Api-Key` declarado em `createApiClient({ headers })` é credencial tanto quanto o bearer, então vai só para a origem da `baseURL` e para as `trustedOrigins`. Os `headers` que você passa numa chamada específica continuam indo para onde aquela chamada vai — foi você que os escreveu para aquela URL.
- **O ciclo de `401`.** Um `401` de uma origem fora do escopo responde a uma requisição que nunca levou a credencial desta sessão, então não diz nada sobre ela: é lançado como `TempestApiError` **sem** chamar `refresh` nem `onUnauthorized`. Antes, um host qualquer devolvendo `401` gastava um refresh e encerrava a sessão do usuário.
- **Alvo que não parseia.** `isTrustedCredentialTarget` recusa (`false`) uma URL malformada e uma origem opaca (`data:`, `file:`). Antes ela devolvia `true`, e um `fetcher` customizado que aceitasse a string recebia o token.

```ts
const api = createApiClient({
  baseURL: "https://api.exemplo.com",
  headers: { "X-Api-Key": chave },
  getToken: () => useAuthStore.getState().token,
  onUnauthorized: () => useAuthStore.getState().logout(),
});

await api.get("https://cdn.outro.com/arquivo.json");
// → sem Authorization e sem X-Api-Key; um 401 daqui não chama logout()
```

!!! info "Redirect entre origens: o que o navegador tira e o que o SDK segura (0.82.0)"
    O escopo olha a URL **inicial**; para onde um redirect leva é o navegador quem decide. Medido no Chrome 150 (Chromium do Playwright e Google Chrome estável), com `fetch` e com XHR, em `301`, `302`, `303`, `307` e `308` de uma origem para outra: o `Authorization` **não chega** ao destino. O caniuse e o MDN ainda listam o Chrome como não suportado — o dado deles está velho; Firefox 111+ e Safari 16.1+ constam como suportados. Num redirect de **mesma origem** o header continua indo, e é o que mantém o `307` de barra final do FastAPI funcionando.

    O navegador só tira o `Authorization`. Um `X-Api-Key` nos `headers` fixos do cliente atravessava o mesmo redirect e chegava ao outro host — medido nos dois casos acima. Por isso, desde a **0.82.0**, uma requisição dentro do escopo que leva os `headers` fixos sai com `redirect: "manual"`, e um redirect como resposta vira `TempestApiError` com `code: "REDIRECT_REFUSED"` em vez de ser seguido. Seguir à mão o de mesma origem não é possível: no navegador, o redirect parado é uma resposta `opaqueredirect`, com status `0` e o `Location` ilegível (medido).

    ```ts
    const api = createApiClient({
      baseURL: "https://api.exemplo.com",
      headers: { "X-Api-Key": chave },
    });

    await api.post("/items", { body }); // o FastAPI responde 307 → /items/
    // → TempestApiError { status: 0, code: "REDIRECT_REFUSED" }

    await api.post("/items/", { body }); // ✅ chame a URL final
    await api.post("/items", { body, redirect: "follow" }); // ✅ ou siga de propósito
    ```

    Um `redirect` passado na chamada sempre vence. Cliente só com `getToken`, sem `headers` fixos, segue redirects como antes.

    O `X-CSRF-Token` também atravessa um redirect para outra origem, e fica de fora de propósito: ele vai em todo `POST` de uma sessão por cookie, que é justamente o caso do `307` de barra final, e sozinho não autentica nada — usá-lo exige o cookie da vítima e um header customizado que o CORS da sua API não libera para outra origem.

    O XHR dos uploads (`uploadWithProgress`, `createResumableUpload`) não tem modo `redirect`: ele sempre segue. O `Authorization` que ele leva é tirado pelo navegador como no `fetch` (medido); o resto não. O `createResumableUpload` troca para `fetch` quando há `headers` fixos ([Upload resumível](./resumable-upload.md)); o `uploadWithProgress` recusa a resposta de outra origem e tem `redirect: "error"`, o padrão com `headers` fixos e sem `onProgress` desde a 0.84.0 — veja [Redirect no `uploadWithProgress`](#redirect-no-uploadwithprogress-0830).

O mesmo predicado está exportado, para quando você monta a requisição por fora:

```ts
import { isTrustedCredentialTarget } from "tempest-react-sdk";

isTrustedCredentialTarget("https://api.exemplo.com/me", "https://api.exemplo.com");
// true
isTrustedCredentialTarget("https://cdn.outro.com/u/1", "https://api.exemplo.com");
// false
```

### Política por requisição

Três campos de `RequestOptions` decidem auth e retentativa numa chamada só, sem precisar de um segundo cliente:

- `skipAuth` — vai sem `Authorization` **e** não entra no ciclo de refresh. É o que login e refresh precisam: a rota que não pode levar o token que está prestes a obter, e cujo próprio 401 não pode chamar `refresh()` de novo — o que recursaria.
- `skipAuthRetry` — vai autenticada, mas um 401 sobe em vez de disparar refresh-e-repetição. Para uma sondagem de token, ou um polling de fundo que não deve disputar o refresh.
- `retry` — substitui a política do cliente nesta chamada. `false` desliga num cliente que tem; `true` ou `RetryOptions` liga num que não tem.

```ts
const api = createApiClient({ baseURL, getToken, refresh, retry: true });

await api.post("/auth/login", { body: credenciais, skipAuth: true });
await api.get("/relatorio-pesado", { retry: false });
```

!!! note "Substitui, não mescla"
    `options.retry` troca `config.retry` por inteiro. Mesclar juntaria em silêncio dois `shouldRetry` que foram escritos cada um para ser completo.

## CSRF — o cookie de sessão precisa de um par

`Authorization: Bearer` é imune a CSRF porque o navegador **nunca** anexa esse header sozinho: uma página de outro site pode disparar um `POST` para a sua API, mas ele sai sem credencial. Cookie é o oposto. Com a sessão (ou o refresh token) num cookie `httpOnly` — o modo que `withCredentials: true` existe para servir —, o navegador manda o cookie junto com a requisição que **outro** site disparou.

Até a 0.67.0 o SDK não tinha peça nenhuma dessa defesa. Desde a **0.68.0**, é uma opção:

```ts
import { createApiClient } from "tempest-react-sdk";

export const api = createApiClient({
  baseURL: import.meta.env.VITE_API_URL,
  withCredentials: true,
  csrf: true,
});

await api.post("/pedidos", { body: { item: 1 } });
// → X-CSRF-Token: <valor do cookie csrf_token>

await api.get("/pedidos");
// → sem X-CSRF-Token
```

É o padrão **double-submit cookie**: o servidor grava um cookie que de propósito **não** é `HttpOnly`, o cliente lê e ecoa o valor num header, e o servidor recusa a escrita cujo header não bate com o cookie. O outro site consegue fazer o navegador *enviar* o cookie, mas não consegue *lê-lo* — então não consegue escrever o header.

Os defaults são os do `CSRFMiddleware` do `tempest-fastapi-sdk` — cookie `csrf_token`, header `X-CSRF-Token` —, então `csrf: true` funciona contra ele sem configuração nos dois lados. Os dois nomes estão exportados como `DEFAULT_CSRF_COOKIE_NAME` e `DEFAULT_CSRF_HEADER_NAME`.

As regras, e cada uma é um teste:

| Regra | Por quê |
| --- | --- |
| Sem `csrf`, nenhuma requisição muda | a opção é nova; quem não liga não paga nada |
| Vai em `POST`/`PUT`/`PATCH`/`DELETE` e em qualquer método não-seguro | lista de **negação** (`GET`, `HEAD`, `OPTIONS`, `TRACE`): método custom é escrita até prova em contrário |
| Nunca vai em `GET`/`HEAD`/`OPTIONS`/`TRACE` | leitura não muda estado, e token em `GET` só acaba em log e cache |
| Nunca atravessa origem | mesmo escopo do bearer token — `baseURL` mais `trustedOrigins`. Token CSRF entregue a terceiro é token que o terceiro reenvia |
| Vai em requisição `skipAuth` | login e refresh saem com `skipAuth`, e são exatamente as escritas que um cookie de sessão expõe |
| Um header CSRF seu nunca é trocado | em qualquer caixa: `"x-csrf-token"` ao lado de `"X-CSRF-Token"` chegaria ao `fetch` como `"a, b"` |
| O cookie é lido a cada requisição | o servidor que rotaciona o cookie é seguido sem passo de captura — o cookie jar do navegador é o store |

!!! info "Rotação sem header de resposta, de propósito"
    Não existe modo "ler o token de um header de resposta". Ele dependeria de `Access-Control-Expose-Headers` no backend, e header de exposição ausente falha em silêncio: o token nunca rotaciona e a **segunda** escrita volta `403`. Lendo o cookie a cada requisição, a repetição depois de um `refresh()` já sai com o valor novo.

Em build de desenvolvimento, duas situações escrevem **uma** linha no console: o header retido por ir para outra origem (a mesma mensagem do `Authorization`), e `csrf` ligado sem token para mandar — cookie que não existe, que foi emitido `HttpOnly` ou para um domínio que a página não lê. A requisição sai mesmo assim, porque o SDK não sabe se aquela rota é protegida (o middleware costuma ter `exclude_paths`); se for, o sintoma é um `403 CSRF_VALIDATION_FAILED`, e a linha no console diz por quê.

### Outro nome, ou o token vindo de outro lugar

```ts
import { createApiClient } from "tempest-react-sdk";

const api = createApiClient({
  baseURL: "https://api.exemplo.com",
  withCredentials: true,
  csrf: {
    cookieName: "XSRF-TOKEN",
    headerName: "X-XSRF-TOKEN",
  },
});

let tokenEmMemoria: string | null = null;
const outra = createApiClient({
  baseURL: "https://api.outro-site.com",
  withCredentials: true,
  csrf: { getToken: () => tokenEmMemoria },
});
```

`getToken` é para o que o cookie não cobre: uma API em outro **site**, cujo cookie o `document.cookie` desta página não enxerga, ou um backend que entrega o token num corpo de resposta.

!!! tip "O `SameSite` do cookie não dispensa isto"
    O default do `tempest-fastapi-sdk` é `AUTH_COOKIE_SAMESITE=lax`, e `Lax` já barra o `POST` vindo de **outro site**. Não barra o que é *mesmo site* e outra origem — um subdomínio irmão (`blog.exemplo.com` → `api.exemplo.com`) —, e o SPA em outro site precisa de `SameSite=None`, que não barra nada. É para esses dois casos que o par existe.

### O que o backend precisa

1. Montar o `CSRFMiddleware` (ele confere cookie × header em toda escrita).
2. **Emitir o cookie antes da primeira escrita**: `make_csrf_token_dependency()` numa rota `GET` que o app chame no boot — o login também é uma escrita.
3. Não emitir o cookie como `HttpOnly` (o `make_csrf_token_dependency` já não emite).

A receita de backend é a [Segurança](https://mauriciobenjamin700.github.io/tempest-fastapi-sdk/recipes/security/) do `tempest-fastapi-sdk`.

### Os outros caminhos de requisição

`createTempestAuth({ csrf })`, `uploadWithProgress({ csrf })` e `createResumableUpload({ csrf })` aceitam a mesma opção e seguem a mesma regra — no tus, o token vai no `POST` de criação, em cada `PATCH` e no `DELETE` do descarte, nunca no `HEAD` de offset. Para a requisição que você monta por fora, a regra está exportada:

```ts
import { csrfHeaders } from "tempest-react-sdk";

const url = "https://api.exemplo.com/relatorios";
await fetch(url, {
  method: "POST",
  credentials: "include",
  headers: csrfHeaders({ method: "POST", url, reference: "https://api.exemplo.com", csrf: true }),
});
```

## Log de requisição

O cliente não escreve em console nenhum por conta própria. Passe um `logger` e cada tentativa que termina vira uma linha:

```ts
import { createApiClient, createLogger } from "tempest-react-sdk";

const log = createLogger({ level: import.meta.env.DEV ? "debug" : "warn" });

export const api = createApiClient({
  baseURL: import.meta.env.VITE_API_URL,
  logger: log.child("http"),
});

await api.get("/orders");
// [http] GET /orders → 200  { requestId: "8f2c…", status: 200, ms: 143 }
```

O que sai:

| Evento | Nível | Linha |
| --- | --- | --- |
| Resposta abaixo de 400 | `debug` | `GET /orders → 200` |
| Resposta 400 ou acima | `warn` | `GET /admin → 403` |
| Requisição que não teve resposta | `warn` | `GET /orders → no response` (contexto carrega o `error`) |
| `onUnauthorized` disparando | `warn` | `unauthorized — calling onUnauthorized` |
| `onUnauthorized` lançando | `warn` | `onUnauthorized threw — keeping the original response error` (contexto com o `error`) |

O contexto de cada linha traz `requestId`, `status` e o `ms` decorrido. É **uma linha por tentativa**, então a repetição depois do `refresh` e cada retry aparecem — é assim que se lê "401, renovou, 200" no log.

!!! info "É `logger`, não `debug: true`"
    Uma flag booleana daria um botão só para o SDK inteiro: ou tudo ou nada, sempre no `console`, e as strings ficariam no bundle mesmo desligada. Com `logger` o **nível** mora no logger (`createLogger({ level })`), o **destino** mora no sink (console em dev, Sentry em produção, array no teste) e o **escopo** mora no namespace — `log.child("http")` separa dois clientes no mesmo app.

    Qualquer objeto com `debug` e `warn` serve (o tipo exportado é `ApiClientLogger`), então não precisa ser o logger do SDK.

!!! warning "O que o log nunca carrega"
    Body, header e query string ficam de fora, de propósito: o `Authorization` é bearer token, o body do login é senha, e um `access_token` em query param acabaria escrito no sink junto. O que é logado é o método, o caminho e os números.

    O caminho é cortado no primeiro `?` ou `#`, e uma URL absoluta perde o `usuario:senha@`. Então a query escrita direto no path some do log do mesmo jeito que a de `params`, e uma URL pré-assinada aparece sem a assinatura:

    ```ts
    import { createApiClient, createLogger } from "tempest-react-sdk";

    const api = createApiClient({
      baseURL: "https://api.exemplo.com",
      logger: createLogger({ level: "debug" }).child("http"),
    });

    await api.get("/files?access_token=abc");
    // [http] GET /files → 200
    await api.put("https://cdn.exemplo.com/b/a.png?X-Amz-Signature=xyz", { body: { a: 1 } });
    // [http] PUT https://cdn.exemplo.com/b/a.png → 200
    ```

    A requisição em si continua indo com a URL completa — só a linha de log é aparada. Antes da 0.81.0 (#526) a query do path ia inteira para o sink.

    Se você precisa do payload para depurar, envolva o `fetcher` no seu app — aí a decisão de logar segredo é sua, explícita, e não vai para produção por descuido.

## Retentativa embutida

`retry` liga a repetição automática dentro do próprio cliente, com o mesmo backoff exponencial do helper `retry()`:

```ts
const api = createApiClient({
  baseURL: import.meta.env.VITE_API_URL,
  retry: true, // política embutida
});

const users = await api.get<User[]>("/users"); // repete sozinho se der 503
```

**Vem desligado**, e ligar não é obrigatório: sem `retry`, o cliente falha na primeira tentativa, exatamente como antes.

A política embutida é conservadora de propósito:

| Repete | Não repete |
| ------ | ---------- |
| `GET`, `HEAD`, `OPTIONS` | `POST`, `PUT`, `PATCH`, `DELETE` |
| Falha de rede (status `0`), `408`, `425`, `429`, qualquer `5xx` | `400`, `401`, `403`, `404`, `422` — qualquer outro `4xx` |

!!! danger "Escrita nunca repete sozinha"
    Um `POST` repetido pode cobrar duas vezes, criar dois pedidos, disparar dois webhooks. `PUT` e `DELETE` são idempotentes no papel, mas um backend que registra ou fatura por chamada ainda vê duas — por isso ficam de fora também.

    Para repetir uma escrita, torne-a idempotente com [`generateIdempotencyKey`](#generateidempotencykey) e passe seu próprio `shouldRetry`:

    ```ts
    const key = generateIdempotencyKey(); // uma vez, fora do loop

    const api = createApiClient({
      baseURL,
      headers: { "Idempotency-Key": key },
      retry: { shouldRetry: (error) => isApiError(error) && error.status >= 500 },
    });
    ```

    Um `shouldRetry` seu **substitui a política inteira**, checagem de método incluída — é esse o ponto de escape.

Repetir um `400` ou um `403` não conserta payload errado nem permissão que o usuário não tem: só gasta o tempo dele pra mostrar o mesmo erro. Por isso o corte é por status, não "qualquer erro".

Detalhes que valem saber:

- A retentativa envolve a requisição **inteira**, refresh incluído. Uma tentativa que gasta o ciclo de 401 → refresh → repetição conta como uma tentativa só.
- **A repetição não troca de conta.** Com `getSessionEpoch` (o `auth.api` do `createTempestAuth` já tem), a sessão da primeira tentativa é a sessão da request. Se, durante o backoff, essa sessão acabou (`logout()`, com ou sem o `login()` seguinte) ou a repetição sairia com um token que a primeira tentativa não tinha (um `login()` no meio de uma request que saiu deslogada), a repetição **não é enviada** e a request rejeita com `SessionSupersededError`. Antes da correção (#643), a repetição de A saía com o bearer de B e resolvia na continuação que A começou — e, com um `shouldRetry` que repete escrita, o `POST` de A rodava na conta de B. Request com `skipAuth`, ou deslogada nas duas pontas, não carrega conta e segue repetindo. O ciclo de 401 tem outra regra para a request deslogada — repete com o token de um `login()` que já estava em voo —, e o porquê está em [Auth → Request deslogada e `login()` no meio](./auth.md#request-deslogada-e-login-no-meio-quando-a-repeticao-ganha-token). Um `SessionSupersededError` nunca é repetido, diga o `shouldRetry` o que disser.
- Cada tentativa carrega o seu próprio `X-Request-ID`, então o backend consegue distinguir as tentativas nos logs.
- `Retry-After` (em `429`/`503`) é respeitado e sobrepõe o backoff daquela tentativa.
- `retry: true` faz **3 tentativas no total** (a primeira + 2 repetições). `retry: { retries: N }` faz `N` no total, e `retries: 0` faz uma só — veja [o que `retries` conta](#o-que-retries-conta).
## Timeout e cancelamento

O cliente abandona uma requisição depois de **15 s** por default, e depois de **5 min** quando o body é `FormData`.

```ts
const api = createApiClient({
  baseURL: import.meta.env.VITE_API_URL,
  timeout: 15_000, // default
  uploadTimeout: 300_000, // default, aplicado quando o body é FormData
});

// Override por chamada, para o endpoint que não cabe em nenhum dos dois.
const report = await api.get("/relatorio-pesado", { timeout: 60_000 });

// `null` desliga — para stream ou long poll.
const stream = await api.get("/eventos", { timeout: null });
```

!!! danger "Antes disso não havia timeout nenhum"
    Uma conexão TCP que morre sem FIN **não devolve erro**: o browser segura a
    requisição por minutos, ou para sempre. Sem piso, o sintoma é spinner eterno
    exatamente na rede ruim que um SDK offline-first existe para sobreviver.

!!! tip "Por que upload tem timeout próprio"
    Upload binário não é uma requisição lenta, é outro tipo de requisição. Um
    timeout único obriga a escolher entre curto o bastante para proteger uma
    chamada normal e longo o bastante para terminar um arquivo — e 15 s corta o
    upload no meio do body, que o servidor precisa então interpretar como payload
    truncado.

    A detecção é o body ser `FormData`, o mesmo teste que já decide o
    `Content-Type`.

### Timeout vira `status: 0`, abort continua abort

Timeout chega como `ApiError` com `status: 0` — a mesma forma que o cliente já usava para "não chegou ao servidor". Isso não é detalhe de implementação, é o que faz a política de retry replicar um timeout **sem caso especial**: `isRetriableStatus(0)` é `true`.

Já um `abort` que **você** pediu propaga como `DOMException`, e portanto nunca é retentado — o `shouldRetry` embutido exige `TempestApiError`.

```ts
const controller = new AbortController();
const pending = api.get("/lento", { signal: controller.signal });
controller.abort(); // rejeita com DOMException, sem retentar
```

!!! check "`signal` sempre funcionou — só não estava documentado"
    `RequestOptions` estende `Omit<RequestInit, "body">`, então `signal` era aceito
    e repassado ao `fetch` desde sempre. Ninguém tinha como descobrir: não
    aparecia na interface e não estava em nenhuma doc. Agora está declarado
    explicitamente, o que para o compilador é redundante e para quem lê não é.

    O caso que isso resolve é o react-query: passe o `signal` que a `queryFn`
    recebe e a requisição é cancelada em unmount e em refetch.

    ```tsx
    useQuery({
      queryKey: ["pedidos"],
      queryFn: ({ signal }) => api.get("/pedidos", { signal }),
    });
    ```

- Precisa de retentativa em uma chamada específica, não no cliente todo? O helper [`retry`](#retry-backoff-exponencial) continua ali, e agora usa a **mesma** classificação de status.

## `parseResponse`

Valida payload com zod. Em um **build de desenvolvimento**, mostra exatamente qual campo divergiu (contract drift) e o payload cru que chegou. Em **qualquer outro build**, uma mensagem genérica — a estrutura interna e o corpo da resposta não vazam pra tela do usuário nem pro seu error tracker.

```ts
import { parseResponse } from "tempest-react-sdk";
import { z } from "zod";
import { api } from "./api";

const userSchema = z.object({ id: z.string(), name: z.string() });

const raw = await api.get<unknown>("/users/me");
const user = parseResponse(userSchema, raw, "GET /users/me");
// user: { id: string; name: string } — tipado a partir do schema
```

!!! tip "O 3º argumento é o contexto"
    Passe sempre um label como `"GET /users/me"`. Ele aparece na mensagem de erro de dev e torna trivial localizar qual endpoint quebrou o contrato.

!!! check "Em app Vite o relatório liga sozinho — medido"
    Esta página afirmava o contrário até 07/09/2026: que o Vite **não substitui** `process.env.NODE_ENV` e que o relatório ficava inalcançável sob `vite dev` sem o `setDevBuild`. Medido num app de sondagem, com o SDK instalado das duas formas (tarball empacotado, que o Vite pré-bundla; e link `file:`, que ele não pré-bundla), lendo de volta o módulo que o dev server **serviu**:

    | Vite | `vite dev` | `vite build` |
    | --- | --- | --- |
    | 5.4.21, 6.4.3, 7.3.6 | virou `true` | virou `false` |
    | 8.2.2 | `"development" !== "production"` | virou `false` |

    Ou seja: o `isDevBuild()` do SDK responde certo sozinho no Vite, em dev e em produção. A crença errada sobreviveu por releases porque a expressão **não** é substituída no console do browser — que é justamente onde é natural ir conferir.

!!! warning "Onde o `setDevBuild` continua sendo necessário"
    No que nenhum bundler compila e no que ninguém configura:

    - código que nenhum bundler transformou — service worker registrado como arquivo próprio, `<script type="module">` puro. Ali a leitura lança de verdade (`process` não existe em runtime) e o SDK responde `false`;
    - build de staging/QA que **esquece** de definir `NODE_ENV=production`: a detecção automática responde `true` e o `parseResponse` embute `JSON.stringify(raw)` numa mensagem que usuário real vê. `setDevBuild(false)` fecha isso;
    - teste que quer o outro ramo, e devolve com `setDevBuild(undefined)` na saída.

    ```ts
    import { setDevBuild } from "tempest-react-sdk";

    setDevBuild(false); // staging que fala com dado real
    ```

!!! note "Por que o SDK não lê `import.meta.env.DEV` sozinho"
    Porque o Vite substituiria essa expressão ao compilar **o pacote**, e o artefato publicado carregaria a constante para sempre — cada guarda atrás dela viraria código morto que nenhum app consegue religar. É por isso que o override é um parâmetro, e não uma detecção mais esperta.

    O default quando a leitura lança é `false` de propósito: o relatório embute `JSON.stringify(raw)`, o corpo inteiro da resposta. Chutar `true` num contexto que não consegue provar vazaria payload numa string de erro de produção — silêncio é o default seguro.

!!! warning "A detecção automática compara com `production`, não com `development`"
    A checagem é `NODE_ENV !== "production"`, não uma lista de nomes conhecidos de dev. Um build de staging ou de QA que esquece de definir `NODE_ENV=production` cai no lado de desenvolvimento — e aí a mensagem de erro carrega `JSON.stringify(raw)`, o corpo inteiro da resposta. Se esse build fala com dados reais, defina `NODE_ENV=production` nele.

## `uploadWithProgress`

`fetch` não reporta upload progress no navegador — esse helper usa `XMLHttpRequest` por baixo, mantendo o mesmo contrato de erro do `createApiClient` (lança `ApiError`).

```tsx
import { useState } from "react";
import { uploadWithProgress } from "tempest-react-sdk";
import { useAuthStore } from "./auth-store";

export function AvatarUpload() {
  const [progress, setProgress] = useState(0);

  async function handleFile(file: File) {
    const formData = new FormData();
    formData.append("file", file);
    const controller = new AbortController();

    const result = await uploadWithProgress<{ url: string }>({
      url: `${import.meta.env.VITE_API_URL}/uploads`,
      method: "POST",
      body: formData,
      getToken: () => useAuthStore.getState().token,
      onProgress: ({ fraction }) => fraction !== null && setProgress(Math.round(fraction * 100)),
      signal: controller.signal,
    });

    console.log("URL final:", result.url);
  }

  return (
    <label>
      <input type="file" onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />
      <progress value={progress} max={100} />
    </label>
  );
}
```

`onProgress` recebe `{ loaded, total, fraction, lengthComputable }`. `fraction` é `null` quando o tamanho total é desconhecido. Abortar via `signal` rejeita com `DOMException("Aborted")`.

!!! tip "`credentialOrigin` quando a API está em outra origem"
    Este helper não tem `baseURL` de onde deduzir um escopo, então desde a **0.82.0** o escopo padrão é a **origem da própria página** (`location.origin`): o `Authorization` vai para uma `url` relativa ou da mesma origem, e não vai para nenhuma outra. API em outra origem — ou um storage que precisa do token — se declara:

    ```ts
    await uploadWithProgress({
      url: urlAssinadaQueAApiDevolveu,
      body: form,
      getToken: () => auth.getToken(),
      credentialOrigin: import.meta.env.VITE_API_URL,
      trustedOrigins: ["https://storage.exemplo.com"],
    });
    ```

    Até a 0.81.0, sem `credentialOrigin` o header ia para onde a `url` apontasse — inclusive uma URL assinada que veio de um corpo de resposta. A opção `csrf` segue exatamente o mesmo escopo. Os `headers` que você passa aqui são da chamada e vão para a `url` dela.

### A resposta é da sessão que enviou (0.88.0)

Um upload demora — e a sessão pode trocar enquanto ele sobe. A resposta que chega depois de `logout()` + `login(B)` é de **A**: a URL do arquivo de A, ou o envelope de erro de A. Até a 0.87.0 ela resolvia (ou rejeitava com o `TempestApiError` de A) já na continuação de B: o `onSuccess` gravava a URL de A no cache de B (#642). Desde a **0.88.0**, um upload que saiu com token de `getToken` e cuja sessão mudou antes de a resposta chegar rejeita com `SessionSupersededError`, sucesso ou erro — o mesmo contrato do [`createApiClient`](#createapiclient) com `getSessionEpoch` (#609).

Com o `createTempestAuth`, passe o **próprio** `auth.getToken`: o upload lê dele a sessão do preset, sem opção nenhuma. Um wrapper (`() => auth.getToken()`) é outra função e não carrega sessão — passe `sessionKey: auth.sessionKey` junto; num build de desenvolvimento, o wrapper sem `sessionKey` gera um `console.warn` (uma vez por getter, #657). Fora do preset, `sessionKey` aceita qualquer getter que mude quando a sessão troca e fique parado quando o token gira (o id do usuário, por exemplo):

```ts
import { SessionSupersededError, createTempestAuth, uploadWithProgress } from "tempest-react-sdk";

export const auth = createTempestAuth({ baseURL: "https://api.exemplo.com" });

export async function enviarAvatar(arquivo: File): Promise<string | null> {
  try {
    const { url } = await uploadWithProgress<{ url: string }>({
      url: "/api/avatar",
      body: arquivo,
      getToken: auth.getToken,
    });
    return url;
  } catch (error) {
    if (error instanceof SessionSupersededError) return null;
    throw error;
  }
}
```

O `SessionSupersededError` é um abort, não uma falha: `isAbortLikeError` o reconhece, `describeApiError` devolve `""` para ele e os componentes do SDK não mostram nada — veja [Abort não é erro](#abort-nao-e-erro-isabortlikeerror). Upload que saiu **sem** token não diz nada sobre conta nenhuma e continua resolvendo; um refresh do token durante o upload não muda a sessão e também resolve.

Medido em `src/http/upload-with-progress.session.test.ts` (`npx vitest run src/http/upload-with-progress.session.test.ts`): na `main` b3b9337, 10 dos 16 casos falhavam — nos dois transportes (XHR e `redirect: "error"`), a resposta de A depois da troca resolvia com `{ url: "/files/of-A" }` ou rejeitava com o envelope de A.

### Redirect no `uploadWithProgress` (0.83.0)

Um `XMLHttpRequest` segue todo redirect, e não existe opção para impedir. Medido no Chrome 150 (#570) com o `uploadWithProgress` empacotado por esbuild: página e `url` em `127.0.0.1:5470`, que responde `301`/`302`/`303`/`307`/`308` para `localhost:5471`, que ecoa os headers com CORS. Nos cinco códigos o outro host recebeu o `X-Api-Key` dos `headers` e o `X-CSRF-Token` do SDK — e, no `307`/`308`, o corpo inteiro (2048 B). Só o `Authorization` o navegador tirou. E o upload **resolvia** com a resposta do outro host, como se fosse a da sua API.

Remedido em 14/11/2026 nos três motores do Playwright, agora com o `dist/` da 0.83.0 (`npm run build`, `dist/http/upload-with-progress.js` importado pela página): mesma montagem, em `127.0.0.1:5540` → `localhost:5541`, com `X-Api-Key` nos `headers`, `getToken` e `csrf: true`. Chromium 153, Firefox 155 e WebKit 26.6 se comportam igual: no padrão, os cinco códigos levaram `X-Api-Key` e `X-CSRF-Token` ao outro host (e os 2048 B no `307`/`308`), nenhum levou o `Authorization`, e os cinco rejeitaram com `REDIRECT_REFUSED`; com `redirect: "error"`, **0** requisições ao outro host nos 15 casos. Não é peculiaridade do Chrome: é o XHR.

O que dá para fazer depende do que você precisa:

| | `redirect: "follow"` | `redirect: "error"` |
| --- | --- | --- |
| Transporte | XHR | `fetch` com `redirect: "manual"` |
| Progresso | byte a byte | uma vez, quando o servidor confirma o corpo inteiro |
| Redirect para outra origem | seguido; os `headers` chegam lá | recusado antes de sair — **0** requisições ao outro host nos 5 códigos (medido) |
| Resposta de outra origem | rejeita com `REDIRECT_REFUSED` (desde a 0.83.0; antes resolvia com ela) | não acontece |
| Redirect de mesma origem (`307` de barra final) | seguido | rejeita com `REDIRECT_REFUSED` |

Progresso e recusa de redirect juntos não existem no navegador: um corpo de `fetch` em stream reportaria progresso, mas o Chrome recusa stream por HTTP/1.1 (`TypeError: Failed to fetch`, medido) e Firefox e Safari não suportam. Por isso quem pede progresso continua no XHR — progresso é o motivo deste helper existir — e o SDK garante o que consegue: a resposta de outro host nunca vira o resultado, então ele não entrega ao app uma URL para gravar.

#### O padrão escolhe pelo `onProgress` (0.84.0)

Sem `redirect` na chamada, o helper decide:

| `headers` fixos | `onProgress` | Padrão |
| --- | --- | --- |
| algum além de `Authorization`, `X-Request-ID`, `Content-Type` e `X-CSRF-Token` | não | `"error"` |
| algum além desses | sim | `"follow"` |
| nenhum, ou só esses | qualquer | `"follow"` |

O XHR só compra progresso, e o vazamento é o preço dele. Quem não pediu progresso pagava esse preço à toa, então os `headers` fixos dele ganham o mesmo tratamento que o `createApiClient` (#560) e o `createResumableUpload` (#568) já davam. O `X-CSRF-Token` fica de fora pelo motivo do `createApiClient`: ele vai em todo `POST` de sessão por cookie, que é justamente o caso do `307` de barra final, e sozinho não autentica nada. Medido no `dist/` deste branch, na mesma montagem acima, com `X-Api-Key` e sem `onProgress`: **0** requisições ao outro host nos 5 códigos, em Chromium 153, Firefox 155 e WebKit 26.6, todos rejeitando com `REDIRECT_REFUSED`; com `onProgress`, o comportamento de antes (header lá, resposta recusada).

!!! warning "Breaking: `307` de barra final com `headers` fixos e sem `onProgress`"
    Nessa combinação, um redirect de **mesma origem** — o `307` que o FastAPI responde para `/api/reports` → `/api/reports/` — passa a rejeitar com `REDIRECT_REFUSED`: o navegador devolve o redirect parado como resposta opaca, sem `Location` legível, e não dá para distingui-lo de um para outro host. Corrija a URL (com a barra final), ou siga de propósito com `redirect: "follow"`. Um `redirect` passado na chamada sempre vence.

Quando os `headers` levam uma credencial, o servidor da `url` pode redirecionar e você **quer** progresso, troque o progresso pela garantia explicitamente:

```ts
import { uploadWithProgress } from "tempest-react-sdk";

export async function sendReport(
  file: File,
  apiKey: string,
  onDone: (fraction: number | null) => void,
): Promise<unknown> {
  return uploadWithProgress({
    url: "/api/reports/",
    body: file,
    headers: { "X-Api-Key": apiKey },
    onProgress: (event) => onDone(event.fraction),
    redirect: "error",
  });
}
```

Credencial de usuário vai melhor pelo `getToken`: o navegador tira o `Authorization` num redirect entre origens, e o `"follow"` com progresso continua seguro para ele.

## Upload direto com teto — `uploadPresignedPost`

Mandar o arquivo **direto para o storage** (S3/MinIO) tira o upload do caminho da
API. O `PUT` pré-assinado faz isso, mas **não limita tamanho**: quem tem a URL
manda 5 GB. O `POST` pré-assinado do `tempest-fastapi-sdk` **0.331.0** carrega
uma política assinada com teto (`max_bytes`), tipo e chave — e o storage recusa o
que sair dela.

A rota do seu serviço devolve o formulário — no backend, ele sai de `SubjectObjectStorage.presign_post(...)` ou `presigned_post_policy(...)` ([receita do `tempest-fastapi-sdk`](https://mauriciobenjamin700.github.io/tempest-fastapi-sdk/recipes/subject-data/), seção "Teto aplicado pelo próprio store"):

```json
{ "url": "https://storage.exemplo.com/bucket", "fields": { "key": "...", "Content-Type": "image/jpeg", "policy": "...", "x-amz-signature": "..." }, "max_bytes": 5242880 }
```

E o front envia:

```tsx
import { useState } from "react";
import { createApiClient, describeApiError, uploadPresignedPost } from "tempest-react-sdk";
import type { PresignedPost } from "tempest-react-sdk";

const api = createApiClient({ baseURL: "https://api.exemplo.com", getToken: () => null });

export function EnviarAvatar() {
    const [progresso, setProgresso] = useState(0);
    const [erro, setErro] = useState<string | null>(null);

    async function enviar(arquivo: File) {
        setErro(null);
        try {
            const formulario = await api.post<PresignedPost>("/avatars/upload-form");
            await uploadPresignedPost(formulario, arquivo, {
                onProgress: ({ fraction }) => fraction !== null && setProgresso(fraction),
            });
        } catch (e) {
            setErro(
                describeApiError(e, "Não deu para enviar.", {
                    codes: {
                        FILE_TOO_LARGE: "A imagem passa de 5 MB.",
                        SIGNED_URL_EXPIRED: "O link expirou. Tente de novo.",
                    },
                }),
            );
        }
    }

    return (
        <label>
            <input type="file" onChange={(e) => e.target.files?.[0] && enviar(e.target.files[0])} />
            <progress value={progresso} max={1} />
            {erro && <p role="alert">{erro}</p>}
        </label>
    );
}
```

O que o usuário vê:

- escolhe uma foto de 6 MB → **"A imagem passa de 5 MB."** na hora, e nenhuma requisição sai para o storage;
- deixa a tela parada além da validade da política e envia → **"O link expirou. Tente de novo."** (o `403` do S3 virou `SIGNED_URL_EXPIRED`);
- envia uma foto de 2 MB → a barra vai a 100% e a promessa resolve (`204` do S3).

O que o helper garante:

- **Formulário no formato do S3**: todos os `fields` na ordem e o arquivo **por último**, no campo `file` — o S3 ignora o que vem depois do arquivo.
- **Nenhuma credencial vai junto**: sem `Authorization`, sem `X-CSRF-Token`, sem `X-Request-ID`, sem cookie. A `url` é o host do storage, fora da origem da API, e a assinatura nos `fields` é toda a autorização. Sem header customizado a requisição também não depende de preflight CORS.
- **Arquivo acima de `max_bytes` é recusado antes de sair**, com o mesmo `413 FILE_TOO_LARGE` que o servidor daria — sem gastar o upload.
- **Um erro só, qualquer que seja o backend.** O serviço troca entre S3 e storage local por settings, então o front não sabe quem respondeu:

| Resposta do storage | `TempestApiError` |
| --- | --- |
| S3 `400` XML `EntityTooLarge` · local `413 FILE_TOO_LARGE` | `413`, `code: "FILE_TOO_LARGE"` |
| S3 `400` XML `EntityTooSmall` · local `400 FILE_TOO_SMALL` | `400`, `code: "FILE_TOO_SMALL"` |
| S3 `403` XML `AccessDenied` (condição da política) · local `403 SIGNED_URL_INVALID` | `403`, `code: "SIGNED_URL_INVALID"` |
| S3 `403` XML `AccessDenied` "Policy expired" · local `403 SIGNED_URL_EXPIRED` | `403`, `code: "SIGNED_URL_EXPIRED"` |
| S3 `204` sem corpo | sucesso |

!!! info "De onde vem a tabela"
    As respostas do S3 foram medidas contra MinIO `RELEASE.2025-04-22T22-12-26Z`,
    postando do Chrome a partir de outra origem: o corpo XML do erro é legível
    (o MinIO manda header CORS no erro), e política vencida e condição quebrada são
    ambas `AccessDenied` — só a mensagem as separa. O código do S3 que não está na
    tabela (`NoSuchBucket`, …) chega como `code`, com a `Message` em `detail`.

!!! warning "O `PUT` pré-assinado não limita tamanho"
    Se o arquivo tem teto, use o `POST`. Um `PUT` pré-assinado aceita qualquer
    tamanho; checar no front é conveniência, não garantia.

!!! tip "Comprimir antes"
    Imagem grande? Comprima antes de enviar ([Imagens](./imaging.md)) — o teto é
    conferido sobre o `Blob` que você passar.

## `retry` — backoff exponencial

Reexecuta uma factory async com delays crescentes (`initialDelay` dobrando a cada tentativa, limitado por `maxDelay`):

```ts
import { retry } from "tempest-react-sdk";
import { api } from "./api";
import type { ApiError } from "tempest-react-sdk";

const data = await retry(() => api.get("/flaky-endpoint"), {
  retries: 5, // 5 tentativas no total: a primeira + 4 repetições
  initialDelay: 300,
  maxDelay: 10_000,
  // Não retentar erros de cliente (4xx) — só falhas transitórias
  shouldRetry: (error) => (error as ApiError).status >= 500,
  onRetry: ({ attempt, delay }) => console.warn(`Tentativa ${attempt} em ${delay}ms`),
});
```

### O que `retries` conta

`retries` é o **total de tentativas**, a primeira incluída — não o número de repetições depois dela. O default é `3`: uma chamada e até duas repetições.

| `retries` | Tentativas |
| --------- | ---------- |
| omitido ou `NaN` | 3 |
| `5` | 5 |
| `1` | 1 |
| `0` ou negativo | 1 |
| `2.5` | 2 (arredonda pra baixo) |

A primeira tentativa **sempre** acontece: `retries: 0` desliga a repetição, e a promise rejeita com o erro daquela tentativa.

??? info "Por que total, e não repetições"
    O nome sugere "repetições", mas toda superfície que repassa o valor sempre contou total: a opção `retry` do `createApiClient`, o `createResumableUpload` ("5 tentativas") e o `retries` do `lazyWithRetry`. Trocar para repetições somaria uma request a todo chamador que passa um número — e nenhuma troca de default esconde isso. Até a 0.77.0, `retries: 0` (e qualquer negativo) não chamava a factory nenhuma vez e rejeitava com `undefined` (#486).

!!! note "O default já evita retentar o que não vai melhorar"
    Você **não precisa** escrever o `shouldRetry` do exemplo acima. Sem ele, o
    default replica qualquer erro que não tenha forma de erro de API — falha de
    transporte não tem status pra julgar — e, para os que têm, só os status que
    `isRetriableStatus` aceita: falha de rede (`0`), `408`, `425`, `429` e qualquer
    `5xx`. Um 403 ou 422 falha de primeira.

!!! tip "`isRetriableStatus` — a política, reutilizável"
    A lista é exportada, então um `shouldRetry` seu estende a política em vez de
    reescrevê-la:

    ```ts
    import { isApiError, isRetriableStatus, retry } from "tempest-react-sdk";

    const data = await retry(() => api.post("/import", { body }), {
      shouldRetry: (error) =>
        isApiError(error) &&
        (isRetriableStatus(error.status) || error.code === "IMPORT_LOCKED"),
    });
    ```

    Ela é a **única** dona dessa decisão: o cliente, o default das queries e este
    helper leem daqui. Eram três listas, e a das queries estava sem o `425` — o
    mesmo `425 Too Early` era retentado por um caminho e não pelo outro.

## `usePoll` — polling com guarda de overlap

Chama uma factory async num intervalo fixo, pulando ticks enquanto a chamada anterior não terminou. Ideal pra acompanhar o status de um job:

```tsx
import { encodeIdSegment, usePoll } from "tempest-react-sdk";
import { api } from "./api";

interface Job {
  id: string;
  status: "pending" | "done" | "failed";
}

export function JobStatus({ jobId }: { jobId: string }) {
  const { data, loading, error, stop } = usePoll<Job>(() => api.get<Job>(`/jobs/${encodeIdSegment(jobId)}`), {
    interval: 3000,
    stopWhen: (job) => job.status !== "pending",
    onError: (err) => console.error(err),
  });

  if (loading && !data) return <p>Verificando…</p>;
  if (error) return <p>Erro ao consultar job.</p>;
  return (
    <div>
      Status: {data?.status}
      <button onClick={stop}>Parar</button>
    </div>
  );
}
```

`usePoll` também devolve `start()` pra retomar manualmente, e aceita `disabled` pra pausar sem desmontar.

## `generateIdempotencyKey`

Gera um UUID v4 pra usar no header `Idempotency-Key`. Mande o **mesmo** valor em retries de uma operação que não pode rodar duas vezes (cobrança, criação de pedido):

```ts
import { generateIdempotencyKey } from "tempest-react-sdk";
import { api } from "./api";

const key = generateIdempotencyKey();

await api.post("/orders", {
  body: { items },
  headers: { "Idempotency-Key": key },
});
```

!!! warning "Gere a key uma vez por operação, não por tentativa"
    Se você gerar uma key nova a cada retry, o servidor trata cada chamada como nova e a proteção some. Crie a key **antes** do loop de retry e reutilize.

## Erros

`ApiError = { status, detail, body }`. Sempre lance — não retorne resultado falsy. UIs podem reagir por `status`:

```ts
import type { ApiError } from "tempest-react-sdk";
import { api } from "./api";

try {
  await api.get("/users/me");
} catch (err) {
  const error = err as ApiError;
  if (error.status === 403) toast.error("Sem permissão");
  else toast.error(error.detail);
}
```

!!! info "`error.fields` — o campo culpado, venha ele em lista ou em chave"
    Um erro de validação **do FastAPI cru** chega como `detail: [{ loc, msg, type }]`, e o cliente monta duas coisas dessa lista:

    - **`error.fields`** — `{ email: "Field required", "items.0.price": "Input should be greater than 0" }`, indexado pelo caminho do campo, que é o que um formulário precisa. O prefixo de `loc` que só nomeia a parte da requisição (`body`, `query`, `path`, `header`, `cookie`) é descartado. Campo repetido mantém a primeira mensagem — input mostra um erro por vez.
    - **`error.detail`** — a mesma coisa achatada numa linha, para log. Carrega caminho de campo e a redação do validador; é texto de desenvolvedor.

    Um backend em cima do [`tempest-fastapi-sdk`](https://mauriciobenjamin700.github.io/tempest-fastapi-sdk/) manda essa lista só enquanto não assume o handler. Assumindo, ele nomeia o campo numa **chave** ao lado da mensagem — e o `fields` também lê essas, nesta ordem:

    | Onde o campo vem | Exemplo de corpo | Quem manda |
    | --- | --- | --- |
    | `detail[].loc` | `{ "detail": [{ "loc": ["body", "email"], "msg": "Field required" }] }` | FastAPI cru (`RequestValidationError` sem handler próprio) |
    | `detail.field` | `{ "detail": { "detail": "Cidade não encontrada…", "field": "city" } }` | `AppException` / `ValidationException` com dict de mensagem |
    | `field` | `{ "detail": "Value error, … for field 'phone' in 'body'", "field": "phone" }` | handler de `RequestValidationError` que achata a lista |
    | `details.field` | `{ "detail": "Coluna inválida", "details": { "field": "criado_em" } }` | saco de contexto do `AppException` |

    Quando o campo vem por chave, o valor em `fields` é **a mesma frase** que está em `error.detail` — o backend mandou uma mensagem só, e ela agora sabe a qual input pertence. A lista ganha de todas as chaves; `details` responde por último, porque é um saco de contexto genérico e o `field` dele pode ser sobre algo que nem existe na tela (uma coluna de ordenação, por exemplo).

    ```ts
    import { isApiError } from "tempest-react-sdk";

    try {
      await api.post("/users", { body: form });
    } catch (err) {
      if (isApiError(err) && err.fields) {
        for (const [field, message] of Object.entries(err.fields)) {
          setError(field, { message });
        }
      }
      toast.error(describeApiError(err, "Não foi possível salvar"));
    }
    ```

    Sem `fields` isso exigia varrer `error.body` com um cast — parsear de volta a linha que o próprio SDK montou.

!!! warning "Não jogue o `detail` de um 422 na tela"
    `"items.0.price: Input should be greater than 0"` numa interface em pt-BR é meia frase em inglês nomeando estrutura interna. É por isso que o `describeApiError` **não** repassa o `detail` quando `fields` está preenchido: ele devolve a frase de validação ("Confira os campos destacados e tente de novo.", traduzível por `tempest.error.validation`), e as mensagens por campo ficam onde servem — nos inputs.

    **Com uma exceção: a rejeição que nomeia um único campo e cuja mensagem é o próprio `detail`.** Aí o `detail` vai para a tela. Não é um palpite sobre o texto — é identidade: o SDK preenche uma entrada única a partir do `detail` só para o envelope achatado de um backend `tempest-fastapi-sdk`, onde o servidor escreveu **uma frase pronta sobre um campo** ("CPF ou CNPJ inválido"). A string mostrada é exatamente a que já está em `error.fields`, então nada é inventado e nada se perde.

    A linha montada pelo FastAPI nunca chega nesse ramo: ela vem da **lista** `detail`, e as entradas de `fields` ali são as mensagens por issue, não o `detail`.

    Para forçar a frase fixa mesmo nesse caso, `useDetail: false`. Passar `validation` **não** desliga a exceção, de propósito — o `useDescribeApiError` sempre passa `validation` (traduzida ou no default), então tratá-la como override faria o ramo nunca rodar em componente nenhum.

### Do erro tipado para a frase na tela — `describeApiError`

O `try/catch` acima escreve a frase à mão, e todo app escreve o mesmo funil — errando sempre no mesmo lugar: a requisição que **não chegou** ao servidor tem `status === 0`, e sem tratamento ela vira "erro 0" na tela.

```ts
import { describeApiError } from "tempest-react-sdk";

try {
  await api.get("/pedidos");
} catch (error) {
  toast.error(describeApiError(error, "Não foi possível carregar os pedidos"));
}
```

A ordem do funil:

0. **Abort** — `AbortError`, `SessionSupersededError`, `ResumableUploadSupersededError` → `""`, ou seja, **não mostre nada**. Veja [Abort não é erro](#abort-nao-e-erro-isabortlikeerror).
1. **`codes[error.code]`** — a frase que **você** escreveu pra aquele caso do backend. Ganha de todo o resto: nada que o funil deduz bate uma frase escrita por quem conhecia o contrato e a tela.
2. **Requisição que não chegou** — `status === 0`, ou um erro qualquer com o browser se declarando offline → frase de offline.
3. **Erro que nomeia campos** — `error.fields` preenchido → frase de validação, **não** o `detail`. É o 422 do FastAPI, cujo `detail` é técnico. A exceção é a rejeição que nomeia **um único** campo cuja mensagem é o próprio `detail`: ali o `detail` é devolvido, porque é a mesma string que `fields` carrega. As mensagens por campo continuam em `fields` nos dois casos.
4. **`detail` do backend** — o texto mais específico disponível, e já escrito para uma pessoa.
5. **`fallback`**, com `(HTTP <status>)` anexado quando há status — o print no chamado de suporte carrega o único dado que o dev precisa.

### Abort não é erro — `isAbortLikeError`

Três erros do SDK não são falha de nada que a pessoa fez: o `AbortError` (o app cancelou a request — `AbortController`, query cancelada), o `SessionSupersededError` (a sessão que começou a operação acabou antes de ela terminar — `auth.api`, [`withSession`](./auth.md#amarrar-uma-promise-a-sessao-withsession), `uploadWithProgress`) e o `ResumableUploadSupersededError` (a conta trocou no meio de um [upload resumível](./resumable-upload.md)). Nos três, ou a pessoa pediu a parada, ou ela não é mais a pessoa para quem a operação era. Não há o que mostrar.

Até o #895 o funil não sabia disso: os três caíam no `fallback` — e, com o navegador offline, na frase de offline. Medido com `npx vitest run src/http/abort-like-error.test.tsx` na `main` anterior: `describeApiError(erro, "Falhou")` devolvia `"Falhou"` para os três (e para o `AbortSignal.abort().reason`), e cada app precisava lembrar do filtro. Agora o funil devolve `""` para eles, antes de qualquer outro passo:

```ts
import { SessionSupersededError, describeApiError, isAbortLikeError } from "tempest-react-sdk";

describeApiError(new SessionSupersededError(), "Falhou"); // ""
describeApiError(new DOMException("Aborted", "AbortError"), "Falhou"); // ""
describeApiError(new DOMException("t", "TimeoutError"), "Falhou"); // "Falhou"
isAbortLikeError(new SessionSupersededError()); // true
```

O retorno continua `string`, então nenhum chamador deixa de compilar — e `""` já é "não mostre nada" nos destinos de sempre:

| Destino | Com um abort |
| --- | --- |
| `toast.error(describe(error, …))` do `useToast()` | toast sem título, texto nem ícone não aparece |
| `{mensagem && <Alert description={mensagem} />}` | `""` é falso, nada renderiza |
| `<ErrorState error={query.error} description={describe(query.error, …)} />` | com `error`, o `ErrorState` não renderiza nada |
| `AuthForm` | sem `Alert`; o `onError` ainda recebe o erro |
| `DataTable` com `onCellChange` | a célula volta ao valor anterior, sem mensagem |
| `useErrorHandler()` | o abort não sobe para o `ErrorBoundary` |

Quando a decisão precisa vir **antes** do funil — pular um `setState`, não registrar no Sentry —, use `isAbortLikeError(error)`:

```ts
import { createApiClient, describeApiError, isAbortLikeError } from "tempest-react-sdk";

const api = createApiClient({ baseURL: "https://api.exemplo.com" });

export async function salvar(pedido: { id: string }, avisar: (frase: string) => void): Promise<void> {
  try {
    await api.post("/pedidos", { body: pedido });
  } catch (error) {
    if (isAbortLikeError(error)) return;
    avisar(describeApiError(error, "Não foi possível salvar o pedido"));
  }
}
```

!!! note "`TimeoutError` não é abort"
    Uma request abandonada por `AbortSignal.timeout()` **falhou**, e a pessoa precisa saber. O `timeout` do próprio cliente já rejeita com `TempestApiError` de `status: 0`, que vira a frase de offline. O reconhecimento é pelo `name` do erro, não por `instanceof`: uma segunda cópia do SDK no bundle (ESM ao lado de CJS) e um `DOMException` de outro realm também são reconhecidos.

### `codes` — o `switch` que todo app reescrevia

O cliente já entrega o `code` do backend no `ApiError`, mas sem um lugar pra ele cada app escreve o mesmo `switch` pra virar frase no idioma dele:

```ts
import { describeApiError } from "tempest-react-sdk";

try {
  await api.post("/services/1/candidates", { body: payload });
} catch (error) {
  toast.error(
    describeApiError(error, "Não foi possível se candidatar", {
      codes: {
        SERVICE_FULL: "Este serviço atingiu o limite de vagas.",
        CANDIDATE_ALREADY_EXISTS: "Você já se candidatou a este serviço.",
      },
    }),
  );
}
```

Código que o catálogo não conhece simplesmente segue o funil. Sem `codes`, nada muda.

### `statuses` — a frase para a falha sem corpo útil

`codes` traduz o que o backend nomeou. **`statuses` cobre o que ele não nomeou** — e o caso concreto é o `403` de rota restrita a admin: o corpo vem com `detail` genérico (ou vazio), então o funil caía no fallback e o administrador lia "Não foi possível carregar", quando a informação que resolve a dúvida dele é que a listagem é restrita.

```ts
describeApiError(error, "Não foi possível carregar os relatos.", {
  codes: { PLAN_REQUIRED: "Esta tela exige plano PRO ativo." },
  statuses: { 403: "Listagem restrita a administradores." },
});
```

A precedência é declarada:

1. `codes[error.code]` — a frase mais específica, escrita por quem conhece o contrato.
2. `statuses[error.status]` — a frase para a classe de falha.
3. offline, validação, `detail` do servidor, `fallback` — como antes.

`statuses` **vence o `detail`** de propósito: um `detail` genérico emitido pelo framework é pior que a frase que o app escreveu para aquele status. Sem `statuses`, nada muda.

!!! warning "Mapear `0` é permitido — e assume o timeout junto"
    Um `statuses: { 0: … }` vence a frase de offline, porque é o mapa explícito do caller e a opção `offline` já existe para reescrever aquela frase. Lembre que `status: 0` cobre **duas** coisas: a requisição que não chegou ao servidor e a que o próprio cliente abandonou no timeout. Quem mapeia o `0` está escrevendo uma frase para as duas.

!!! tip "`useDetail: false` quando o `detail` é pra desenvolvedor"
    Alguns backends escrevem o `detail` pro log, não pra tela — ou ele ecoa interno. Com `useDetail: false` o passo 4 é pulado e o resultado é sempre uma frase sua, a de offline, a de validação, ou o `fallback` com `(HTTP <status>)`. As frases de offline e validação continuam valendo: elas são do SDK, não do backend.

    É também o jeito de recusar a sentença de campo único descrita acima: com `useDetail: false`, uma rejeição de campo único volta a mostrar a frase de validação.

!!! check "A cauda `for field '…' in '…'` é aparada"
    Um backend `tempest-fastapi-sdk` achata o erro de campo em `"CPF ou CNPJ inválido for field 'cpf_cnpj' in 'body'"` — frase pronta na sua língua com uma oração em inglês colada no fim. Ela não traz nada de novo: os mesmos dois valores chegam como `field` e `location`, que é de onde `error.fields` os lê. O SDK apara a cauda ao montar o `ApiError`, então `detail` e `fields` já vêm limpos.

    O aparo só dispara quando a cauda nomeia **o campo que o envelope resolveu**. Uma cauda que nomeia outro campo é outro formato, ou uma frase que genuinamente se lê assim — nos dois casos, texto que o SDK não tem como atribuir e por isso não apaga.

Duas superfícies, mesmo funil:

| | Quando usar |
| --- | --- |
| `describeApiError(error, fallback, options?)` | Função pura. Roda em interceptor, logger, qualquer lugar fora da árvore React. |
| `useDescribeApiError()` | Hook. Resolve a frase fixa pelo `I18nProvider` ativo; devolve `(error, fallback, options?) => string`, com as mesmas opções da função pura. |

```tsx
import { useDescribeApiError } from "tempest-react-sdk";

const describe = useDescribeApiError();
const { mutate } = useMutation({
  mutationFn: salvar,
  onError: (error) => toast.error(describe(error, "Não foi possível salvar")),
});
```

!!! info "O hook não duplica o funil — ele só entrega as strings"
    `useDescribeApiError` chama a função pura. Existir nos dois formatos é sobre **onde** o código roda: contexto React não é alcançável de um interceptor, e passar tradução na mão em todo componente é o que o hook evita.

!!! check "Funciona sem `I18nProvider`, e sem a chave no catálogo"
    i18n é opt-in no SDK. Sem provider, ou com um catálogo que nunca definiu `tempest.error.offline`, a frase cai na tabela embutida — inglês para `en`/`en-*`, pt-BR para qualquer outro locale e sem provider — em vez de estourar ou de imprimir a chave crua na cara do usuário (que é o que `t` devolve quando não encontra). O `detail` dos erros que o próprio SDK lança (limite do pre-signed, upload expirado, redirect recusado) também é relido no idioma ativo — veja [Mensagens de erro dos hooks](./i18n.md#mensagens-de-erro-dos-hooks).

!!! note "As constantes que acompanham"
    `DEFAULT_API_ERROR_STRINGS` traz as frases pt-BR usadas quando nada mais responde
    (`offline` e `validation`) — útil pra escrever as suas a partir delas.
    `API_ERROR_OFFLINE_KEY` (`"tempest.error.offline"`) e
    `API_ERROR_VALIDATION_KEY` (`"tempest.error.validation"`) são as chaves que o hook
    procura no catálogo; defina-as no seu `messages` para traduzir cada frase.

!!! warning "`detail` sintético não vence o seu `fallback`"
    Quando a resposta não traz corpo, `buildApiError` sintetiza `Erro <status>`. `describeApiError` reconhece esse texto e prefere o seu `fallback` — "Erro 500" diz estritamente menos que "Não foi possível carregar os pedidos".

## Recap

- `createApiClient({ baseURL, getToken, onUnauthorized, refresh, ... })` cria um cliente tipado; instancie uma vez e exporte.
- `baseURL` pode carregar caminho (`https://host/api`) ou ser relativo (`"/api"`), e `prefix: "/api"` diz a mesma coisa deixando a env var como origem pura. A barra inicial na chamada é indiferente; o prefixo nunca é aplicado duas vezes. `buildApiUrl` monta a mesma URL fora do cliente.
- 401 com `refresh` → tenta renovar e repete 1x. `onUnauthorized` dispara em todo desfecho sem autorização — sem refresh, refresh que rejeitou, ou repetição que voltou 401.
- `retry: true` liga a retentativa dentro do cliente: só método idempotente, só falha de rede/`408`/`425`/`429`/`5xx`. Escrita nunca repete sozinha.
- `logger` é opt-in e o client não escreve em console sem ele: uma linha por tentativa (`debug` abaixo de 400, `warn` de 400 pra cima) com `requestId`, `status` e `ms`, nunca body/header/query.
- `parseResponse(schema, raw, context)` valida o payload com zod e aponta o campo divergente em um build de desenvolvimento; em qualquer outro build, só a frase genérica. Em app **Vite**, chame `setDevBuild(import.meta.env.DEV)` uma vez no bootstrap — sem isso o SDK não tem como saber, e o relatório fica mudo.
- `uploadPresignedPost(post, file)` manda direto ao storage pelo `POST` pré-assinado: checa `max_bytes` antes, não leva credencial nenhuma e devolve um `code` só (`FILE_TOO_LARGE`, `FILE_TOO_SMALL`, `SIGNED_URL_INVALID`, `SIGNED_URL_EXPIRED`) seja S3 ou storage local.
- URL absoluta sem `params` sai de `buildApiUrl` exatamente como entrou — link assinado não é reescrito.
- `uploadWithProgress` usa XHR pra reportar progresso byte a byte; para arquivo grande, `createResumableUpload` divide em chunks e retoma — veja [Upload resumível](./resumable-upload.md).
- `retry` (backoff exponencial + `shouldRetry`) e `usePoll` (intervalo com guarda de overlap) cobrem operações instáveis e acompanhamento de jobs.
- `generateIdempotencyKey` — gere uma vez por operação, reutilize nos retries.
- Id dinâmico no path sempre passa por `encodeIdSegment(id)`: um `../` ou `?` no id não leva a requisição autenticada para outro endpoint.
- `csrf: true` ecoa o cookie `csrf_token` em `X-CSRF-Token` em toda escrita, nunca em leitura, nunca para outra origem, inclusive em `skipAuth` — o par que a sessão em cookie (`withCredentials`) exige. Os defaults são os do `CSRFMiddleware` do `tempest-fastapi-sdk`.
- `describeApiError(error, fallback)` (puro) e `useDescribeApiError()` (com i18n) transformam o erro tipado na frase da tela, tratando `status === 0` como offline em vez de "erro 0" e o erro com **vários** campos como frase de validação em vez do `detail`. A rejeição de **um** campo cuja mensagem é o próprio `detail` mostra o `detail` — é a frase que o servidor escreveu para aquele campo. `useDetail: false` recusa.
- Abort não é erro: `AbortError`, `SessionSupersededError` e `ResumableUploadSupersededError` saem do funil como `""`, e `isAbortLikeError(error)` decide antes dele. `useToast()`, `ErrorState` com `error`, `AuthForm`, `DataTable` e `useErrorHandler` não mostram nada para eles.
- `error.fields` indexa as mensagens por campo — da lista do 422 do FastAPI ou das chaves `detail.field` / `field` / `details.field` que um backend `tempest-fastapi-sdk` manda. É o que vai direto pro `setError` do formulário.

## Veja também

- [Auth + Guard](./auth.md)
- [Passkeys](./passkeys.md) — login sem senha em cima do mesmo client
- [Upload resumível (tus)](./resumable-upload.md) — quando uma request só não basta
- [Logger](./logger.md) — o `logger` que o client aceita
- [Query](./query.md) — alimenta as `queryFn`
- [SSE](./sse.md) — usa `withCredentials` igual ao client
- Diagrama: [request-flow.drawio](./diagrams/request-flow.drawio)
