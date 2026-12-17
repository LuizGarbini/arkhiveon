import { useDeferredValue, useId, useMemo, useRef, useState } from "react";
import { useCampaignItems } from "@/components/character-sheet/use-linked-items";
import { EntityLinkManager } from "@/components/entity-links";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
	SelectContent,
	SelectItem,
	SelectRoot,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { readEntityLinks } from "@/lib/entity-links";
import { DISCOVERY_KIND_LABELS, discoveryKind } from "@/lib/vtt/discovery-kind";
import {
	removeSceneDiscovery,
	type SceneDiscoveryDraft,
	saveSceneDiscovery,
} from "@/lib/vtt/discovery-sync";

import { useActiveCampaignContext } from "@/lib/worldbuilding/hooks";
import {
	passesScope,
	type ScopedContent,
} from "@/lib/worldbuilding/visibility";

export type EditorState = {
	id: string;
	x: number;
	y: number;
	suggestedLabel?: string;
	current?: SceneDiscoveryDraft;
};

export function DiscoveryEditor({
	sceneId,
	editor,
	onClose,
	onSaved,
	onSaveDraft,
	onRemoveDraft,
	studio,
}: {
	sceneId: string;
	editor: EditorState;
	onClose: () => void;
	onSaved: () => void;
	onSaveDraft?: (draft: SceneDiscoveryDraft) => void | Promise<void>;
	onRemoveDraft?: () => void | Promise<void>;
	studio?: { publishable: boolean };
}) {
	const [row] = useState(editor.current);
	const [kind, setKind] = useState(() => discoveryKind(row?.kind));
	const [openWithoutRoll, setOpenWithoutRoll] = useState(row?.difficulty === 0);
	const directOpen = kind === "treasure" && openWithoutRoll;
	const { items } = useCampaignItems();
	const campaign = useActiveCampaignContext();
	const useCatalog = !studio;
	const catalog = useMemo(
		() =>
			campaign && useCatalog
				? items
						.filter(
							(item: ScopedContent) =>
								item.worldId === campaign.worldId &&
								item.visibility === "public" &&
								(!item.share ||
									item.share === "table" ||
									item.share === "players") &&
								passesScope(item, campaign),
						)
						.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
				: [],
		[items, campaign, useCatalog],
	);
	const [rewardItemId, setRewardItemId] = useState(
		useCatalog ? (row?.reward_item_id ?? "") : "",
	);
	const rewardItem = catalog.find(({ id }) => id === rewardItemId);
	const [looseRewardName, setLooseRewardName] = useState(
		row?.reward_name ?? "",
	);
	const rewardName =
		rewardItem?.name.trim().slice(0, 120) ?? looseRewardName.trim();
	const missingReward =
		kind === "treasure" && Boolean(rewardItemId) && !rewardItem;
	const [entityLinks, setEntityLinks] = useState(() =>
		readEntityLinks(row?.entity_links),
	);
	const [text, setText] = useState(() => ({
		title: row?.title ?? "",
		body: row?.body ?? "",
	}));
	const deferredText = useDeferredValue(text);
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
			if (draft) await (onSaveDraft ?? saveSceneDiscovery)(draft);
			else if (onRemoveDraft) await onRemoveDraft();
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
					<DialogTitle>
						{studio
							? row
								? "Editar descoberta"
								: "Nova descoberta"
							: row
								? "Editar pista"
								: "Nova pista"}
					</DialogTitle>
					<DialogDescription>
						{studio
							? studio.publishable
								? "A descoberta acompanha este objeto no mapa."
								: "Para incluir esta descoberta ao publicar, deixe o objeto visível na camada de objetos e posicione-o em terreno caminhável."
							: row?.shared_letter
								? "A mesa já recebeu esta carta. Editar a pista preserva o texto compartilhado no Diário."
								: "Defina o que o jogador encontra e como o teste pode mudar o resultado."}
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
							skill:
								value("skill") ||
								(directOpen ? (row?.skill ?? "Investigação") : ""),
							title: value("title") || (kind === "treasure" ? rewardName : ""),
							body:
								value("body") ||
								(kind === "treasure" ? "Tesouro encontrado." : ""),
						};
						if (
							!fields.label ||
							!fields.skill ||
							!fields.title ||
							!fields.body ||
							(kind === "treasure" && !rewardName) ||
							missingReward ||
							(kind === "trap" && !value("trapConsequence"))
						) {
							setError("Preencha os campos obrigatórios da descoberta.");
							return;
						}
						void write({
							id: editor.id,
							scene_id: sceneId,
							x_ratio: editor.x,
							y_ratio: editor.y,
							...fields,
							kind,
							...((entityLinks.length > 0 ||
								readEntityLinks(row?.entity_links).length > 0) && {
								entity_links: entityLinks.map(
									({ id, entityKind, entityId, label, note }) => ({
										id,
										entityKind,
										entityId,
										...(label && { label }),
										...(note && { note }),
									}),
								),
							}),
							reward_name: kind === "treasure" ? rewardName : null,
							...((rewardItemId || row?.reward_item_id) && {
								reward_item_id:
									kind === "treasure" ? (rewardItem?.id ?? null) : null,
							}),
							reward_quantity:
								kind === "treasure" ? Number(value("rewardQuantity")) : 1,
							trap_consequence:
								kind === "trap" ? value("trapConsequence") : null,
							...((kind === "trap" || row?.trap_damage != null) && {
								trap_damage:
									kind === "trap" && value("trapDamage")
										? Number(value("trapDamage"))
										: null,
							}),
							difficulty: directOpen ? 0 : Number(value("difficulty")),
							radius_cells: Number(value("radius")),
						});
					}}
				>
					<div className="space-y-1">
						<label className="text-sm font-medium" htmlFor={`${id}-kind`}>
							Tipo de descoberta
						</label>
						<SelectRoot
							value={kind}
							onValueChange={(value) => setKind(discoveryKind(value))}
						>
							<SelectTrigger id={`${id}-kind`}>
								<SelectValue>{DISCOVERY_KIND_LABELS[kind]}</SelectValue>
							</SelectTrigger>
							<SelectContent>
								{Object.entries(DISCOVERY_KIND_LABELS).map(([value, label]) => (
									<SelectItem key={value} value={value}>
										{label}
									</SelectItem>
								))}
							</SelectContent>
						</SelectRoot>
					</div>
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
					{kind === "treasure" && (
						<label
							className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"
							htmlFor={`${id}-direct-open`}
						>
							<Checkbox
								id={`${id}-direct-open`}
								aria-labelledby={`${id}-direct-open-label`}
								checked={openWithoutRoll}
								onCheckedChange={setOpenWithoutRoll}
							/>
							<span id={`${id}-direct-open-label`}>
								Abrir sem teste ao se aproximar
							</span>
						</label>
					)}
					<div
						className={
							directOpen
								? "max-w-32"
								: "grid grid-cols-[minmax(0,1fr)_5rem_6.25rem] gap-2"
						}
					>
						<label
							className={
								directOpen
									? "hidden"
									: "block min-w-0 space-y-1 text-sm font-medium"
							}
							htmlFor={`${id}-skill`}
						>
							Teste
							<Input
								id={`${id}-skill`}
								name="skill"
								disabled={directOpen}
								defaultValue={row?.skill ?? "Investigação"}
								required
								maxLength={60}
							/>
						</label>
						<label
							className={
								directOpen ? "hidden" : "block space-y-1 text-sm font-medium"
							}
							htmlFor={`${id}-difficulty`}
						>
							CD
							<Input
								id={`${id}-difficulty`}
								name="difficulty"
								disabled={directOpen}
								type="number"
								inputMode="numeric"
								min={1}
								max={99}
								required
								defaultValue={row?.difficulty || 12}
							/>
							{kind === "letter" && (
								<span className="block text-xs font-normal text-muted-foreground">
									Com CD 1, abre sem rolar dado.
								</span>
							)}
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
						{kind === "letter"
							? "Título da carta"
							: directOpen
								? "Título do tesouro"
								: "Título ao passar no teste"}
						<Input
							id={`${id}-title`}
							name="title"
							required={kind !== "treasure"}
							maxLength={120}
							value={text.title}
							onChange={(event) =>
								setText({ ...text, title: event.currentTarget.value })
							}
						/>
					</label>
					<label
						className="block space-y-1 text-sm font-medium"
						htmlFor={`${id}-body`}
					>
						{kind === "letter"
							? "Texto da carta"
							: directOpen
								? "Descrição do tesouro"
								: "Descrição ao passar no teste"}
						<Textarea
							id={`${id}-body`}
							name="body"
							required={kind !== "treasure"}
							maxLength={6000}
							value={text.body}
							onChange={(event) =>
								setText({ ...text, body: event.currentTarget.value })
							}
							rows={4}
						/>
					</label>
					{kind === "treasure" && (
						<div className="space-y-2">
							{(catalog.length > 0 || missingReward) && (
								<div className="grid min-w-0 gap-1">
									<label
										htmlFor={`${id}-catalog`}
										className="text-sm font-medium"
									>
										Item do acervo
									</label>
									<SelectRoot
										value={rewardItemId}
										onValueChange={(next) => setRewardItemId(next ?? "")}
									>
										<SelectTrigger
											id={`${id}-catalog`}
											className="min-h-11 w-full"
										>
											<SelectValue>
												{rewardItem?.name ??
													(missingReward
														? "Item indisponível"
														: "Recompensa avulsa")}
											</SelectValue>
										</SelectTrigger>
										<SelectContent>
											<SelectItem value="">Recompensa avulsa</SelectItem>
											{catalog.map((item) => (
												<SelectItem key={item.id} value={item.id}>
													{item.name}
												</SelectItem>
											))}
										</SelectContent>
									</SelectRoot>
									{missingReward && (
										<p className="text-sm text-muted-foreground">
											Escolha um item publicado para esta campanha ou use uma
											recompensa avulsa.
										</p>
									)}
								</div>
							)}
							<div className="flex flex-wrap items-end gap-2">
								{!rewardItemId && (
									<label
										className="min-w-28 flex-1 space-y-1 text-sm font-medium"
										htmlFor={`${id}-reward`}
									>
										Nome da recompensa
										<Input
											id={`${id}-reward`}
											name="rewardName"
											value={looseRewardName}
											onChange={(event) =>
												setLooseRewardName(event.currentTarget.value)
											}
											maxLength={120}
											required
										/>
									</label>
								)}
								<label
									className="block w-24 space-y-1 text-sm font-medium"
									htmlFor={`${id}-quantity`}
								>
									Quantidade
									<Input
										id={`${id}-quantity`}
										name="rewardQuantity"
										type="number"
										inputMode="numeric"
										min={1}
										max={99}
										defaultValue={row?.reward_quantity ?? 1}
										required
									/>
								</label>
							</div>
						</div>
					)}
					{kind === "trap" && (
						<div className="space-y-2">
							<label
								className="block space-y-1 text-sm font-medium"
								htmlFor={`${id}-consequence`}
							>
								Consequência ao falhar
								<Textarea
									id={`${id}-consequence`}
									name="trapConsequence"
									defaultValue={row?.trap_consequence ?? undefined}
									maxLength={6000}
									rows={3}
									required
								/>
							</label>
							<label
								className="block max-w-52 space-y-1 text-sm font-medium"
								htmlFor={`${id}-trap-damage`}
							>
								Dano automático (opcional)
								<Input
									id={`${id}-trap-damage`}
									name="trapDamage"
									type="number"
									inputMode="numeric"
									min={1}
									max={9999}
									defaultValue={row?.trap_damage ?? undefined}
								/>
							</label>
						</div>
					)}
					<EntityLinkManager
						value={entityLinks}
						onChange={setEntityLinks}
						sourceValues={deferredText}
						maxLinks={32}
					/>
					{error && (
						<p role="alert" className="text-sm text-destructive">
							{error}
						</p>
					)}
					{confirmDelete && (
						<fieldset className="space-y-2 rounded-lg border border-destructive/40 p-2">
							<legend className="px-1 text-sm">
								{onRemoveDraft
									? "Remover a descoberta deste objeto?"
									: row?.shared_letter
										? "Remover a pista, os resultados e a carta do Diário de todos?"
										: "Remover a pista e os resultados desta carta?"}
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
						{row && (!onSaveDraft || onRemoveDraft) && !confirmDelete && (
							<Button
								type="button"
								size="touch"
								variant="ghost"
								disabled={busy}
								onClick={() => setConfirmDelete(true)}
							>
								{onRemoveDraft ? "Remover descoberta" : "Remover pista"}
							</Button>
						)}
						<Button
							type="submit"
							size="touch"
							disabled={busy || confirmDelete || missingReward}
						>
							{studio ? "Salvar descoberta" : "Salvar pista"}
						</Button>
					</div>
				</form>
			</DialogContent>
		</Dialog>
	);
}
