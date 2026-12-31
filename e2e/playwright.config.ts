import { defineConfig, devices } from "@playwright/test";
import { BASE_URL, SUPABASE_ANON_KEY, SUPABASE_URL } from "./ambiente";

// Suíte de ponta a ponta: build local do app + Supabase local.
// Como rodar: e2e/README.md.
export default defineConfig({
	testDir: ".",
	testMatch: "**/*.e2e.ts",
	// Artefatos de falha em pasta já ignorada pelo Git.
	outputDir: "../docs/previews/e2e-resultados",
	// As telas compartilham o mesmo Supabase local: uma de cada vez.
	workers: 1,
	fullyParallel: false,
	retries: 0,
	forbidOnly: Boolean(process.env.CI),
	reporter: [["list"]],
	// Limites folgados: o banco local e o Pixi demoram em máquina carregada.
	timeout: 120_000,
	expect: { timeout: 30_000 },
	use: {
		...devices["Desktop Chrome"],
		baseURL: BASE_URL,
		viewport: { width: 1440, height: 900 },
		locale: "pt-BR",
		actionTimeout: 30_000,
		navigationTimeout: 60_000,
		trace: "retain-on-failure",
		screenshot: "only-on-failure",
	},
	webServer: {
		// Reaproveita um servidor que já esteja na porta; senão compila e serve.
		command: `node servidor.mjs ${BASE_URL} ${SUPABASE_URL} ${SUPABASE_ANON_KEY}`,
		url: BASE_URL,
		reuseExistingServer: true,
		timeout: 600_000,
		stdout: "pipe",
	},
});
