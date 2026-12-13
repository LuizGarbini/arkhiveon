import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";

export type VTTImportedAdventure = {
	sceneId: string;
	sceneName: string;
	title?: string;
	guideSaved: boolean;
};

export function VTTAdventureReady({
	adventure,
	onPublish,
	onClose,
}: {
	adventure: VTTImportedAdventure;
	onPublish: (sceneId: string) => Promise<void>;
	onClose: () => void;
}) {
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const inFlight = useRef(false);

	async function publish() {
		if (inFlight.current) return;
		inFlight.current = true;
		setBusy(true);
		setError(null);
		try {
			await onPublish(adventure.sceneId);
			onClose();
		} catch (cause) {
			setError(
				cause instanceof Error
					? cause.message
					: "Não foi possível publicar a cena. Tente novamente.",
			);
		} finally {
			inFlight.current = false;
			setBusy(false);
		}
	}

	return (
		<Dialog
			open
			onOpenChange={(next) => {
				if (!next && !inFlight.current) onClose();
			}}
		>
			<DialogContent
				className="vtt-dialog max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain sm:max-w-lg"
				showCloseButton={!busy}
			>
				<DialogHeader>
					<DialogTitle className="font-display text-xl">
						{adventure.title
							? "Aventura importada"
							: "Cenas conectadas prontas"}
					</DialogTitle>
					<DialogDescription>
						{adventure.title
							? `${adventure.title} está na sua lista de cenas. A publicação abre a cena inicial para os jogadores da mesa.`
							: "Os mapas e as passagens estão prontos. Publique a cena inicial quando quiser reunir os jogadores."}
					</DialogDescription>
				</DialogHeader>
				<div className="min-w-0 rounded-lg border border-border/70 bg-card p-3">
					<p className="text-xs text-muted-foreground">Cena inicial</p>
					<p className="mt-1 break-words font-medium">{adventure.sceneName}</p>
				</div>
				{adventure.guideSaved && (
					<p className="text-sm text-muted-foreground">
						O roteiro está nas suas Notas do mestre.
					</p>
				)}
				{error && (
					<p role="alert" className="text-sm text-destructive">
						{error}
					</p>
				)}
				<div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
					<Button
						type="button"
						size="touch"
						variant="ghost"
						disabled={busy}
						onClick={onClose}
					>
						Continuar preparando
					</Button>
					<Button
						type="button"
						size="touch"
						disabled={busy}
						onClick={() => void publish()}
					>
						{busy ? "Publicando…" : "Publicar para jogadores"}
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	);
}
