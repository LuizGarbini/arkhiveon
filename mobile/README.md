# Arkhiveon mobile

App Android e iOS em React Native com Expo (SDK 58). É um projeto separado do app web: tem `package.json` e `pnpm-lock.yaml` próprios.

## Rodar

```bash
cd mobile
pnpm install
pnpm start
```

Abra no celular com um Expo Go compatível com o SDK 58, lendo o QR code na mesma rede Wi-Fi. `pnpm web` abre no navegador. As teclas `a` e `i` do terminal só funcionam com emulador Android ou simulador iOS instalado.

## Antes de abrir um PR

```bash
pnpm typecheck                              # em mobile/
pnpm dlx expo-doctor                        # em mobile/
pnpm exec biome check --write mobile/src    # na raiz do repositório
```

Para adicionar bibliotecas, use `pnpm exec expo install <pacote>`: ele escolhe a versão que combina com o SDK.

## Onde fica cada coisa

| Pasta | Conteúdo |
| --- | --- |
| `src/app/boas-vindas/` | Onboarding: boas-vindas, perguntas, montagem da mesa, primeiro d20 e resumo |
| `src/app/(abas)/` | Início, Grimório, Sessões e Perfil |
| `src/app/registro.tsx`, `dado.tsx`, `conta.tsx` | Modais |
| `src/components/` | Componentes compartilhados |
| `src/lib/mesa.ts` | Store (zustand), salva no aparelho com AsyncStorage |
| `src/lib/passos.ts` | Ordem, validação e falas das perguntas do onboarding |
| `src/lib/sistemas.ts` | Sistemas de RPG, copiados de `src/lib/systems.ts` do web |
| `src/theme/tokens.ts` | Cores do design system convertidas para HSL, claro e escuro |
| `assets/mestre/` | Animações do Mestre Vinte (WebP com fundo transparente) |

Para repetir o onboarding: **Perfil → Refazer o onboarding**. Isso apaga os dados daquele aparelho.

## O que falta

- **Login e cadastro.** Os botões "Já tenho conta" e "Criar conta" abrem `src/app/conta.tsx`, que hoje só avisa "em breve". É ali que o fluxo entra.
- **Sincronizar com o backend.** Nada sai do aparelho ainda: respostas e anotações vivem só em `mesa.ts`.
- **Testar em aparelhos reais:** teclado nas perguntas, vibração, áreas seguras, modais e a opção "reduzir movimento".
- **Decidir o identificador.** O app usa `com.arkhiveon.app`, o mesmo do Android em Capacitor. Com isso, os dois não convivem no mesmo aparelho.
