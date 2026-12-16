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

**Ciclo 7: materiais e atmosfera**

- Gruta e forja têm chão de terra e rocha própria; templo e cripta, lajes;
  ruas, calçada de pedra. Poças e lava se movem.
- Cada ambiente tem o próprio ar (poeira, brasas, umidade), em
  `studio-room-atmosphere.ts`.
- Cenas ao ar livre têm Dia, Entardecer e Noite. Uma bruma baixa dissolve a borda
  do mapa no lugar do corte reto.

**Ciclo 8: condições, armadilhas e segredos**

- A mesa de teste tem Em chamas, Caído e Atordoado, e armadilhas que descontam PV
  dentro e fora do combate. "Descansar" recupera a personagem.
- Nomes ficam por cima da névoa.
- Área de efeito não conta nem cita quem está escondido.

**Ciclo 9: primeira tela e roteiro de preview**

- "Gerar planta" é a primeira opção de mapa novo. No celular, mapa e ferramentas
  cabem na primeira tela.
- `pnpm preview:record` sem cenário voltou a passar.
- Toda cripta com ossuário traz a pista da descida. Antes, 42 de 1.200 saíam sem.

**Ciclo 10: peças escondidas**

- Peça atrás de móvel, parede, escada ou telhado mostra a silhueta só no trecho
  ocultado, na mesa de teste e na campanha. A cor diz se está escolhida, se é a
  vez dela ou se é inimiga. Quem usa retrato aparece pelo próprio retrato.
- Um toque até 22 px do centro de uma peça escondida vale como toque nela.
- Peça sob névoa, só na memória ou fora de visão nunca ganha silhueta, mesmo com
  o móvel da frente à vista.
- Custa até 3 chamadas por peça que pode estar escondida e nenhuma pelas demais.

## Objetivos pendentes

- Teste em celular físico. Só houve emulação em 390 px.
- Conferência na mesa de campanha, que exige conta.
- Clima (neblina, garoa) só existe no bairro do canal.
- A partida da mesa de teste se perde ao recarregar a página.

## Problemas encontrados

- `scripts/test-vtt-review.cjs` (cenário `vtt-review`) descreve uma interface que
  não existe mais. Está marcado como desatualizado.
- Abrir e fechar a prévia 3D deixa cerca de 0,3 MB por vez na memória do
  navegador. Já era assim em `0a5b43a5`. A memória de vídeo é liberada.
- Dois servidores Vite com o mesmo `node_modules` disputam o cache e a página
  quebra com "Invalid hook call". Para comparar versões, sirva os builds.
- Mapas antigos de templo, gruta, forja e canal podem ter casas presas ou peças
  sobrepostas. Os códigos antigos refazem esses mapas iguais. Nos três
  primeiros, rearrumar a sala corrige.

## Decisões arquiteturais

- **A silhueta é decidida por pixel** (`studio-token-silhouette.ts`), com teste de
  profundidade invertido e estêncil. Esvaecer o móvel foi descartado: a silhueta
  já resolve a leitura, sem transição que pisque ao girar. As peças são
  desenhadas depois do cenário opaco (`TOKEN_RENDER_ORDER`). Cenário opaco
  montado depois das miniaturas precisa passar por `occluders.scan`.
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
  `studio-plant-compat.test.ts` confere. Única exceção: a pia com a pista entra
  nas criptas em que faltava.
- **Poça própria só para grutas** (`studio-pool.ts`). Canais e cais seguem com
  `studio-water.ts`.
- **A mesa guarda a partida em memória**, por `snapshot()`, enquanto o editor
  está aberto. Recarregar a página ainda perde o combate.
- **Portas em combate** usam o mesmo alcance da campanha (`DOOR_REACH_CELLS`).

## Métricas de performance

Mediana de três rodadas alternadas, builds de produção, M3 Pro, Chromium sem
janela. Base: `0a5b43a5`. O limite para 60 FPS é 16,7 ms.

| Cena (salas) | p95 desktop (ms) | p95 390 px (ms) | Abrir a 3D, desktop (ms) | Chamadas |
| --- | --- | --- | --- | --- |
| Cripta (4) | 3,6 → 3,6 | 3,1 → 3,7 | 959 → 989 | 107 → 108 |
| Cripta (8) | 4,0 → 4,0 | 3,4 → 3,9 | 1.033 → 1.050 | 211 → 212 |
| Gruta (8) | 3,5 → 3,5 | 3,1 → 3,6 | 1.067 → 1.204 | 63 → 64 |
| Forja (8) | 3,3 → 3,4 | 3,0 → 3,6 | 1.363 → 1.398 | 85 → 85 |
| Canal (6) | 4,1 → 4,1 | 3,7 → 4,0 | 1.503 → 1.453 | 249 → 250 |

Memória do navegador após 18 aberturas da 3D: 16,2 → 16,6 MB, com coleta forçada.

Os números são de um computador rápido e não provam o desempenho em celular
intermediário. Quando os quadros atrasam, a resolução da cena cai sozinha.

## Próximas tarefas priorizadas

1. Medir em celular físico intermediário.
2. Clima nos outros temas ao ar livre.
3. Guardar a partida da mesa de teste ao recarregar.

## Como retomar

1. Trabalhe em `garbini/vtt-fantasia-3d`. Leia também `docs/vtt/HANDOFF.md`.
2. `pnpm install` e `pnpm vite --port 5190`. Abra `/vtt-v2.html`.
3. Testes: `npx vitest run src/components/vtt-v2 src/components/vtt src/lib/vtt`.
   Com o computador carregado, some `--testTimeout=60000 --maxWorkers=3`.
4. Vídeo e captura, depois de `pnpm run build`:
   `VTT_PREVIEW_SCENARIO=studio-table pnpm preview:record`. O build precisa de
   `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`; valores locais fictícios bastam.
5. Não faça merge na `main` nem toque em produção sem aprovação.
