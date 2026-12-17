# Arkhiveon: prontidão para lançamento

Atualizado em 16/12/2026. Documento vivo: cada linha aponta a evidência. O que
só foi simulado está dito.

## Onde está o trabalho

| Branch | Estado | Último commit confiável |
| --- | --- | --- |
| `main` | Em produção, com deploy automático. Inclui a #272 (notas do mestre) e a #273 (dados da equipe), com as três migrações aplicadas em 16/12 | `48be21ec` |
| `garbini/map-studio-cais-3d` (PR #267) | Rascunho, sem merge | `b867f42c` |
| `garbini/vtt-fantasia-3d` (PR #269) | Enviada, sem merge | `77b0333b` |
| `garbini/aventuras-vtt` (PR #270) | Rascunho, sobre a #269. Reúne aventuras, guia, mensagens, ficha, magias, campanha portátil e a sessão inteira | ver `git log` |

## Classificação

- **Pronto para teste:** sim, com dados fictícios e banco local.
- **Pronto para beta:** ainda não. Faltam as linhas "alta" abaixo.
- **Pronto para vender:** não. Faltam licença do conteúdo, fluxo real com
  mestre e jogadores, recuperação comprovada, cobrança em sandbox e custos
  medidos.

## Bloqueios e pendências

| Requisito | Evidência | Gravidade | Responsável | Dependência | Próxima ação |
| --- | --- | --- | --- | --- | --- |
| Publicar a PR #267 | Roteiro e ensaio em [APLICAR-MIGRACOES.md](APLICAR-MIGRACOES.md) (17/12): as 71 entram sem erro e os dados ficam iguais. `main` publica sozinha na Vercel; esta branch tem 71 migrações que não estão na base da `main` de 15/12, três delas já em produção; `private.notify_invite_recipient()` continua ausente no remoto; falta teste em telefone físico | Bloqueio | Luiz | Backup e autorização das migrações | Seguir `HANDOFF.md`, na ordem, antes do merge |
| Direito de distribuir as magias | Migrações `0011` a `0015` e `0022`: 1.252 textos de quatro sistemas. Busca em `src` não achou atribuição visível nem registro de origem e licença | Bloqueio para vender | Luiz | Conferência jurídica | Ver "Conteúdo e licenças" |
| Jogador convidado cria a própria ficha | `0003_collaborative_campaigns.sql:310-315`: só `owner` e `editor` inserem personagens | Alta | Luiz decide, Claude implementa | Política ou RPC nova | Escolher: jogador cria a sua, ou mestre cria e transfere |
| Aplicar as três migrações do feed juntas | `20261216010000`, `010500` e `011000`. Só com a primeira, a ficha ligada à rolagem secreta ainda vaza | Alta | Luiz | Autorização de migração | Aplicar no mesmo lote |
| Importar e exportar campanha | Ida e volta no banco local com a aventura inteira: 4 cenas, 206 paredes, 35 luzes, 11 tokens, 12 pistas, 2 fichas e 4 imagens iguais nos dois lados | Média | Luiz | Migração `20261216030000` | Autorizar a migração. Faltam PDFs, conversa e notas de outras pessoas, e o arquivo diz isso |
| Gasto de espaços de magia | Corrigido em `20261216020000`: trava, saldo conferido e id que vale uma vez. Provado com duas conexões no banco local; aviso entre aparelhos só com rede simulada | Alta | Luiz | Autorização de migração | Aplicar o lote `2026121602*` e testar em dois aparelhos |
| Magias com efeito próprio | [SPELL-COVERAGE.md](SPELL-COVERAGE.md): 72 com direção própria, 660 por família, 520 genéricas | Média | Claude | Nenhuma | Próximas famílias: muralhas, invocações, controle |
| Mestre e dois jogadores reais | Ensaio com três sessões e contas fictícias no Supabase local: a aventura entra, os dois colocam a própria peça e os segredos não aparecem no tráfego deles | Média | Claude e Luiz | Nenhuma | Falta uma sessão com pessoas e telefone físico |
| Excluir campanha com ficha na mesa | A guarda de `0081`, que também está na `main`, recusa a limpeza da ficha e trava a exclusão. Corrigida em `20261216040000`, com 6 testes | Alta | Luiz | Migração | Autorizar a migração |
| Trocar jogador, encerrar a sessão e barrar quem saiu | `20261218030000` a `030200`: troca atômica, XP uma vez só e ficha fechada para quem deixou a campanha. 39 testes SQL e duas conexões simultâneas | Alta | Luiz | Autorização de migração | Sem elas, a tela usa o caminho antigo, em etapas |
| Mesa em telefone físico | Toda a mesa no celular foi conferida só em emulação (Chromium com toque). Faltam teclado, recorte da tela, gesto de voltar e fluidez reais, e o Safari | Alta | Luiz | Aparelho | Seguir "Conferir no telefone" |
| Recorte da tela (notch) | As margens usam `env(safe-area-inset-*)`, que só vale com `viewport-fit=cover` no `index.html`. Muda o site inteiro | Média | Luiz decide | Nenhuma | Aprovar a mudança ou manter |
| Estado da luta em outro aparelho | História da luta, magia em andamento e pedidos concluídos ficam guardados na aba | Baixa | Claude | Nenhuma | Avaliar gravar no banco |

## Conteúdo e licenças

| Conteúdo | Origem registrada | Direito verificado | Pendência |
| --- | --- | --- | --- |
| Farol, Forja, mapas, peças 3D, textos do guia | Feitos para o projeto | Original | Registrar autoria |
| D&D 5e, 396 magias | "SRD" no comentário da migração. O SRD de 2014 (v5.1) é CC-BY-4.0 | Parcial | A migração completa cita 319 magias; conferir as demais e a autoria da tradução; exibir a atribuição |
| D&D 3.5, 30 magias | "SRD 3.5" na migração | Não | Conferir a licença própria dessa edição |
| Pathfinder, 626 magias | Nenhuma | Não. As páginas de licença da Paizo recusaram a leitura | Achar a fonte da tradução e a licença |
| Tormenta20, 200 magias | Nenhuma | Não. O site da Jambô tem a página "Licença Aberta", não lida | Ler os termos e confirmar o alcance |

O [SRD oficial](https://www.dndbeyond.com/srd) (consulta em 15/12/2026) informa
CC-BY-4.0 nas versões 5.1 e 5.2. O texto exato da atribuição fica no começo do
PDF, que ainda não foi lido. Aventuras comerciais, como Rise of Tiamat, só
podem entrar como referência bibliográfica sem autorização.

## Comparação com outros produtos

Consulta em 15/12/2026, por páginas públicas; Foundry e VVD revistos em
16/12/2026. Nenhum produto foi instalado.

| Produto | O que a fonte mostra | Arkhiveon hoje |
| --- | --- | --- |
| [Foundry](https://foundryvtt.com/releases/14.371) | Cenas com vários andares, regiões que disparam ações, aventuras oficiais e muitos módulos. 3D e magias animadas só por módulo. Celular sem suporte, [mínimo de 1366 × 768](https://foundryvtt.com/article/requirements/). [Compra única de US$ 50](https://foundryvtt.com/purchase/), só quem hospeda paga | Mais fraco em profundidade e conteúdo. 3D, magias e celular já incluídos; passagens ligam cenas, sem andares empilhados. Não exige instalação |
| [Roll20](https://help.roll20.net/hc/en-us/articles/28498571071255-Roll20-Subscriptions) | A busca aponta iluminação dinâmica só em plano pago. A página oficial recusou a leitura: **não verificado** | Luz e névoa já incluídas; limites de plano em aberto |
| [VVD](https://vvd.world/?for=campaigns) | Planejador, diário em livro, site da campanha, convite em carta e mundo em mapas 2D e 3D (beta). Declara encontros, iniciativa e PV. Interface em português. [Grátis com uma campanha; pago de US$ 6,99 a 35 por mês](https://vvd.world/pricing.md). Mapa tático com paredes e névoa: **não encontrado**, o que não prova que falte | Mais forte no mapa de combate; mais fraco na apresentação da campanha, no convite e na exportação do mundo |
| [Alchemy](https://alchemyrpg.com/dungeonsanddragons) | Cenas com arte, som e movimento; mapa tático não é o foco (só resultados de busca) | Mapa 2D e 3D do mesmo lugar; cenas narrativas mais simples |
| [Dungeon Alchemist](https://steamcommunity.com/app/1588530/discussions/0/4631482382562711649) | Gera mapas e exporta imagem, vídeo e paredes; sem exportação 3D completa (só resultados de busca) | Joga no mesmo mapa 3D que gerou; biblioteca de objetos menor |
| [LegendKeeper](https://www.legendkeeper.com/pricing) | Wiki, mapas e quadros; US$ 9 por mês; leitura e exportação grátis | Exportação completa ainda em construção |

Diferenciais que dá para demonstrar: jogar uma aventura pronta sem conta,
alternar 2D e 3D no mesmo combate, e levar a mesma aventura para a campanha.

## Os dois Reels

Tocaram sem login, sem som, em velocidade reduzida. Nada foi baixado.

1. **VVD (17 s, visto até cerca de 12 s).** Não mostra combate nem mapa tático:
   é o gerenciador de campanha. Mostra planejador, diário em forma de livro e um
   convite que o jogador abre como carta lacrada. Proposta: abrir o convite do
   Arkhiveon como uma carta da própria campanha.
2. **Combate tático (8 s, visto inteiro em amostras).** É do ONEON, não do VVD,
   e o mapa é 2D. Traz a ordem de iniciativa em retratos no topo, o anúncio da
   rodada sobre o mapa, "passou" e "falhou" sobre cada alvo e um d20 em tela
   cheia. O anúncio de rodada já entrou na mesa de teste, com desenho próprio.

## O que foi verificado

- Sessão inteira, da publicação da aventura ao encerramento, com mestre e dois
  jogadores (1440, 1280 e 390 px) no banco local: chegada, ataque, dano, magia
  em área, salvaguardas, queda, teste contra a morte, vista 3D, XP e retorno.
  Nenhum erro de página ou de rede na última rodada. Posições, iniciativa e a
  queda de uma personagem foram preparadas pelo banco, não pela tela.
- A mesma sessão com as duas jogadoras no celular (390x844 em pé e 844x390
  deitado), sem falha nem erro de página ou de rede. O botão Voltar fechou o que
  estava aberto nos 17 casos tentados e, sem nada aberto, saiu da mesa.
- Mesa no celular, antes e depois, em emulação: o jogador abre o mapa a 64% em
  vez de 15% (390x844); mapa livre explorando de 68% para 84% em pé e de 57%
  para 84% deitado; atacar e rolar o dano em 3 toques, antes 7; Bola de Fogo em
  5, antes 8. Com a CPU seis vezes mais lenta, 95% dos quadros do zoom saem em
  até 10 ms, antes 17 a 25 ms.
- Duas rodadas de avaliação da sessão. Na segunda, 56 achados confirmados e
  corrigidos, com revisão independente; as notas ficaram entre 7,2 e 8.
- 165 migrações aplicadas do zero, e as de 17 e 18/12 também reaplicadas.
- Suíte completa com a mesa no celular: 5.116 testes passaram, nenhum falhou.
  Cinco só rodam com um banco descartável e ficam de fora. Tipos e build limpos.
- Banco local com 150 migrações aplicadas do zero, mais as da campanha portátil
  e da exclusão: 39 e 6 testes SQL passam.
- Mestre e dois jogadores em sessões separadas, com Postgres e Realtime locais.
  Nas respostas recebidas por cada jogador: 0 de 9 peças ocultas, 0 de 24 textos
  de pista, 0 de 1 roteiro e 0 de 3 ids de cena fechada. O armazenamento de
  imagens foi simulado. Uma mudança importante: imagens enviadas pela mesa agora
  nascem privadas; as antigas continuam como estavam.
- Desfechos: quatro no Farol e dois na Forja, escolhidos pelo que o grupo fez.
  Regras cobertas por teste; "Um barco a salvo" jogado no navegador em 1440 px.
  Os outros não foram jogados até o fim na tela.
- Caminho até tudo que se investiga nas duas aventuras, com as paredes e os
  móveis reais de cada cena.
- Quatro personagens prontos: números conferidos por teste contra as regras e
  ficha criada no navegador com rede simulada, em 1440 e 390 px.
- Guia completo em 1440 e 390 px.
- Partida retomada depois de recarregar a página, na cena em que parou. Vale
  para este aparelho; um arquivo de aventura aberto à mão não é guardado.
- Mensagens: testes SQL locais e Realtime com quatro contas fictícias.
- Convite aberto sem conta: volta sozinho depois do login, por até uma hora.
  Conferido no navegador com rede simulada.
- Dez trocas de cena no Farol (M3 Pro, 1440 px): 0,33 a 0,40 s cada, depois da
  primeira, de 0,75 s. Memória de 15,7 para 19,0 MB, cerca de 0,35 MB por troca.

## Próxima sessão

1. Decisões do Luiz: migrações da PR #267, ficha criada por jogador, licenças
   das magias e envio da branch local.
2. Uma sessão com pessoas de verdade, uma delas em telefone físico.
3. Juntar a `main` na pilha #267, #269 e #270, que ainda não têm a #272 e a #273.

## Achado ao filmar a sessão (16/12/2026)

A sessão inteira foi filmada com uma mestra e dois jogadores em celular
simulado. Corrigido: a magia em área não aparecia na planta 2D, o aviso do
convite cobria a Biblioteca e as iniciais repetidas confundiam as peças.

Dano em quem já está com 0 PV agora soma a falha contra a morte, em
`20261218040000`: uma por dano, duas no crítico, três se alcança o PV máximo. O
desfazer devolve as marcas. 27 testes SQL e ensaio local com mestra e jogador.
Sem a migração, o mestre continua marcando à mão.

## Primeira vez no Safari (16/12/2026)

Simulador do iPhone 18 Pro, Safari do iOS 27: a mesa abre, a pinça amplia só o
mapa, a mensagem é enviada e a vista 3D carrega. Corrigido: com o teclado aberto,
a conversa não subia e o cabeçalho ficava sob o relógio depois de fechar. O
Chrome em emulação não mostrava o defeito. Falta o aparelho físico.

## Conferir no telefone

Dez minutos, com uma campanha de teste. Anotar o aparelho e o navegador.

1. Abrir a mesa: a própria peça aparece grande, sem mexer no zoom.
2. Pinçar no mapa: aproxima sem travar e sem ampliar a página.
3. Arrastar a peça: a lupa mostra a casa e o dedo não a esconde.
4. Na sua vez, atacar pela faixa de baixo: o alvo sugerido é o certo.
5. Abrir a conversa e escrever: o teclado não cobre o campo.
6. Com a conversa aberta, usar Voltar: fecha a conversa e continua na mesa.
7. Sem nada aberto, usar Voltar: sai da mesa.
8. Deitar o telefone: nada fica sob o recorte da tela nem sob a barra de gestos.
9. Ir para o 3D, girar com um dedo e pinçar.
10. Alcançar "Encerrar turno" com a mão que segura o aparelho.
