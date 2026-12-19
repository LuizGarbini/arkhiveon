import { spawn } from "node:child_process";
import { preview } from "vite";

async function main() {
	const server = await preview({
		configLoader: "runner",
		preview: { host: "127.0.0.1", port: 4173, strictPort: true },
	});
	try {
		const scenario = process.env.VTT_PREVIEW_SCENARIO;
		const isP2b = ["p2b", "p2b-retry"].includes(scenario ?? "");
		const scripts =
			scenario === "dashboard-flat"
				? ["scripts/preview-dashboard-flat.cjs"]
				: scenario === "studio-table"
				? ["scripts/preview-studio-table.cjs"]
				: scenario === "ficha-mobile"
				? ["scripts/preview-ficha-mobile.cjs"]
				: isP2b
					? ["scripts/test-vtt-p2b.cjs"]
					: scenario === "dice-button"
						? ["scripts/test-vtt-dice-button.cjs"]
						: scenario === "storage-card"
							? ["scripts/preview-storage-card.cjs"]
							: scenario === "u1-v2r2-fit"
								? ["scripts/preview-u1-v2r2-fit.cjs"]
								: scenario === "u1-v2r2"
									? ["scripts/preview-u1-v2r2.cjs"]
									: scenario === "fix-ca-armadura"
										? ["scripts/preview-fix-ca-armadura.cjs"]
								: scenario === "vtt-review"
											? // Desatualizado: ainda espera a barra de cenas e o menu do PR 84.
												["scripts/test-vtt-review.cjs"]
											: ["scripts/test-vtt.cjs"];
		for (const script of scripts) {
			await new Promise<void>((resolve, reject) => {
				const child = spawn(process.execPath, [script], {
					stdio: "inherit",
					windowsHide: true,
					env: {
						...process.env,
						VTT_BASE_URL: "http://127.0.0.1:4173",
						VTT_RECORD: "1",
					},
				});
				child.on("error", reject);
				child.on("exit", (code) =>
					code === 0
						? resolve()
						: reject(
								new Error(`O preview da mesa falhou (${script}): ${code}`),
							),
				);
			});
		}
		const fichaOut =
			process.env.FICHA_PREVIEW_OUT || "docs/previews/ficha-mobile/f1-cabecalho";
		console.log(
			scenario === "studio-table"
				? "Preview da mesa do Studio: docs/previews/latest-preview.webm e studio-mobile-preview.webm"
				: scenario === "ficha-mobile"
				? `Preview da ficha validado: ${fichaOut}`
				: isP2b
					? "Preview P2b validado: docs/previews/vtt-82-p2b"
					: scenario === "dice-button"
						? `Preview de dados validado: ${process.env.VTT_DICE_OUTPUT || "docs/previews/vtt-dados-botao"}`
						: scenario === "storage-card"
							? `Preview do card de cota validado: ${process.env.STORAGE_CARD_PREVIEW_OUT || "/workspace/arkhiveon/previews/plano-pro-cota/u1-card"}`
							: scenario === "u1-v2r2-fit"
								? `Medida V2 r2 (Convidado Pro): ${process.env.U1_V2R2_OUT || "/workspace/arkhiveon/previews/plano-pro-cota/u1-card-v2r2"}`
								: scenario === "u1-v2r2"
									? `Folha V2 r2 opção B: ${process.env.U1_V2R2_OUT || "/workspace/arkhiveon/previews/plano-pro-cota/u1-card-v2r2"}`
									: scenario === "fix-ca-armadura"
										? `Preview do cabeçalho (CA): ${process.env.FIX_CA_PREVIEW_OUT || "/workspace/arkhiveon/previews/ficha/fix-ca-armadura-base-zero"}`
								: "Preview validado: docs/previews/latest-preview.png, latest-preview.webm e vtt-mobile-preview.webm",
		);
	} finally {
		await new Promise<void>((resolve, reject) =>
			server.httpServer.close((error) => (error ? reject(error) : resolve())),
		);
	}
}
main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
