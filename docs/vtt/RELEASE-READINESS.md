# Arkhiveon: prontidão para lançamento

Atualizado em 15/12/2026. Documento vivo: cada linha aponta a evidência. O que
só foi simulado está dito.

## Onde está o trabalho

| Branch | Estado | Último commit confiável |
| --- | --- | --- |
| `main` | Em produção, com deploy automático | `82865402` |
| `garbini/map-studio-cais-3d` (PR #267) | Rascunho, sem merge | `b867f42c` |
| `garbini/vtt-fantasia-3d` (PR #269) | Enviada, sem merge | `dae8126e` |
| `garbini/aventuras-vtt` | **Só local.** Base `dae8126e`. Reúne aventuras, guia, mensagens, criação de ficha e magias | ver `git log` |

## Classificação

- **Pronto para teste:** sim, com dados fictícios e banco local.
- **Pronto para beta:** ainda não. Faltam as linhas "alta" abaixo.
- **Pronto para vender:** não. Faltam licença do conteúdo, fluxo real com
  mestre e jogadores, recuperação comprovada, cobrança em sandbox e custos
  medidos.

## Bloqueios e pendências

| Requisito | Evidência | Gravidade | Responsável | Dependência | Próxima ação |
| --- | --- | --- | --- | --- | --- |
| Publicar a PR #267 | `main` publica sozinha na Vercel; 50 migrações fora de produção; `private.notify_invite_recipient()` ausente no remoto; falta teste em telefone físico | Bloqueio | Luiz | Backup e autorização das migrações | Seguir `HANDOFF.md`, na ordem, antes do merge |
| Direito de distribuir as magias | Migrações `0011` a `0015` e `0022`: 1.252 textos de quatro sistemas. Busca em `src` não achou atribuição visível nem registro de origem e licença | Bloqueio para vender | Luiz | Conferência jurídica | Ver "Conteúdo e licenças" |
| Jogador convidado cria a própria ficha | `0003_collaborative_campaigns.sql:310-315`: só `owner` e `editor` inserem personagens | Alta | Luiz decide, Claude implementa | Política ou RPC nova | Escolher: jogador cria a sua, ou mestre cria e transfere |
| Aplicar as três migrações do feed juntas | `20261216010000`, `010500` e `011000`. Só com a primeira, a ficha ligada à rolagem secreta ainda vaza | Alta | Luiz | Autorização de migração | Aplicar no mesmo lote |
| Importar campanha | Não existia importação; `campaign-backup.ts` só exportava parte em JSON | Alta | Claude | Migração nova | Em andamento em `garbini/campanha-portatil` |
| Gasto de espaços de magia | Corrigido em `20261216020000`: trava, saldo conferido e id que vale uma vez. Provado com duas conexões no banco local; aviso entre aparelhos só com rede simulada | Alta | Luiz | Autorização de migração | Aplicar o lote `2026121602*` e testar em dois aparelhos |
| Magias com efeito próprio | [SPELL-COVERAGE.md](SPELL-COVERAGE.md): 24 com direção própria, 155 por família, 1.073 genéricas | Média | Claude | Nenhuma | Próximas famílias: muralhas, invocações, controle |
| Mestre e dois jogadores reais | Aventuras e guia só rodaram na mesa de teste, sem conta | Alta | Claude e Luiz | Banco local | Roteiro com três sessões distintas |
| Mensagem pendente após recarregar | Uma mensagem ainda não enviada se perde | Média | Claude | Nenhuma | Fila local |
| CA vazia na ficha | É gravada como 0; a revisão avisa | Média | Claude | Nenhuma | Calcular a CA sem armadura |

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

Consulta em 15/12/2026, por páginas públicas. Nenhum produto foi instalado.

| Produto | O que a fonte mostra | Arkhiveon hoje |
| --- | --- | --- |
| [Foundry](https://foundryvtt.com/releases/14.359) | Cenas com vários andares, janelas destacáveis e efeitos com duração. [Compra única de US$ 50](https://foundryvtt.com/purchase/) | Passagens ligam cenas; sem andares empilhados. Não exige instalação |
| [Roll20](https://help.roll20.net/hc/en-us/articles/28498571071255-Roll20-Subscriptions) | A busca aponta iluminação dinâmica só em plano pago. A página oficial recusou a leitura: **não verificado** | Luz e névoa já incluídas; limites de plano em aberto |
| [VVD](https://www.instagram.com/reel/DggCulTuIv0/) | Planejador do mestre, diário coletivo, site da campanha e convite interativo | Mais forte no mapa; mais fraco na apresentação da campanha e no convite |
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

- Branch integrada, com magias: 4.647 testes do front e tipos. Biome limpo nos
  arquivos alterados; arquivos antigos ainda têm avisos.
- Quatro personagens prontos: números conferidos por teste contra as regras e
  ficha criada no navegador com rede simulada, em 1440 e 390 px.
- Farol e Forja jogados do início ao combate no navegador, sem erro de página.
- Guia completo em 1440 e 390 px.
- Partida retomada depois de recarregar a página, na cena em que parou. Vale
  para este aparelho; um arquivo de aventura aberto à mão não é guardado.
- Mensagens: testes SQL locais e Realtime com quatro contas fictícias.
- Criação de ficha: rede simulada. **Não** testada com Postgres real.
- Página inicial: "Jogar uma demonstração" visto em 1440 e 390 px.
- Convite aberto sem conta: volta sozinho depois do login, por até uma hora.
  Conferido no navegador com rede simulada.
- Dez trocas de cena no Farol (M3 Pro, 1440 px): 0,33 a 0,40 s cada, depois da
  primeira, de 0,75 s. Memória de 15,7 para 19,0 MB, cerca de 0,35 MB por troca.

## Ponto de retomada (pausa em 15/12/2026, à noite)

1. `garbini/campanha-portatil`: parou no meio. O formato está em `25763e31`; a
   tela e a importação estão **sem commit** na pasta `arkhiveon-portatil`.
   Retomar, revisar e só então integrar.
2. Avaliação independente do Farol: interrompida, sem relatório. Refazer sobre a
   versão atual. Capturas parciais em `docs/previews/qa-farol/`.
3. Rodar a suíte inteira de novo: a última completa (4.647 testes) é anterior
   aos personagens prontos com grimório e ao convite guardado.
4. Campanha local com mestre e dois jogadores em sessões separadas.
5. Vídeos e relatório final.
