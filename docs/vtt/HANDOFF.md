# Retomada do VTT Beta

O objetivo é construir um VTT original do Arkhiveon com qualidade visual e de jogo pelo menos no nível das referências do VVD e do vídeo de combate. A proposta inclui cenas 3D detalhadas, especialmente dungeons e interiores, criação e ajuste de mapas acessíveis ao mestre, combate legível, dados físicos, ambiência, exploração e multiplayer. Preserve o VTT Clássico e a opção de voltar. O trabalho continua depois de validar uma dungeon completa.

## Por onde retomar

- Repositório `LuizGarbini/arkhiveon`, branch `garbini/map-studio-cais-3d`. Consulte o HEAD remoto, o status do worktree e os commits recentes antes de editar. Siga o `AGENTS.md` vigente, inclusive quando o arquivo histórico `CONTEXT.md` descrever um processo antigo.
- Em `/vtt-v2.html`, abra **Experimentar mesa → Cripta de Salmoura → Vista 3D**. A cripta é a cena de referência para validar a experiência da entrada ao fim do combate. `src/components/vtt-v2/` concentra o Studio e o renderer Three.js. A mesa de campanha e a sincronização vivem em `src/components/vtt/`, `src/lib/vtt/` e na rota `src/routes/campaigns/$campaignId/vtt.tsx`.
- Já há evidência local de dois participantes autenticados, troca de cena, iniciativa e dano em tempo real. O golpe final foi validado em WebGL com a barra chegando a 0 PV no impacto e a miniatura caindo em seguida. Não atribua a esses testes fluidez em aparelho físico, acabamento visual equivalente ao VVD ou prontidão geral para produção.
- Próxima frente recomendada: leve o relevo e a composição da cripta artesanal a uma cripta procedural editável. O parecer inicial do Neon Medium sugere lajes cosméticas em um lote de instâncias por mapa, com variações determinísticas, juntas e bordas junto às paredes. Preserve o piso de seleção, o grid e as colisões. Compare câmera alta e inclinada, verifique quantos draws foram somados e meça o custo contra a cena atual no mesmo aparelho. Depois valide uma partida completa com mestre e jogador, passagem, névoa, descobertas, dados e combate. Amplie o padrão para interiores e outros temas a partir dessa evidência.
- Rode testes focados e Biome durante a implementação. A política de previews, branches e PR está no `AGENTS.md`. A branch Beta pode receber commits de feature, com revisão antes de qualquer merge ou deploy.

## Orquestração entre contas

O GPT ativo coordena e integra. Abra trabalhos paralelos em worktrees e branches diferentes, com arquivos ou módulos de responsabilidade explícita. Aponte cada trabalho para esta branch de integração e para um commit base. Peça evidência reproduzível e revise o diff e os testes antes de trazer qualquer mudança. Para pareceres independentes, passe um recorte curto na entrada e peça uma resposta curta. Use uma issue ou checklist do GitHub por entrega para guardar o responsável, modelo, commit-base, escopo, critério de aceite, status e evidência. Mantenha um coordenador ativo e inicie trabalhos em paralelo quando puderem ser integrados sem depender um do outro.

- **Cursor**. CLI oficial em `~/.local/bin/agent` no Mac. Valide a sessão com `agent status` e os identificadores com `agent --list-models`. Use apenas **Grok 4.7** com modelo explícito, sem Auto. Use `grok-4.7-low` e modo `ask` para revisões pequenas. Suba o nível do mesmo modelo só quando o problema exigir. Qualquer outro modelo precisa de necessidade concreta e alinhamento com Luiz. A cota do Cursor deve ser poupada. Evite fan-out e repetição automática. Se o painel ou a sessão indicar saldo baixo, avise Luiz antes de iniciar outra tarefa. Pare ao receber erro de limite.
- **Antigravity**. CLI original em `~/.local/bin/agy` no Mac. Confira a conta em `agy login --status`, a cota em `agy usage` e o modelo em `agy models`. Comece em `gemini-4-neon-medium`. Luiz autorizou usar a cota incluída do Antigravity para dividir o trabalho, inclusive a janela disponível de cinco horas. Consulte também o limite semanal e pare quando qualquer limite bloquear ou houver indicação de cobrança adicional. Passe o contexto diretamente para pareceres que dispensam ferramentas. Preserve login e execução na CLI original, sem repassar tokens, servir o modelo por proxy ou automatizar trocas de conta. [Regras oficiais do Antigravity](https://antigravity.google/docs/faq/)
- **Grok Bot**. No plano de US$ 60 informado por Luiz, o Bot tem uma cota semanal separada do Grok Build. Execute as tarefas delegadas no próprio Grok Bot, usando a cota semanal dele. Qualquer uso da CLI do Build é uma decisão do coordenador e consome a pool do Build. Avise Luiz quando o saldo visível do Bot estiver baixo ou houver alerta de limite. Se o bot de design estiver disponível, delegue a ele uma comparação visual com VVD e Dungeon Alchemist e peça critérios verificáveis em desktop e celular. Use os outros bots apenas para entregas independentes com escopos explícitos. O GPT ativo continua responsável pela integração. [Grok Bot](https://docs.grok.com/grok-bot/overview)
- Em outra máquina, autentique cada CLI no navegador da própria máquina. GitHub leva o código e o contexto entre as contas do GPT. Cada serviço mantém a própria sessão e cota. Se a ferramenta estiver bloqueada, continue as tarefas independentes e registre o erro específico.

## Prompt para outra conta do GPT

> Continue o VTT Beta do Arkhiveon a partir de `docs/vtt/HANDOFF.md` em `garbini/map-studio-cais-3d`. Confira o estado remoto, siga o `AGENTS.md` e preserve o objetivo completo. Use Antigravity e Cursor pelas CLIs oficiais conforme as regras do handoff. Distribua somente trabalhos independentes, valide as entregas e integre na beta.

## Skills sugeridas

- `prototype` para validar a composição de uma cena antes de expandir o gerador.
- `implement` para mudanças no renderer e no editor.
- `qa` para validar o fluxo de mestre e jogador e registrar limites da evidência.
