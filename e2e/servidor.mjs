// Compila o app apontando para o Supabase local e serve o resultado.
// O Playwright chama este arquivo sozinho (webServer); não precisa rodar à mão.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [baseUrl, supabaseUrl, supabaseAnonKey] = process.argv.slice(2);
if (!baseUrl || !supabaseUrl || !supabaseAnonKey) {
	console.error("uso: node e2e/servidor.mjs BASE_URL SUPABASE_URL ANON_KEY");
	process.exit(1);
}
const { hostname, port } = new URL(baseUrl);
// Pasta já ignorada pelo Git (docs/previews/).
const saida = path.join(raiz, "docs", "previews", "dist-e2e");

const build = spawnSync(
	"pnpm",
	[
		"exec",
		"vite",
		"build",
		"--configLoader",
		"runner",
		"--outDir",
		saida,
		"--emptyOutDir",
	],
	{
		cwd: raiz,
		stdio: "inherit",
		env: {
			...process.env,
			VITE_SUPABASE_URL: supabaseUrl,
			VITE_SUPABASE_ANON_KEY: supabaseAnonKey,
			VITE_SUPABASE_KEY: "",
			VITE_R2_PUBLIC_URL: baseUrl,
		},
	},
);
if (build.status !== 0) process.exit(build.status ?? 1);

const TIPOS = {
	".html": "text/html",
	".js": "text/javascript",
	".css": "text/css",
	".json": "application/json",
	".svg": "image/svg+xml",
	".png": "image/png",
	".webp": "image/webp",
	".jpg": "image/jpeg",
	".woff2": "font/woff2",
	".wasm": "application/wasm",
};

http
	.createServer((pedido, resposta) => {
		const caminho = decodeURIComponent((pedido.url ?? "/").split("?")[0]);
		let arquivo = path.join(saida, path.normalize(caminho));
		if (!arquivo.startsWith(saida)) {
			resposta.writeHead(403).end();
			return;
		}
		// Rota do app (sem extensão): quem responde é o index.html.
		if (!path.extname(arquivo)) arquivo = path.join(saida, "index.html");
		fs.readFile(arquivo, (erro, dados) => {
			if (erro) {
				resposta.writeHead(404).end();
				return;
			}
			resposta
				.writeHead(200, {
					"content-type":
						TIPOS[path.extname(arquivo)] ?? "application/octet-stream",
				})
				.end(dados);
		});
	})
	.listen(Number(port), hostname, () => {
		console.log(`e2e: app servido em ${baseUrl}`);
	});
