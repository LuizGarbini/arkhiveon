# Testes de ponta a ponta

Playwright contra um build local do app e um Supabase local. Cobrem os fluxos
que não podem quebrar: criar campanha, convidar e entrar, criar ficha, abrir a
mesa virtual e registrar uma sessão.

A suíte **não roda no CI** (lá não há Supabase). Rode na sua máquina antes de
mexer nesses fluxos.

## Como rodar

1. Deixe o Supabase local no ar, com as migrations aplicadas e a confirmação de
   e-mail desligada (é o padrão do `supabase start`).
2. Na primeira vez, instale o navegador: `pnpm exec playwright install chromium`.
3. Rode:

```bash
pnpm test:e2e
```

O Playwright compila o app apontando para o Supabase local (em
`docs/previews/dist-e2e`, fora do Git), serve na porta do `E2E_BASE_URL` e
derruba o servidor ao terminar. Se já houver um servidor nessa porta, ele é
reaproveitado **sem recompilar**: pare-o se o código mudou.

Um arquivo ou um teste só:

```bash
pnpm test:e2e e2e/mesa.e2e.ts
pnpm test:e2e -g "registra uma sessão"
```

Quando um teste falha, a captura de tela e o trace ficam em
`docs/previews/e2e-resultados/` (`pnpm exec playwright show-trace <trace.zip>`).

## Variáveis de ambiente

| Variável | Padrão | Para quê |
| --- | --- | --- |
| `E2E_BASE_URL` | `http://127.0.0.1:5204` | Onde o app é servido |
| `E2E_SUPABASE_URL` | `http://127.0.0.1:56321` | API do Supabase local |
| `E2E_SUPABASE_ANON_KEY` | chave pública de demonstração do Supabase local | Chave `anon` |

Se o seu Supabase local usa a porta padrão do CLI:

```bash
E2E_SUPABASE_URL=http://127.0.0.1:54321 pnpm test:e2e
```

A suíte se recusa a rodar se `E2E_SUPABASE_URL` não for `127.0.0.1` ou
`localhost`: ela grava dados e nunca deve apontar para um projeto real.

## O que cada arquivo cobre

| Arquivo | Fluxo |
| --- | --- |
| `campanha.e2e.ts` | Conta nova cria o Mundo e a primeira campanha pelo onboarding |
| `convite.e2e.ts` | Mestre convida pelo e-mail, jogador entra pelo link; quem não foi convidado fica de fora |
| `ficha.e2e.ts` | Mestre cria uma ficha pelo assistente e ela abre a partir da lista |
| `mesa.e2e.ts` | Mestre cria a primeira cena e vê o canvas; jogador abre a mesma mesa e vê o canvas |
| `sessao.e2e.ts` | Mestre registra uma sessão e ela fica na lista de crônicas |
| `npc-missao.e2e.ts` | Mestre cria um NPC e uma missão |

## Pendências conhecidas

Dois erros reais do app aparecem aqui como pendentes (`-` no relatório,
"skipped"), não como falha:

- `campanha.e2e.ts` passa quase sempre, mas pode se declarar `fixme` no meio da
  execução. É um erro intermitente do banco, descrito no topo do arquivo: o
  vínculo do mestre é recusado com `invalid input syntax for type uuid: ""` e o
  app desfaz a campanha recém-criada. Quando o banco for corrigido, a detecção
  pode sair.
- `ficha.e2e.ts` tem um teste `test.fixme`: com o campo "Nível" em branco, a
  revisão do assistente mostra "nível 1", mas a ficha é gravada com nível 0.
  Quando o app for corrigido, troque `test.fixme` por `test`.

## Como os testes são montados

- Cada teste cria as próprias contas (`<papel>-e2e-<aleatório>@exemplo.test`) e
  a própria campanha. Nenhum depende de outro nem de dados já existentes.
- `apoio.ts` tem os atalhos: `criarConta`, `criarCampanha`,
  `colocarJogadorNaCampanha` e a fixture `abrirComo(conta)`, que abre uma janela
  já autenticada. O fluxo que o teste cobre é sempre feito pela tela; só a
  preparação vai direto ao banco.
- Ao fim de cada teste, qualquer exceção de página ou resposta de erro do
  Supabase reprova o teste. A lista do que é ruído conhecido está em `apoio.ts`.
- Os dados criados são fictícios e ficam no banco local. Para limpar, recrie o
  banco (`supabase db reset`).
- Seletores por papel e nome acessível. Onde o rótulo não está ligado ao campo,
  o teste usa o placeholder e deixa um comentário.
