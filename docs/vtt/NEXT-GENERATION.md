# VTT Next Generation: acompanhamento

Documento vivo do objetivo "VTT 3D premium". Atualize ao fim de cada ciclo.

- **Branch:** `garbini/vtt-fantasia-3d` (PR #269, sobre `garbini/map-studio-cais-3d`, PR #267)
- **Atualizado em:** 15/12/2026

## Estado atual

O Map Studio gera nove temas, abre qualquer um em 3D e permite jogar um turno
completo na mesa de teste, no desktop e em 390 px. O VTT Clássico e o formato
salvo dos mapas não mudaram.

## Objetivos concluídos

**Ciclo 1: qualidade visual igual em todos os temas**

- Gruta, templo, forja, fortim e posto passam a separar dentro e fora pelo piso
  desenhado. Ganham rocha em volta, sombra de contato e luz das tochas no chão.
- Corredores de cripta e posto têm arandelas.
- Poças de gruta com margem irregular, no lugar de blocos quadrados.
- A planta aberta não fica sob os controles da câmera.

**Ciclo 2: rearrumar uma sala sem mexer no resto**

- "Mobiliar sala" oferece novas arrumações e mantém o que a pessoa colocou,
  moveu ou girou. Um Desfazer volta tudo.

**Ciclo 3: combate sem perda de progresso**

- O encontro começa onde a exploração parou. Reiniciar volta a esse ponto.
- O combate sobrevive a Preparar, à troca de cena e ao fechar da mesa. Uma
  edição no mapa ainda pede mesa nova.
- A câmera enquadra o destino das peças, não a miniatura em movimento.
- Em combate, tocar na porta leva a personagem até ela e gasta deslocamento.
- Inimigo sem caminho avisa por que passou a vez. Quem caiu não anda.
- Visão de jogador do editor para nas paredes e portas fechadas.
- No celular, mapa, iniciativa e ações cabem na tela durante o turno.

**Ciclo 4: visão do grupo**

- O botão "Visão do grupo" mostra só o que a Batedora vê (12 casas, recortado
  por paredes e portas) e deixa na penumbra o que ela já viu, no 3D e na planta.
- Inimigo fora de vista some do mapa, da lista de alvos e da iniciativa.
- A câmera reenquadra quando alguém entra em vista.
- Borda da névoa suave e contornos com antialiasing, também na campanha. A
  transição só escurece o lado visível.

**Ciclo 5: cura na mesa de teste**

- "Retomar fôlego" cura 1d10 + 3 uma vez por encontro, sem gastar a ação.
- A câmera não fica mais no inimigo quando o turno seguinte começa durante a
  viagem dela.

**Ciclo 6: gerador procedural**

- "Mobiliar sala" também rearruma templo, gruta e forja. Na rocha, a sala é a
  câmara tocada; túnel não conta como sala.
- Peça gerada e apagada à mão não volta ao rearrumar. O diálogo mostra o que
  ficou fora e oferece trazer de volta.
- O criador tem Mobília (Pouca, Normal, Rica) em todos os temas e Arquitetura
  (Simples, Elaborada) em templo, gruta e fortim.
- Selecionar uma peça com um toque não a marca mais como movida.

## Objetivos pendentes

- Condições e dano de armadilha na mesa de teste. A campanha já tem condições.
- A etiqueta de nome pode ser cortada pela névoa quando fica à frente de uma
  área escondida.
- A explosão arcana em "Visão do grupo" pode atingir quem está fora de vista. O
  painel diz "Inimigo oculto", mas revela que há alguém ali.
- Piso de gruta menos parecido com calçamento.
- Teste em celular físico. Só houve emulação em 390 px.
- Conferência na mesa de campanha, que exige conta.

## Problemas encontrados

- `pnpm preview:record` sem cenário falha em `scripts/test-vtt.cjs`: o roteiro
  procura botões "Tamanho N por N células", que o menu de token não tem mais.
  É anterior a esta branch. Use o cenário `studio-table`.
- Quatro testes falham também no commit `f2f3fce1`: dois em
  `auth-login-v2.test.tsx`, um em `routes.test.tsx` e um em
  `ia-mesa-sheet-batch.test.ts`.
- Mapas antigos de templo, gruta, forja e canal podem ter casas presas ou peças
  sobrepostas. Os códigos antigos refazem esses mapas iguais. Nos três
  primeiros, rearrumar a sala corrige.

## Decisões arquiteturais

- **Informação de cena é derivada na hora de desenhar.** Recinto, rocha e luz
  saem das paredes e da transparência do piso. Nada novo é salvo.
- **Gerado ou manual** se distingue pelos ids `furnished-…`, pela marca
  `preserveFurnishing` e pelo UUID das peças colocadas à mão.
- **Remoções ficam em `removedFurnishings`**, campo opcional do mapa com id, tipo
  e posição da peça. Versões antigas do editor ignoram e conservam o campo. Como
  o histórico guarda o mapa inteiro, o Desfazer também o restaura.
- **Funções novas de sala ficam em `roomLabels[].chamber`**, e não em `purpose`,
  porque versões antigas quebram com um `purpose` que não conhecem.
- **Opção nova do gerador pede versão 8 do código da planta.** Códigos 1 a 7 não
  têm densidade nem arquitetura e refazem o mapa original, o que
  `studio-plant-compat.test.ts` confere.
- **Poça própria só para grutas** (`studio-pool.ts`). Canais e cais seguem com
  `studio-water.ts`.
- **A mesa guarda a partida em memória**, por `snapshot()`, enquanto o editor
  está aberto. Recarregar a página ainda perde o combate.
- **Portas em combate** usam o mesmo alcance da campanha (`DOOR_REACH_CELLS`).

## Métricas de performance

Mediana de quatro rodadas alternadas, M3 Pro, Chromium sem janela, semente 37.
Base: `a106d411`. Novo: `3d2fecd1`. Os ciclos 2, 3 e 5 não mudaram o que é
desenhado por quadro.

| Cena | Tela | p95 antes (ms) | p95 depois (ms) | Chamadas |
| --- | --- | --- | --- | --- |
| Cripta | desktop | 5,05 | 5,00 | 141 → 161 |
| Cripta | 390 px | 4,35 | 4,25 | 141 → 161 |
| Gruta | desktop | 4,60 | 4,80 | 55 → 51 |
| Gruta | 390 px | 4,00 | 4,10 | 55 → 51 |
| Templo | desktop | 4,60 | 5,00 | 116 → 105 |
| Templo | 390 px | 4,05 | 4,20 | 116 → 105 |

Visão do grupo na Cripta de Salmoura, no mesmo computador: p50 de 4,3 para 6,0 ms
no desktop e de 2,9 para 4,7 ms em 390 px; p95 de 6,5 para 9,2 ms e de 5,2 para
7,1 ms. A suavização da borda não mudou o tempo além da variação entre rodadas.

O limite para 60 FPS é 16,7 ms. Os números são de um computador rápido e não
provam o desempenho em celular intermediário. Memória não foi medida.

## Próximas tarefas priorizadas

1. Condições e armadilha que desconta PV.
2. Etiquetas desenhadas por cima da névoa.
3. Piso próprio de gruta.
4. Atualizar ou aposentar `scripts/test-vtt.cjs`.

## Como retomar

1. Trabalhe em `garbini/vtt-fantasia-3d`. Leia também `docs/vtt/HANDOFF.md`.
2. `pnpm install` e `pnpm vite --port 5190`. Abra `/vtt-v2.html`.
3. Testes: `npx vitest run src/components/vtt-v2 src/components/vtt src/lib/vtt`.
   Com o computador carregado, some `--testTimeout=60000 --maxWorkers=3`.
4. Vídeo e captura, depois de `pnpm run build`:
   `VTT_PREVIEW_SCENARIO=studio-table pnpm preview:record`. O build precisa de
   `VITE_SUPABASE_URL` e `VITE_SUPABASE_KEY`; valores locais fictícios bastam.
5. Não faça merge na `main` nem toque em produção sem aprovação.
