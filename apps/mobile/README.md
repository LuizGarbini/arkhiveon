# App do Arkhiveon (React Native)

Telas nativas em Expo, falando direto com o Supabase. A mesa virtual e algumas ferramentas abrem o site dentro do app, já com a sessão da pessoa.

## Rodar

```bash
cp .env.example .env   # preencha EXPO_PUBLIC_ARKHIVEON_SUPABASE_URL e _KEY
pnpm install
pnpm ios               # ou: pnpm android
```

O app usa código nativo e não abre no Expo Go.

## Onde fica cada coisa

- `src/App.tsx`: navegação e avisos de atualização.
- `src/screens/`: uma tela (ou família de telas) por arquivo.
- `src/data.ts`: leitura e gravação no Supabase. `src/entities.ts`: campos de cada tipo de registro.
- `@/` aponta para `src/` do site. Importe só módulos puros (`core/rules`, `lib/store/types`...), sem `import.meta`, store ou componentes.

## Publicação no Android

`.github/workflows/build-apk.yml` gera, assina e publica o APK em `apk-latest` quando o app muda na `main`. Quem já tem o app instalado recebe o aviso de atualização. Para testar uma branch, rode o workflow manualmente: ele gera o arquivo sem publicar.
