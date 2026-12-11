import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
	removeSceneDiscovery,
	type SceneDiscoveryDraft,
	type SceneDiscoveryRow,
	saveSceneDiscovery,
} from "@/lib/vtt/discovery-sync";

export type EditorState = {
	id: string;
	x: number;
	y: number;
	suggestedLabel?: string;
	current?: SceneDiscoveryRow;
};

export function DiscoveryEditor({
	sceneId,
	editor,
	onClose,
	onSaved,
}: {
	sceneId: string;
	editor: EditorState;
	onClose: () => void;
	onSaved: () => void;
}) {
	const row = editor.current;
	const [confirmDelete, setConfirmDelete] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const pending = useRef(false);
	const id = useId();

	async function write(draft?: SceneDiscoveryDraft) {
		if (pending.current) return;
		pending.current = true;
		setBusy(true);
		setError("");
		try {
			if (draft) await saveSceneDiscovery(draft);
			else await removeSceneDiscovery(sceneId, editor.id);
			onSaved();
		} catch {
			setError(
				draft
					? "Não foi possível salvar a pista."
					: "Não foi possível remover a pista.",
			);
		} finally {
			pending.current = false;
			setBusy(false);
		}
	}

	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open && !pending.current) onClose();
			}}
		>
			<DialogContent className="max-h-[90dvh] overflow-auto">
				<DialogHeader>
					<DialogTitle>{row ? "Editar pista" : "Nova pista"}</DialogTitle>
					<DialogDescription>
						A carta aparece quando o jogador atinge a dificuldade do teste.
					</DialogDescription>
				</DialogHeader>
				<form
					className="space-y-3"
					onSubmit={(event) => {
						event.preventDefault();
						const form = new FormData(event.currentTarget);
						const value = (name: string) => String(form.get(name) ?? "").trim();
						const fields = {
							label: value("label"),
							hint: value("hint"),
							skill: value("skill"),
							title: value("title"),
							body: value("body"),
						};
						if (
							!fields.label ||
							!fields.skill ||
							!fields.title ||
							!fields.body
						) {
							setError("Preencha o nome do objeto, o teste e a carta.");
							return;
						}
						void write({
							id: editor.id,
							scene_id: sceneId,
							x_ratio: editor.x,
							y_ratio: editor.y,
							...fields,
							difficulty: Number(value("difficulty")),
							radius_cells: Number(value("radius")),
						});
					}}
				>
					<label
						className="block space-y-1 text-sm font-medium"
						htmlFor={`${id}-label`}
					>
						Nome do objeto
						<Input
							id={`${id}-label`}
							name="label"
							defaultValue={row?.label ?? editor.suggestedLabel}
							required
							maxLength={80}
							placeholder="Baú da despensa"
						/>
					</label>
					<label
						className="block space-y-1 text-sm font-medium"
						htmlFor={`${id}-hint`}
					>
						Descrição visível
						<Input
							id={`${id}-hint`}
							name="hint"
							defaultValue={row?.hint}
							maxLength={280}
							placeholder="Há um papel dobrado sob a tampa."
						/>
					</label>
					<div className="grid grid-cols-[minmax(0,1fr)_5rem_6.25rem] gap-2">
						<label
							className="block min-w-0 space-y-1 text-sm font-medium"
							htmlFor={`${id}-skill`}
						>
							Teste
							<Input
								id={`${id}-skill`}
								name="skill"
								defaultValue={row?.skill ?? "Investigação"}
								required
								maxLength={60}
							/>
						</label>
						<label
							className="block space-y-1 text-sm font-medium"
							htmlFor={`${id}-difficulty`}
						>
							CD
							<Input
								id={`${id}-difficulty`}
								name="difficulty"
								type="number"
								inputMode="numeric"
								min={1}
								max={99}
								required
								defaultValue={row?.difficulty ?? 12}
							/>
						</label>
						<label
							className="block space-y-1 text-sm font-medium"
							htmlFor={`${id}-radius`}
						>
							Alcance (casas)
							<Input
								id={`${id}-radius`}
								name="radius"
								type="number"
								inputMode="decimal"
								min={0.5}
								max={6}
								step="any"
								required
								defaultValue={row?.radius_cells ?? 1.65}
							/>
						</label>
					</div>
					<label
						className="block space-y-1 text-sm font-medium"
						htmlFor={`${id}-title`}
					>
						Título da carta
						<Input
							id={`${id}-title`}
							name="title"
							required
							maxLength={120}
							defaultValue={row?.title}
						/>
					</label>
					<label
						className="block space-y-1 text-sm font-medium"
						htmlFor={`${id}-body`}
					>
						Texto da carta
						<Textarea
							id={`${id}-body`}
							name="body"
							required
							maxLength={6000}
							defaultValue={row?.body}
							rows={4}
						/>
					</label>
					{error && (
						<p role="alert" className="text-sm text-destructive">
							{error}
						</p>
					)}
					{confirmDelete && (
						<fieldset className="space-y-2 rounded-lg border border-destructive/40 p-2">
							<legend className="px-1 text-sm">
								Remover a pista e os resultados desta carta?
							</legend>
							<div className="flex flex-wrap gap-2">
								<Button
									type="button"
									size="touch"
									variant="destructive"
									disabled={busy}
									onClick={() => void write()}
								>
									Confirmar remoção
								</Button>
								<Button
									type="button"
									size="touch"
									variant="ghost"
									disabled={busy}
									onClick={() => setConfirmDelete(false)}
								>
									Cancelar
								</Button>
							</div>
						</fieldset>
					)}
					<div className="flex flex-wrap justify-end gap-2">
						{row && !confirmDelete && (
							<Button
								type="button"
								size="touch"
								variant="ghost"
								disabled={busy}
								onClick={() => setConfirmDelete(true)}
							>
								Remover pista
							</Button>
						)}
						<Button type="submit" size="touch" disabled={busy || confirmDelete}>
							Salvar pista
						</Button>
					</div>
				</form>
			</DialogContent>
		</Dialog>
	);
}
