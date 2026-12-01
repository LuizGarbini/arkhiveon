import { MentionedText } from "@/components/entity-mentions";
import chestArt from "@/components/vtt-v2/object-art/interactive-chest-sheet.webp";
import "./scene-interactive-art.css";
import {
	Crosshair,
	DoorOpen,
	Gem,
	PackageOpen,
	ScrollText,
	Sparkles,
	TriangleAlert,
	X,
} from "lucide-react";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
	canControlVTTToken,
	type VTTCharacterOwner,
} from "@/lib/vtt/permissions";
import {
	type InteractiveAction,
	type InteractivePrompt,
	type InteractiveResult,
	type InteractiveType,
	interactionRPC,
	interactiveLabels,
	interactiveSkills,
	type SceneInteractive,
} from "@/lib/vtt/scene-interactives";
import type { VTTScene } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import {
	InteractiveEditor,
	newInteractive,
	type Placement,
} from "./scene-interactive-editor";

const icons = {
	clue: ScrollText,
	chest: PackageOpen,
	drop: Gem,
	trap: TriangleAlert,
};
const promptLabels = {
	check: "Investigar pista",
	open: "Abrir baú",
	claim: "Recolher saque",
	read: "Ler carta",
	trigger: "Armadilha",
} as const;

type Ticket = { prompt: InteractivePrompt; tokenId: string };
type PlacementDraft = { initial?: SceneInteractive };

function Marker({
	point,
	kind,
	label,
	onClick,
}: {
	point: Placement;
	kind: InteractiveType;
	label: string;
	onClick: () => void;
}) {
	const viewport = useVTTStore((state) => state.viewport);
	const Icon = icons[kind];
	return (
		<button
			type="button"
			aria-label={label}
			title={label}
			onClick={onClick}
			className="pointer-events-auto absolute grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-primary/70 bg-card/95 text-primary shadow-lg outline-none backdrop-blur-md focus-visible:ring-2 focus-visible:ring-primary"
			style={{
				left: viewport.x + point.x * viewport.scale,
				top: viewport.y + point.y * viewport.scale,
			}}
		>
			<Icon size={18} />
		</button>
	);
}

export function SceneInteractives({
	scene,
	owner,
	userId,
	characterOwners,
	isObsidian,
	onExample,
}: {
	scene: VTTScene;
	owner: boolean;
	userId: string;
	characterOwners: readonly VTTCharacterOwner[];
	isObsidian: boolean;
	onExample: () => void;
}) {
	const token = useVTTStore((state) => {
		if (owner) return undefined;
		const controlled = (item: (typeof state.tokens)[number]) =>
			item.sceneId === scene.id &&
			item.layer === "token" &&
			!item.isHidden &&
			item.hpCurrent !== 0 &&
			canControlVTTToken(item, userId, false, characterOwners);
		return (
			state.tokens.find(
				(item) => state.selectedTokenIds.includes(item.id) && controlled(item),
			) ?? state.tokens.find(controlled)
		);
	});
	const tokenId = token?.id;
	const scan = tokenId ? `${tokenId}:${token.x}:${token.y}` : null;
	const [editor, setEditor] = useState(false);
	const [definition, setDefinition] = useState<SceneInteractive | null>(null);
	const [placement, setPlacement] = useState<PlacementDraft | null>(null);
	const [items, setItems] = useState<SceneInteractive[]>([]);
	const [prompts, setPrompts] = useState<{
		tokenId: string;
		scan: string;
		entries: InteractivePrompt[];
	}>();
	const [ticket, setTicket] = useState<Ticket | null>(null);
	const [result, setResult] = useState<InteractiveResult | null>(null);
	const [notice, setNotice] = useState("");
	const [busy, setBusy] = useState(false);
	const [refreshIndex, setRefreshIndex] = useState(0);
	const scanId = scan && `${scan}:${refreshIndex}`;
	const inFlight = useRef(false);
	const requests = useRef(new Map<string, string>());
	const trapRequests = useRef(
		new Map<string, { id: string; pending: boolean }>(),
	);

	useEffect(() => {
		if (owner || !scene.isActive || !tokenId || !scanId) return;
		let active = true;
		let timeout = window.setTimeout(refresh, 160);
		let periodic = 0;

		async function refresh() {
			if (document.visibilityState === "hidden") return;
			try {
				const entries = await interactionRPC(
					"discover_vtt_scene_interactives",
					{
						p_scene_id: scene.id,
						p_token_id: tokenId as string,
					},
				);
				if (!active) return;
				setPrompts({
					tokenId: tokenId as string,
					scan: scanId as string,
					entries: entries.filter(({ action }) => action !== "trigger"),
				});
				window.clearTimeout(periodic);
				if (entries.length) periodic = window.setTimeout(refresh, 2500);
				for (const trap of entries.filter(
					({ action }) => action === "trigger",
				)) {
					const key = `${tokenId}:${trap.id}`;
					const existing = trapRequests.current.get(key);
					if (existing?.pending) continue;
					const requestId = existing?.id ?? crypto.randomUUID();
					trapRequests.current.set(key, { id: requestId, pending: true });
					void interactionRPC("resolve_vtt_scene_interactive", {
						p_scene_id: scene.id,
						p_token_id: tokenId as string,
						p_interactive_id: trap.id,
						p_action: "trigger",
						p_request_id: requestId,
					})
						.then((resolved) => {
							if (!active || resolved.status !== "triggered") return;
							setNotice(
								resolved.reveal ||
									(resolved.damage
										? `Armadilha disparada · ${resolved.damage} de dano.`
										: "Armadilha disparada."),
							);
						})
						.catch(() => {
							trapRequests.current.set(key, { id: requestId, pending: false });
						});
				}
			} catch {
				if (active)
					setPrompts({
						tokenId: tokenId as string,
						scan: scanId as string,
						entries: [],
					});
			}
		}
		// Check again after a committed write can reach another client.
		const refetch = window.setTimeout(refresh, 720);
		const onFocus = () => {
			window.clearTimeout(timeout);
			timeout = window.setTimeout(refresh, 0);
		};
		window.addEventListener("focus", onFocus);
		return () => {
			active = false;
			window.clearTimeout(timeout);
			window.clearTimeout(refetch);
			window.clearTimeout(periodic);
			window.removeEventListener("focus", onFocus);
		};
	}, [scene.id, scene.isActive, owner, tokenId, scanId]);

	async function openEditor() {
		setNotice("");
		setEditor(true);
		setBusy(true);
		try {
			setItems(
				await interactionRPC("get_vtt_scene_interactives", {
					p_scene_id: scene.id,
				}),
			);
		} catch (error) {
			setNotice(
				error instanceof Error
					? error.message
					: "Não foi possível abrir as interações.",
			);
		} finally {
			setBusy(false);
		}
	}

	function mark(initial?: SceneInteractive) {
		setEditor(false);
		setPlacement({ initial });
	}

	function place(event: PointerEvent<HTMLButtonElement>) {
		if (!placement || event.button !== 0) return;
		const bounds = event.currentTarget.getBoundingClientRect();
		const { viewport } = useVTTStore.getState();
		const worldX = (event.clientX - bounds.left - viewport.x) / viewport.scale;
		const worldY = (event.clientY - bounds.top - viewport.y) / viewport.scale;
		if (
			worldX < 0 ||
			worldY < 0 ||
			worldX > scene.width ||
			worldY > scene.height
		) {
			setNotice("Marque um ponto dentro do mapa.");
			return;
		}
		const point = { x: Math.round(worldX), y: Math.round(worldY) };
		setDefinition(
			placement.initial
				? { ...placement.initial, ...point }
				: newInteractive(point),
		);
		setPlacement(null);
		setNotice("");
		setEditor(true);
	}

	async function write(next: SceneInteractive[]) {
		if (inFlight.current) return;
		inFlight.current = true;
		setBusy(true);
		setNotice("");
		try {
			setItems(
				await interactionRPC("save_vtt_scene_interactives", {
					p_scene_id: scene.id,
					p_interactives: next,
				}),
			);
			setDefinition(null);
		} catch (error) {
			setNotice(
				error instanceof Error
					? error.message
					: "Não foi possível salvar a interação.",
			);
		} finally {
			setBusy(false);
			inFlight.current = false;
		}
	}

	async function resolve(action: InteractiveAction, total?: number) {
		if (!ticket || inFlight.current || tokenId !== ticket.tokenId) return;
		const { prompt } = ticket;
		const requestKey = `${ticket.tokenId}:${prompt.id}:${action}:${total ?? ""}`;
		const requestId = requests.current.get(requestKey) ?? crypto.randomUUID();
		requests.current.set(requestKey, requestId);
		inFlight.current = true;
		setBusy(true);
		setNotice("");
		try {
			const response = await interactionRPC("resolve_vtt_scene_interactive", {
				p_scene_id: scene.id,
				p_token_id: ticket.tokenId,
				p_interactive_id: prompt.id,
				p_action: action,
				p_request_id: requestId,
				...(total !== undefined ? { p_manual_total: total } : {}),
			});
			requests.current.delete(requestKey);
			setResult(response);
			setRefreshIndex((value) => value + 1);
		} catch (error) {
			setNotice(
				error instanceof Error
					? error.message
					: "Não foi possível concluir a ação.",
			);
		} finally {
			setBusy(false);
			inFlight.current = false;
		}
	}

	const nearby =
		prompts?.scan === scanId && prompts?.tokenId === tokenId
			? (prompts?.entries ?? [])
			: [];
	const showTicket = ticket?.tokenId === tokenId ? ticket : null;
	const loot = result?.loot ?? [];
	return (
		<>
			{owner && (
				<div className="absolute top-32 right-3 z-20">
					<Button
						type="button"
						variant="outline"
						size="touch"
						aria-label="Interações da cena"
						onClick={() => void openEditor()}
					>
						<Sparkles /> <span className="hidden sm:inline">Interações</span>
					</Button>
				</div>
			)}
			<div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
				{owner &&
					editor === false &&
					!placement &&
					items.map((item) => (
						<Marker
							key={item.id}
							point={item}
							kind={item.type}
							label={`Editar ${interactiveLabels[item.type]}`}
							onClick={() => {
								setDefinition(item);
								setEditor(true);
							}}
						/>
					))}
				{nearby.map((prompt) => (
					<Marker
						key={prompt.id}
						point={prompt}
						kind={prompt.type}
						label={promptLabels[prompt.action]}
						onClick={() => {
							if (!tokenId || inFlight.current) return;
							setTicket({ prompt, tokenId });
							setResult(null);
							setNotice("");
						}}
					/>
				))}
			</div>
			{placement && (
				<>
					<button
						type="button"
						aria-label="Marcar posição no mapa"
						className="absolute inset-0 z-20 cursor-crosshair bg-primary/5"
						onPointerUp={place}
					/>
					<div className="absolute top-32 left-1/2 z-30 flex max-w-[90vw] -translate-x-1/2 items-center gap-2 rounded-xl border border-border bg-card px-3 text-sm shadow-xl">
						<Crosshair size={16} /> Clique no mapa para marcar a interação.
						<Button
							type="button"
							variant="ghost"
							size="icon-touch"
							aria-label="Cancelar marcação"
							onClick={() => {
								setPlacement(null);
								setNotice("");
								setEditor(true);
							}}
						>
							<X />
						</Button>
					</div>
				</>
			)}
			{notice && !editor && !showTicket && (
				<div
					aria-live="polite"
					className="absolute bottom-24 left-1/2 z-30 flex max-w-[90vw] -translate-x-1/2 items-center gap-2 rounded-xl border border-border bg-card px-3 text-sm shadow-xl"
				>
					<MentionedText value={notice} />
					<Button
						type="button"
						variant="ghost"
						size="icon-touch"
						aria-label="Fechar aviso de interação"
						onClick={() => setNotice("")}
					>
						<X />
					</Button>
				</div>
			)}

			<Dialog
				open={editor}
				onOpenChange={(open) => {
					if (!busy) {
						setEditor(open);
						if (!open) setDefinition(null);
					}
				}}
			>
				<DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
					<DialogHeader>
						<DialogTitle>
							{definition ? "Configurar interação" : "Interações da cena"}
						</DialogTitle>
						<DialogDescription>
							Coloque cartas, baús, saques e armadilhas. A mesa revela cada ação
							quando o token se aproxima.
						</DialogDescription>
					</DialogHeader>
					{notice && (
						<p role="alert" className="text-sm text-destructive">
							{notice}
						</p>
					)}
					{definition ? (
						<InteractiveEditor
							key={`${definition.id}:${definition.x}:${definition.y}`}
							initial={definition}
							onPlace={mark}
							saving={busy}
							onSave={(next) =>
								void write(
									items.some(({ id }) => id === next.id)
										? items.map((item) => (item.id === next.id ? next : item))
										: [...items, next],
								)
							}
						/>
					) : (
						<div className="grid gap-3">
							{items.map((item) => (
								<div
									key={item.id}
									className="flex items-center justify-between gap-2 rounded-lg border border-border/70 p-2"
								>
									<Button
										type="button"
										variant="ghost"
										size="touch"
										disabled={busy}
										onClick={() => setDefinition(item)}
									>
										{interactiveLabels[item.type]}
									</Button>
									<Button
										type="button"
										variant="ghost"
										size="touch"
										disabled={busy}
										onClick={() =>
											void write(items.filter(({ id }) => id !== item.id))
										}
									>
										Remover
									</Button>
								</div>
							))}
							<Button
								type="button"
								size="touch"
								disabled={busy}
								onClick={() => mark()}
							>
								<Crosshair /> Marcar nova interação
							</Button>
							{(!isObsidian || items.length === 0) && (
								<Button
									type="button"
									variant="outline"
									size="touch"
									disabled={busy}
									onClick={() => {
										setEditor(false);
										onExample();
									}}
								>
									Criar exemplo Ponte de Obsidiana
								</Button>
							)}
						</div>
					)}
				</DialogContent>
			</Dialog>

			<Dialog
				open={Boolean(showTicket)}
				onOpenChange={(open) => {
					if (!open && !busy) {
						setTicket(null);
						setResult(null);
						setNotice("");
					}
				}}
			>
				<DialogContent className="max-h-[90dvh] overflow-y-auto">
					<DialogHeader>
						<DialogTitle>
							{showTicket
								? promptLabels[showTicket.prompt.action]
								: "Interação"}
						</DialogTitle>
						<DialogDescription>
							{showTicket?.prompt.skill
								? `Teste de ${interactiveSkills[showTicket.prompt.skill]}. Use a rolagem da ficha ou informe o total do dado físico.`
								: "Interação com o mapa da campanha."}
						</DialogDescription>
					</DialogHeader>
					{notice && (
						<p role="alert" className="text-sm text-destructive">
							{notice}
						</p>
					)}
					{showTicket?.prompt.type === "chest" && (
						<div
							aria-hidden="true"
							className="vtt-interactive-chest-art mx-auto w-full max-w-52"
							data-state={
								result?.status === "claimed"
									? "empty"
									: result?.status === "opened"
										? "opening"
										: showTicket.prompt.action === "claim"
											? "open"
											: "closed"
							}
							style={{ backgroundImage: `url(${chestArt})` }}
						/>
					)}
					{result && (
						<div
							className="grid gap-3 rounded-lg border border-border/70 bg-card p-3 text-sm"
							aria-live="polite"
						>
							{typeof result.total === "number" && (
								<p>
									Total do teste{" "}
									<strong className="tabular-nums">{result.total}</strong>
								</p>
							)}
							{result.status === "failure" && (
								<p>Você não encontrou a pista.</p>
							)}
							{result.status === "claimed" && <p>Saque recolhido.</p>}
							{result.reveal && (
								<p className="whitespace-pre-wrap">
									<MentionedText value={result.reveal} />
								</p>
							)}
							{result.revealUrl && (
								<a
									href={result.revealUrl}
									target="_blank"
									rel="noopener noreferrer"
									className="inline-flex min-h-11 w-fit items-center rounded text-primary underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-primary"
								>
									Abrir anexo da pista
								</a>
							)}
							{loot.length > 0 && (
								<ul className="grid gap-1">
									{loot.map(({ name, quantity }) => (
										<li key={`${name}-${quantity}`}>
											{quantity} × {name}
										</li>
									))}
								</ul>
							)}
						</div>
					)}
					{showTicket?.prompt.action === "check" && !result && (
						<>
							<Button
								type="button"
								size="touch"
								disabled={busy}
								onClick={() => void resolve("digital")}
							>
								Rolar pela ficha
							</Button>
							<form
								className="grid grid-cols-[1fr_auto] items-end gap-2"
								onSubmit={(event) => {
									event.preventDefault();
									const number = new FormData(event.currentTarget).get("total");
									if (typeof number === "string" && number)
										void resolve("manual", Number(number));
								}}
							>
								<div className="grid gap-1 text-sm">
									<span>Dado físico com modificador</span>
									<Input
										type="number"
										required
										name="total"
										min={-50}
										max={100}
										aria-label="Total do dado físico"
										className="min-h-11"
									/>
								</div>
								<Button
									type="submit"
									variant="outline"
									size="touch"
									disabled={busy}
								>
									Enviar total
								</Button>
							</form>
						</>
					)}
					{showTicket?.prompt.action === "read" && !result && (
						<Button
							type="button"
							size="touch"
							disabled={busy}
							onClick={() => void resolve("read")}
						>
							Revelar carta
						</Button>
					)}
					{showTicket?.prompt.action === "open" && !result && (
						<Button
							type="button"
							size="touch"
							disabled={busy}
							onClick={() => void resolve("open")}
						>
							<DoorOpen /> Abrir
						</Button>
					)}
					{((showTicket?.prompt.action === "claim" && !result) ||
						result?.status === "opened") && (
						<Button
							type="button"
							size="touch"
							disabled={busy}
							onClick={() => void resolve("claim")}
						>
							<Gem /> Recolher para a ficha
						</Button>
					)}
				</DialogContent>
			</Dialog>
		</>
	);
}
