import { Download } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { CampaignExport, ExportProgress } from "@/lib/portable/export";
import { formatStorageBytes } from "@/lib/storage/storage-context";
import { useRPGStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { OmittedList, PortableProgress } from "./portable-progress";

const STAGES: Record<ExportProgress["stage"], string> = {
	data: "Reunindo os registros",
	images: "Baixando as imagens",
	file: "Montando o arquivo",
};

export function CampaignExportCard({
	campaignId,
	title = "Exportar campanha",
	className,
}: {
	campaignId: string;
	title?: string;
	className?: string;
}) {
	const control = useRef<AbortController | null>(null);
	const [progress, setProgress] = useState<ExportProgress | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [result, setResult] = useState<CampaignExport | null>(null);

	async function handleExport() {
		const abort = new AbortController();
		control.current = abort;
		setError(null);
		setResult(null);
		setProgress({ stage: "data", done: 0, total: 1 });
		const [{ exportCampaign }, browser] = await Promise.all([
			import("@/lib/portable/export"),
			import("@/lib/portable/browser"),
		]);
		try {
			const { quests, partyLoot, activeCampaignId } = useRPGStore.getState();
			const exported = await exportCampaign({
				client: browser.requireClient(),
				campaignId,
				quests,
				// A mochila do grupo é sempre a da campanha aberta.
				loot: campaignId === activeCampaignId ? partyLoot : [],
				readImage: browser.readOwnImage,
				isOwnImage: browser.isOwnImage,
				onProgress: setProgress,
				signal: abort.signal,
			});
			browser.saveFile(exported.file, exported.name);
			setResult(exported);
		} catch (reason) {
			if (!abort.signal.aborted)
				setError(
					browser.reasonOf(
						reason,
						"Não foi possível reunir a campanha agora. Nada foi alterado: tente de novo.",
					),
				);
		} finally {
			setProgress(null);
		}
	}

	return (
		<div className={cn("space-y-3", className)}>
			<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<div className="min-w-0">
					<h3 className="text-[14px] font-bold text-foreground">{title}</h3>
					<p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-muted-foreground">
						Baixe fichas, mundo, sessões, cenas e imagens num arquivo só. Ele
						inclui seus segredos de mestre, então guarde com cuidado.
					</p>
				</div>
				{progress ? (
					<Button
						key="cancel"
						type="button"
						variant="outline"
						size="touch"
						className="shrink-0"
						onClick={() => control.current?.abort()}
					>
						Cancelar
					</Button>
				) : (
					<Button
						key="export"
						type="button"
						variant="outline"
						size="touch"
						className="shrink-0"
						onClick={() => void handleExport()}
					>
						<Download aria-hidden />
						{result ? "Exportar de novo" : "Exportar"}
					</Button>
				)}
			</div>
			{progress ? (
				<PortableProgress
					label={STAGES[progress.stage]}
					done={progress.done}
					total={progress.total}
				/>
			) : null}
			{error ? (
				<p role="alert" className="text-[13px] font-medium text-destructive">
					{error}
				</p>
			) : null}
			{result ? (
				<>
					<output className="block break-words text-[13px] text-foreground">
						Pronto: {result.name} ({formatStorageBytes(result.file.size)}).
					</output>
					<OmittedList items={result.manifest.omitted} />
				</>
			) : null}
		</div>
	);
}
