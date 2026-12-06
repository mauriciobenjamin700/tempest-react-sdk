# Forms BR — máscaras, validadores, ViaCEP

Tudo que apps brasileiros usam diariamente: validar CPF/CNPJ de verdade, mascarar
entrada enquanto o usuário digita e preencher endereço a partir do CEP. Combina com
[zod + react-hook-form](./forms.md) ou form controlado manual.

!!! info "Por que não validar só o tamanho?"
    "Tem 11 dígitos" não significa que o CPF existe. Documentos brasileiros
    carregam **dígitos verificadores** calculados a partir dos demais — é assim que
    o backend da Receita rejeita números digitados errado. Validar só o tamanho
    deixa passar `123.456.789-00` e qualquer sequência repetida. As funções abaixo
    rodam o algoritmo completo.

<!-- gallery:br-forms -->
[![BR Forms (CPF/CNPJ/CEP) na gallery](assets/gallery/br-forms.webp)](gallery.md)

*Seção `br-forms` da [gallery](gallery.md) — rode localmente para interagir.*
<!-- /gallery -->

## Validadores

```ts
import { validateCPF, validateCNPJ } from "tempest-react-sdk";

validateCPF("529.982.247-25"); // true
validateCPF("111.111.111-11"); // false (rejeita todos-iguais)
validateCPF("12345678900"); // false (dígito verificador inválido)
validateCNPJ("11.222.333/0001-81"); // true
```

Algoritmo completo (dígitos verificadores), não só "11 dígitos". Aceita string com ou sem máscara.

!!! note "Por que rejeitar dígitos repetidos"
    `111.111.111-11`, `000.000.000-00`, etc. **passam** na conta de dígito
    verificador por coincidência matemática — o algoritmo bruto os aceitaria. Como
    nenhum desses é um documento real, ambos os validadores têm um curto-circuito
    explícito (`/^(\d)\1+$/`) que rejeita qualquer valor com todos os dígitos
    iguais antes de calcular.

!!! tip "São puras — combine como quiser"
    `validateCPF` / `validateCNPJ` recebem `string` e devolvem `boolean`, sem
    estado nem React. Use direto num `onBlur`, num `.refine()` do zod (veja o fim
    da página), ou no servidor — é o mesmo código nos dois lados.

## Inputs com máscara

| Componente   | Mask                              | inputMode |
| ------------ | --------------------------------- | --------- |
| `CPFInput`   | `000.000.000-00`                  | numeric   |
| `CNPJInput`  | `00.000.000/0000-00`              | numeric   |
| `PhoneInput` | `(00) 00000-0000` (ou 10 dígitos) | tel       |
| `CEPInput`   | `00000-000`                       | numeric   |
| `MoneyInput` | `R$ X.XXX,XX` (cents)             | numeric   |

API uniforme — todos recebem `value: string` (ou centavos `number` para `MoneyInput`) + `onChange`:

```tsx
import { useState } from "react";
import { CPFInput } from "tempest-react-sdk";

function CPFExample() {
  const [cpf, setCpf] = useState("");
  return <CPFInput value={cpf} onChange={setCpf} label="CPF" required />;
}
```

!!! warning "`onChange` entrega string, não um evento"
    Os inputs mascarados são **controlados** e chamam `onChange(maskedValue)` com a
    string já formatada — **não** com um `ChangeEvent`. Não tente `e.target.value`.
    Para guardar só os dígitos, use [`unmask`](#unmask-strip) na hora de enviar.

`MoneyInput` trabalha em **centavos** (`number`) pra evitar erro de float, no estilo dos apps de
banco: os dígitos entram pela direita (`1` → `R$ 0,01`, `1234` → `R$ 12,34`), Backspace tira o
último dígito, colar aproveita só os dígitos e o cursor fica sempre no fim.

```tsx
import { useState } from "react";
import { MoneyInput } from "tempest-react-sdk";

function PriceExample() {
  const [cents, setCents] = useState(0);
  return <MoneyInput value={cents} onChange={setCents} label="Preço" />;
  // cents=12990 → "R$ 129,90"
}
```

Para outras moedas: `<MoneyInput currency="USD" locale="en-US" />`.

!!! warning "MoneyInput é centavos inteiros — nunca float"
    `value` e `onChange` lidam com **centavos inteiros** (`12990`), não reais
    (`129.90`). Persistir o valor como inteiro evita o clássico `0.1 + 0.2 !== 0.3`.
    Na hora de exibir/calcular em reais, divida por 100 só na borda — ou formate
    direto dos centavos com [`formatCents`](./utilities.md#format-cents).

### Campo opcional: `nullable` {#money-nullable}

Com `value: number` o campo **nunca fica vazio**: apagar tudo volta para `R$ 0,00`, o placeholder
some e "não informado" vira zero. Para campo opcional (preço do litro, taxa extra), passe
`nullable`: `value` passa a aceitar `null`, o campo vazio mostra o placeholder, e apagar todos os
dígitos (ou digitar só zeros) entrega `onChange(null)`.

```tsx
import { useState } from "react";
import { MoneyInput } from "tempest-react-sdk";

function OptionalPriceExample() {
  const [cents, setCents] = useState<number | null>(null);
  return (
    <MoneyInput
      nullable
      value={cents}
      onChange={setCents}
      label="Preço do litro"
      placeholder="R$ 0,00"
      maxCents={99_999}
    />
  );
}
```

`maxCents` é o teto em centavos: o dígito que passaria dele é **ignorado** (o valor fica onde
estava), em vez de virar um número que ninguém digitou. O padrão é `Number.MAX_SAFE_INTEGER`.

!!! info "Por que `nullable` é uma prop, e não só `value: number | null`"
    O tipo do `onChange` é o que o seu `setState` precisa casar. Sem `nullable`, o contrato é o de
    sempre — `onChange(cents: number)`, apagar entrega `0` — e um `useState(0)` continua compilando
    sem nunca receber `null`. Com `nullable`, é `onChange(cents: number | null)`.

### Formulário não controlado: `name` {#money-name}

O texto visível é formatado (`R$ 12,34`), então um `FormData` lido dele não serve para o backend.
Com `name`, o `MoneyInput` renderiza um `<input type="hidden">` com o valor cru; o campo visível
fica sem `name`. `nameFormat` escolhe o formato: `"cents"` (padrão, `"1234"`) ou `"decimal"`
(reais com ponto, `"12.34"`). Vazio vira `""`; campo `disabled` fica fora do `FormData`, como o
visível.

```tsx
import { useState } from "react";
import type { FormEvent } from "react";
import { MoneyInput } from "tempest-react-sdk";

function StopForm() {
  const [cents, setCents] = useState<number | null>(null);

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    console.log(data.get("price")); // "12.34" — ou "" quando vazio
  }

  return (
    <form onSubmit={submit}>
      <MoneyInput nullable value={cents} onChange={setCents} name="price" nameFormat="decimal" label="Preço" />
      <button type="submit">Salvar</button>
    </form>
  );
}
```

### Sem moldura: `useMoneyMask` {#use-money-mask}

O `MoneyInput` é o `<Input>` do SDK (label, borda, erro). Quando o campo do app já tem a própria
caixa com ícone, espalhe a máscara direto no seu `<input>`: `useMoneyMask({ value, onChange,
maxCents })` devolve `{ type, inputMode, value, onChange, onFocus, onClick, onSelect }`, com
`value: number | null` e `onChange(cents: number | null)`. É exatamente o que o `MoneyInput` usa
por baixo.

```tsx
import { useState } from "react";
import { useMoneyMask } from "tempest-react-sdk";

function BankStyleField() {
  const [cents, setCents] = useState<number | null>(null);
  const mask = useMoneyMask({ value: cents, onChange: setCents, maxCents: 1_000_000 });
  return (
    <label className="my-field">
      <span aria-hidden="true">💰</span>
      <input {...mask} aria-label="Valor" placeholder="R$ 0,00" />
      <input type="hidden" name="amount" value={cents ?? ""} />
    </label>
  );
}
```

!!! tip "Cursor sempre no fim"
    Clique, seta e foco devolvem o cursor ao fim do texto. Sem isso, medido no Chromium contra a
    0.91.0: com `R$ 12,34` e o cursor depois do `1`, digitar `5` dava `R$ 152,34` (em vez de
    `R$ 123,45`) e o Backspace apagava o `1`, dando `R$ 52,34`. Uma seleção (selecionar tudo e
    colar, ou apagar) continua valendo — substitui o valor inteiro.

A regra de leitura dos dígitos é pura e exportada, para validar no servidor ou no `zod` com o mesmo
código: `centsFromDigits(texto, maxCents?)` → centavos ou `null`.

```ts
import { centsFromDigits } from "tempest-react-sdk";

centsFromDigits("R$ 1.234,56 (à vista)"); // 123456
centsFromDigits("R$ 0,00");               // null
centsFromDigits("99999", 10_000);         // 9999
```

### `unmask` — só os dígitos {#unmask-strip}

```ts
import { unmask } from "tempest-react-sdk";

unmask("529.982.247-25"); // "52998224725"
```

Use antes de enviar pro backend, que normalmente espera dígitos crus. Também
existem `formatCEP` e `formatCNPJ` exportados se você precisar mascarar uma string
fora de um input controlado.

### Campo só de celular — `formatPhone({ mobile: true })`

Por padrão o agrupamento é decidido pelo **tamanho**, que é o certo pra um campo que aceita fixo e celular. Num campo que só aceita celular ele erra enquanto o usuário digita: qualquer valor até dez dígitos é lido como fixo e o hífen cai depois do quarto dígito do assinante.

```ts
import { formatPhone } from "tempest-react-sdk";

formatPhone("1191234");                      // "(11) 9123-4"   ← hífen cedo demais
formatPhone("1191234", { mobile: true });    // "(11) 91234"    ← separador no lugar
formatPhone("1112345678", { mobile: true }); // "(11) 91234-5678" ← insere o 9
```

Os dois concordam quando os 11 dígitos entram; a diferença aparece **durante** a digitação, onde o hífen do modo padrão salta pra trás ao chegar o décimo primeiro dígito. O `mobile` também insere o `9` obrigatório, então um número de dez dígitos é corrigido em vez de mascarado como fixo.

## ViaCEP

`useViaCEP` consulta o serviço público ViaCEP e devolve os campos de endereço — sem
backend próprio.

```tsx
import { useState } from "react";
import { CEPInput, Input, useViaCEP } from "tempest-react-sdk";

function AddressForm() {
  const [cep, setCep] = useState("");
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("");
  const [uf, setUf] = useState("");
  const viacep = useViaCEP();

  async function handleLookup() {
    const result = await viacep.lookup(cep);
    if (result) {
      setStreet(result.logradouro);
      setCity(result.localidade);
      setUf(result.uf);
    }
  }

  return (
    <>
      <CEPInput value={cep} onChange={setCep} onBlur={handleLookup} label="CEP" />
      {viacep.loading && <span>Buscando…</span>}
      {viacep.error && <span role="alert">{viacep.error}</span>}
      <Input value={street} onChange={(e) => setStreet(e.target.value)} label="Rua" />
      <Input value={city} onChange={(e) => setCity(e.target.value)} label="Cidade" />
      <Input value={uf} onChange={(e) => setUf(e.target.value)} label="UF" />
    </>
  );
}
```

Sem backend — usa `https://viacep.com.br/ws/<cep>/json/`.

!!! note "Três tipos de falha"
    `viacep.error` é sempre uma de três mensagens fixas, que dá para mostrar direto ao
    usuário, e `viacep.errorCode` diz qual foi:

    | `errorCode`     | Quando                                                              | `error`                                          |
    | --------------- | ------------------------------------------------------------------- | ------------------------------------------------ |
    | `"invalid"`     | CEP sem 8 dígitos; nenhuma requisição sai                           | `CEP inválido.`                                  |
    | `"not-found"`   | A API respondeu `{ erro: true }`                                    | `CEP não encontrado.`                            |
    | `"unavailable"` | Rede caiu, o ViaCEP respondeu fora de 2xx ou o corpo não era JSON   | `Serviço de CEP indisponível. Tente novamente.`  |

    Nos três, `lookup` resolve com `null` e `data` fica `null`: sempre cheque o
    retorno antes de usar. Decida pelo `errorCode`, não comparando o texto.

!!! info "Só a última consulta vale"
    Cada `lookup` aborta a requisição anterior (`AbortController`) e descarta a
    resposta dela: se o usuário corrige o CEP antes de o primeiro responder, o
    endereço do CEP antigo nunca sobrescreve o novo. A chamada descartada resolve
    com `null`. `reset()` e o unmount do componente abortam a requisição em voo do
    mesmo jeito.

!!! tip "Dispare no `onBlur`, não a cada tecla"
    `lookup` faz uma requisição HTTP. Chame quando o campo perde foco (`onBlur`) ou
    quando os 8 dígitos estão completos — não a cada keystroke, pra não martelar o
    serviço público.

## Combinando com react-hook-form

Como os validadores são funções puras, eles entram direto num `.refine()` do zod, e
o input mascarado é ligado com um `<Controller>` (ou com o [`<FormField>`](./forms.md)
do SDK, que elimina o boilerplate):

```tsx
import { Controller, useForm } from "react-hook-form";
import { CPFInput, validateCPF, zodResolver } from "tempest-react-sdk";
import { z } from "zod";

const schema = z.object({
  cpf: z.string().refine(validateCPF, "CPF inválido"),
});

function CPFField() {
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { cpf: "" } });
  return (
    <Controller
      control={form.control}
      name="cpf"
      render={({ field, fieldState }) => (
        <CPFInput
          value={field.value ?? ""}
          onChange={field.onChange}
          onBlur={field.onBlur}
          error={fieldState.error?.message}
          label="CPF"
        />
      )}
    />
  );
}
```

!!! tip "Menos boilerplate com FormField"
    O `<Controller>` acima pode virar uma linha com o `<FormField>` do SDK dentro de
    um `<FormProvider>`: `<FormField name="cpf" label="CPF"><CPFInput /></FormField>`.
    Veja o [exemplo ponta-a-ponta](./forms.md#exemplo-completo-schema-provider-fields-submit).

## Resumo

- `validateCPF` / `validateCNPJ` rodam o **algoritmo de dígito verificador** completo e rejeitam sequências repetidas — são funções puras reaproveitáveis no client e no servidor.
- Os inputs mascarados são **controlados** e chamam `onChange(string)` (não um evento); `MoneyInput` trabalha em **centavos inteiros**.
- `unmask` tira a máscara antes de enviar pro backend.
- `useViaCEP` resolve `null` em qualquer falha (formato inválido ou CEP inexistente) — sempre cheque o retorno; dispare no `onBlur`. O `error` segue o `I18nProvider` (chaves `tempest.viaCep.*`, pt-BR sem provider) e `useViaCEP({ messages })` troca a frase por código — veja [Mensagens de erro dos hooks](./i18n.md#mensagens-de-erro-dos-hooks).
- Plugue os validadores no zod via `.refine()` e ligue os inputs com `<Controller>` ou `<FormField>`.

## Veja também

- [Forms (zod)](./forms.md) — `useZodForm`, `FormField`, layout e o exemplo ponta-a-ponta
- [HTTP](./http.md) — `parseResponse` valida a resposta da API
- [Hooks](./hooks.md) — `useDebounce` para adiar a busca de CEP enquanto digita
