import { Pencil } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/form-tabs";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
	useMapUpload,
	VTTMapDropzone,
	type VTTMapImage,
} from "@/components/vtt/vtt-map-dropzone";
import type { VTTScene } from "@/lib/vtt/types";

type SceneEdit = Partial<
	Pick<VTTScene, "name" | "arrivalText" | "mapImageUrl" | "width" | "height">
>;

interface VTTSceneEditDialogProps {
	scene: VTTScene;
	onSave: (sceneId: string, updates: SceneEdit) => Promise<boolean>;
	onClose: () => void;
}

export function VTTSceneEditDialog({
	scene,
	onSave,
	onClose,
}: VTTSceneEditDialogProps) {
	const nameId = useId();
	const phraseId = useId();
	const [name, setName] = useState(scene.name);
	const [phrase, setPhrase] = useState(scene.arrivalText ?? "");
	const [replacement, setReplacement] = useState<VTTMapImage | null>(null);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const upload = useMapUpload(scene.campaignId, setReplacement);
	const currentMap = scene.mapImageUrl
		? {
				url: scene.mapImageUrl,
				width: scene.width,
				height: scene.height,
				name: scene.name,
			}
		: null;
	const trimmedName = name.trim();
	const trimmedPhrase = phrase.trim();
	const phraseChanged = trimmedPhrase !== (scene.arrivalText ?? "");
	const changed =
		trimmedName !== scene.name || phraseChanged || replacement !== null;

	function close() {
		if (saving) return;
		upload.cancel();
		onClose();
	}

	async function save(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!trimmedName || !changed || saving || upload.isUploading) return;
		const updates: SceneEdit = {};
		if (trimmedName !== scene.name) updates.name = trimmedName;
		if (phraseChanged) updates.arrivalText = trimmedPhrase || null;
		if (replacement) {
			updates.mapImageUrl = replacement.url;
			updates.width = replacement.width;
			updates.height = replacement.height;
		}
		setSaving(true);
		setError(null);
		try {
			if (!(await onSave(scene.id, updates)))
				throw new Error("Não foi possível salvar a cena. Tente novamente.");
			onClose();
		} catch (cause) {
			setError(
				cause instanceof Error
					? cause.message
					: "Não foi possível salvar a cena.",
			);
		} finally {
			setSaving(false);
		}
	}

	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open) close();
			}}
		>
			<DialogContent className="vtt-dialog max-h-[90dvh] max-w-md overflow-y-auto">
				<DialogHeader>
					<DialogTitle className="flex items-center gap-2 font-display text-lg">
						<Pencil className="size-5 text-primary" />
						Editar cena
					</DialogTitle>
					<DialogDescription>
						Altere o nome, a frase de chegada ou a imagem. Os tokens ficam nas
						mesmas posições.
					</DialogDescription>
				</DialogHeader>
				<form onSubmit={save} className="space-y-4">
					<fieldset disabled={saving} className="space-y-4">
						<Field label="Nome da cena" htmlFor={nameId}>
							<Input
								id={nameId}
								value={name}
								onChange={(event) => setName(event.target.value)}
								required
								className="h-11 text-base"
							/>
						</Field>
						<Field label="Frase de chegada (opcional)" htmlFor={phraseId}>
							<Textarea
								id={phraseId}
								value={phrase}
								onChange={(event) => setPhrase(event.target.value)}
								maxLength={240}
								rows={2}
								placeholder="Ex.: Chove de lado. O farol está apagado."
								aria-describedby={`${phraseId}-hint`}
								className="text-base"
							/>
							<p
								id={`${phraseId}-hint`}
								className="mt-1 text-xs text-muted-foreground"
							>
								Todos leem junto com o nome quando a cena abre. Não escreva
								segredos aqui.
							</p>
						</Field>
						<Field label="Imagem do mapa">
							<VTTMapDropzone
								campaignId={scene.campaignId}
								upload={upload}
								value={replacement ?? currentMap}
								label="Trocar imagem do mapa"
								onRemove={replacement ? () => setReplacement(null) : undefined}
							/>
						</Field>
					</fieldset>
					{error && (
						<p role="alert" className="text-sm text-destructive">
							{error}
						</p>
					)}
					<div className="flex justify-end gap-2 border-t border-border/40 pt-3">
						<Button
							type="button"
							variant="ghost"
							className="h-11 px-4"
							disabled={saving}
							onClick={close}
						>
							Cancelar
						</Button>
						<Button
							type="submit"
							className="h-11 px-4"
							disabled={
								!trimmedName || !changed || saving || upload.isUploading
							}
						>
							{saving ? "Salvando…" : "Salvar alterações"}
						</Button>
					</div>
				</form>
			</DialogContent>
		</Dialog>
	);
}
