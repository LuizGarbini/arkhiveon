import { LocateFixed } from "lucide-react";
import {
	useDeferredValue,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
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
import { showToast } from "@/components/ui/toast";
import type { StudioDiscoveryMarker } from "@/components/vtt-v2/studio-discovery";
import { useAuth } from "@/lib/auth";
import type { Database } from "@/lib/database.types";
import { getSupabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { sendWhisper } from "@/lib/vtt/feed-sync";
import { usePassageLinks } from "@/lib/vtt/passage-links";
import { passageParty } from "@/lib/vtt/passage-party";
import {
	dismissPassageRequest,
	type PassageRequest,
	subscribePassageRequests,
} from "@/lib/vtt/passage-requests";
import type { ActivePing } from "@/lib/vtt/ping-queue";
import { tokenCharacter } from "@/lib/vtt/token-character";
import type { VTTScene } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import type { WallPoint } from "@/lib/vtt/walls";

import { useSceneControlsPlace } from "./use-scene-controls-place";
import {
	type PassageActivate,
	PassagePointPicker,
	VTTPassageArrival,
} from "./vtt-passage-arrival";

const NO_PASSAGE_REQUESTS: readonly ActivePing[] = [];
const NO_MARKERS: readonly StudioDiscoveryMarker[] = [];

function searchKey(value: string) {
	return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

type Passage = Database["public"]["Tables"]["vtt_scene_passages"]["Row"];
type Panel =
	| { kind: "list" }
	| { kind: "create"; point: WallPoint }
	| { kind: "edit"; passage: Passage }
	| {
			kind: "visit";
			passage: Passage;
			requestedBy?: string;
			requesterId?: string;
	  }
	| { kind: "remove"; passage: Passage };

export function useVTTScenePassages(
	scene: VTTScene,
	activate: PassageActivate | undefined,
	selecting: boolean,
	focusPoint?: (point: WallPoint) => void,
) {
	const controlsPlace = useSceneControlsPlace();
	const scenes = useVTTStore((state) => state.scenes);
	const tokens = useVTTStore((state) => state.tokens);
	const selected = useVTTStore((state) => state.selectedTokenIds);
	const enabled = Boolean(activate);
	const passageRequests = useVTTStore((state) =>
		enabled && state.activeSceneId === scene.id
			? state.passageRequests
			: NO_PASSAGE_REQUESTS,
	);
	const [passageRequest] = passageRequests;
	const [storedRequests, setStoredRequests] = useState<{
		sceneId: string;
		requests: PassageRequest[];
	}>();
	const pending =
		enabled && storedRequests?.sceneId === scene.id
			? storedRequests.requests
			: [];
	const [storedRequest] = pending;
	const requestCount = pending.length + passageRequests.length;

	const { user } = useAuth();
	const told = useRef<{ sceneId: string; ids: ReadonlySet<string> }>(null);
	const announce = useRef<(request: PassageRequest) => void>(() => {});
	useEffect(() => {
		if (!enabled) return;
		return subscribePassageRequests(scene.id, (requests) => {
			setStoredRequests({ sceneId: scene.id, requests });
			// A primeira leitura é o que já esperava; o botão conta quantos são.
			const known =
				told.current?.sceneId === scene.id ? told.current.ids : null;
			told.current = {
				sceneId: scene.id,
				ids: new Set(requests.map(({ id }) => id)),
			};
			if (known)
				for (const request of requests)
					if (!known.has(request.id)) announce.current(request);
		});
	}, [enabled, scene.id]);
	const destinations = useMemo(
		() =>
			scenes.filter(
				(entry) =>
					entry.id !== scene.id && entry.campaignId === scene.campaignId,
			),
		[scenes, scene.id, scene.campaignId],
	);
	const [panel, setPanel] = useState<Panel>();
	const [placing, setPlacing] = useState(false);
	const [destination, setDestination] = useState<string | null>(null);
	const [addReturn, setAddReturn] = useState(false);
	const [returnPoint, setReturnPoint] = useState<WallPoint>();
	const [passages, setPassages] = useState<Passage[]>();
	const [search, setSearch] = useState("");
	const query = searchKey(useDeferredValue(search));
	const visiblePassages = passages?.filter(({ label }) =>
		searchKey(label).includes(query),
	);
	const [version, reload] = useState(0);
	const linkVersion = usePassageLinks((state) => state.version);
	const [loadError, setLoadError] = useState(false);
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const request = useRef(false);
	const prefix = useId();
	const width = scene.width * scene.mapScale;
	const height = scene.height * scene.mapScale;
	const placeable = width > 0 && height > 0 && destinations.length > 0;
	const isPlacing = enabled && selecting && placing && placeable;

	const formTarget = destinations.find(({ id }) => id === destination);
	const needsReturnPoint = panel?.kind === "create" && addReturn;
	const canSave = Boolean(
		formTarget &&
			(!needsReturnPoint || (formTarget.mapImageUrl && returnPoint)),
	);

	// biome-ignore lint/correctness/useExhaustiveDependencies: a nova tentativa invalida a leitura atual.
	useEffect(() => {
		if (!enabled) return;
		let current = true;
		async function load() {
			try {
				const client = getSupabase();
				if (!client) throw new Error();
				const { data, error } = await client
					.from("vtt_scene_passages")
					.select("*")
					.eq("scene_id", scene.id)
					.order("label");
				if (error) throw error;
				if (current) {
					setPassages(data);
					setLoadError(false);
				}
			} catch {
				if (current) setLoadError(true);
			}
		}
		void load();
		return () => {
			current = false;
		};
	}, [enabled, scene.id, version, linkVersion]);

	function open(next: Panel) {
		if (request.current) return;
		setError("");
		if (next.kind === "list") setSearch("");
		setPanel(next);
	}

	const markers = useMemo<readonly StudioDiscoveryMarker[]>(
		() =>
			enabled && selecting && !isPlacing
				? (passages ?? []).map((passage) => ({
						id: `passage-${passage.id}`,
						point: { x: passage.x_ratio * width, y: passage.y_ratio * height },
						label: passage.label,
						onInspect: () => {
							if (request.current) return;
							setError("");
							setPanel({ kind: "visit", passage });
						},
					}))
				: NO_MARKERS,
		[enabled, selecting, isPlacing, passages, width, height],
	);

	function place(point: WallPoint) {
		if (
			!isPlacing ||
			!Number.isFinite(point.x) ||
			!Number.isFinite(point.y) ||
			point.x < 0 ||
			point.x > width ||
			point.y < 0 ||
			point.y > height
		)
			return false;
		setPlacing(false);
		setDestination(null);
		setAddReturn(false);
		setReturnPoint(undefined);
		open({ kind: "create", point });
		return true;
	}

	async function run(
		action: () => Promise<void>,
		failure: string,
		showReason = false,
	) {
		if (request.current) return;
		request.current = true;
		setBusy(true);
		setError("");
		try {
			await action();
		} catch (cause) {
			setError(showReason && cause instanceof Error ? cause.message : failure);
		} finally {
			request.current = false;
			setBusy(false);
		}
	}

	function save(
		label: string,
		playerVisible: boolean,
		form: Extract<Panel, { kind: "create" | "edit" }>,
	) {
		const target = formTarget;
		if (!target || !canSave) return;
		void run(async () => {
			const client = getSupabase();
			if (!client) throw new Error();
			const table = client.from("vtt_scene_passages");
			const fields = {
				destination_scene_id: target.id,
				player_visible: playerVisible,
				label: label.trim() || target.name.trim().slice(0, 80) || "Passagem",
			};
			let saved: Passage | undefined;
			if (form.kind === "edit") {
				const { data, error } = await table
					.update(fields)
					.eq("scene_id", scene.id)
					.eq("id", form.passage.id)
					.select()
					.single();
				if (error) throw error;
				saved = data ?? undefined;
			} else {
				const rows = [
					{
						...fields,
						scene_id: scene.id,
						x_ratio: form.point.x / width,
						y_ratio: form.point.y / height,
					},
				];
				if (needsReturnPoint && returnPoint) {
					const origin = scene.name.trim() || "a cena anterior";
					rows.push({
						scene_id: target.id,
						destination_scene_id: scene.id,
						label: `Voltar para ${origin}`.slice(0, 80),
						player_visible: playerVisible,
						x_ratio: returnPoint.x,
						y_ratio: returnPoint.y,
					});
				}
				const { data, error } = await table.insert(rows).select();
				if (error) throw error;
				saved = data?.find(({ scene_id }) => scene_id === scene.id);
			}
			const passage = saved;
			if (!passage) throw new Error();
			setPassages((current) =>
				[
					...(current ?? []).filter(({ id }) => id !== passage.id),
					passage,
				].sort((a, b) => a.label.localeCompare(b.label)),
			);
			setPanel(form.kind === "edit" ? { kind: "visit", passage } : undefined);
		}, "Não foi possível salvar a passagem.");
	}

	function remove(passage: Passage) {
		void run(async () => {
			const client = getSupabase();
			if (!client) throw new Error();
			const { error } = await client
				.from("vtt_scene_passages")
				.delete()
				.eq("scene_id", scene.id)
				.eq("id", passage.id);
			if (error) throw error;
			setPassages((current) => current?.filter(({ id }) => id !== passage.id));
			setPanel({ kind: "list" });
		}, "Não foi possível remover a passagem.");
	}

	function reviewVisiblePassage(
		passageId: string,
		requestedBy: string,
		dismiss: () => boolean | Promise<boolean>,
		requesterId?: string,
	) {
		open({ kind: "list" });
		void run(async () => {
			const client = getSupabase();
			if (!client) throw new Error();
			let sceneChanged = false;
			const unsubscribe = useVTTStore.subscribe((state) => {
				if (state.activeSceneId !== scene.id) sceneChanged = true;
			});
			try {
				const { data: passage, error } = await client
					.from("vtt_scene_passages")
					.select("*")
					.eq("scene_id", scene.id)
					.eq("id", passageId)
					.maybeSingle();
				if (sceneChanged) return;
				if (error) throw error;
				if (!(await dismiss()) || sceneChanged) return;
				if (!passage?.player_visible) {
					setError(
						"A passagem solicitada não está mais disponível para os jogadores.",
					);
					return;
				}
				focusPoint?.({
					x: passage.x_ratio * width,
					y: passage.y_ratio * height,
				});
				setPanel({ kind: "visit", passage, requestedBy, requesterId });
			} finally {
				unsubscribe();
			}
		}, "Falha ao verificar a passagem. O pedido continua pendente.");
	}

	/** A peça que a pessoa controla na cena diz mais que o nome da conta. */
	function requesterName(userId: string) {
		const board = useVTTStore.getState();
		return (
			board.tokens.find(
				(token) =>
					token.sceneId === scene.id &&
					token.layer === "token" &&
					(token.controlledBy?.includes(userId) ||
						(!token.hasIndependentSheet &&
							tokenCharacter(token.id)?.createdBy === userId)),
			)?.name ??
			board.onlineUsers.find((online) => online.userId === userId)?.userName ??
			"Jogador"
		);
	}

	function reviewStored(stored: PassageRequest) {
		if (request.current) return;
		reviewVisiblePassage(
			stored.passage_id,
			requesterName(stored.requester_id),
			async () => {
				await dismissPassageRequest(scene.id, stored.id);
				setStoredRequests((current) =>
					current?.sceneId === scene.id
						? {
								sceneId: scene.id,
								requests: current.requests.filter(({ id }) => id !== stored.id),
							}
						: current,
				);
				return true;
			},
			stored.requester_id,
		);
	}

	announce.current = (stored) => {
		const passage = passages?.find(({ id }) => id === stored.passage_id);
		const to = destinations.find(
			({ id }) => id === passage?.destination_scene_id,
		)?.name;
		showToast("info", {
			title: `${requesterName(stored.requester_id)} quer atravessar`,
			description:
				[passage?.label, to && !passage?.label.includes(to) && `leva a ${to}`]
					.filter(Boolean)
					.join(" · ") || undefined,
			action: { label: "Revisar", onClick: () => reviewStored(stored) },
			durationMs: 15_000,
			closeTouch: true,
		});
	};

	/** A resposta vai em sussurro: só quem pediu lê, e fica na conversa. */
	function decline(passage: Passage, name: string, userId: string) {
		void run(async () => {
			if (user) {
				const sent = await sendWhisper({
					campaignId: scene.campaignId,
					sceneId: scene.id,
					// O mapa pode ter achado uma passagem que só o mestre vê.
					message: passage.player_visible
						? `Passagem "${passage.label}": agora não.`
						: "Pedido de passagem: agora não.",
					characterId: null,
					recipientIds: [userId],
					clientKey: crypto.randomUUID(),
					authorId: user.id,
				});
				showToast(sent.ok ? "success" : "info", {
					title: sent.ok ? `${name} recebeu a resposta` : "Pedido recusado",
					description: sent.ok
						? "Agora não."
						: "A mesa não enviou a resposta. Avise em voz alta.",
				});
			}
			setPanel(undefined);
		}, "Não foi possível responder ao pedido.");
	}

	function reviewPassageRequest() {
		if (request.current) return;
		if (storedRequest) {
			reviewStored(storedRequest);
			return;
		}
		if (!passageRequest) return;
		if (passageRequest.passageId) {
			reviewVisiblePassage(
				passageRequest.passageId,
				passageRequest.userName,
				() => {
					const state = useVTTStore.getState();
					if (!state.passageRequests.includes(passageRequest)) return false;
					state.acknowledgePassageRequest(passageRequest);
					return true;
				},
				passageRequest.userId,
			);
			return;
		}
		focusPoint?.(passageRequest);
		const distance = ({ x_ratio, y_ratio }: Passage) =>
			Math.hypot(
				x_ratio * width - passageRequest.x,
				y_ratio * height - passageRequest.y,
			);
		const nearest = passages?.reduce<Passage | undefined>(
			(best, passage) =>
				!best || distance(passage) < distance(best) ? passage : best,
			undefined,
		);
		useVTTStore.getState().acknowledgePassageRequest(passageRequest);
		if (nearest && distance(nearest) <= scene.gridSize) {
			open({
				kind: "visit",
				passage: nearest,
				requestedBy: passageRequest.userName,
				requesterId: passageRequest.userId,
			});
		} else {
			open({ kind: "list" });
			setError("Não foi possível identificar a passagem neste ponto.");
		}
	}

	const requesterId = panel?.kind === "visit" ? panel.requesterId : undefined;
	const party = useMemo(
		() => passageParty(tokens, scene.id, requesterId),
		[tokens, scene.id, requesterId],
	);

	const choice =
		panel?.kind === "visit" || panel?.kind === "remove"
			? panel.passage
			: undefined;
	const target =
		choice && destinations.find(({ id }) => id === choice.destination_scene_id);

	return {
		place,
		isPlacing,
		markers,
		requestCount,
		controls: enabled && selecting && (
			<div
				className={cn(
					"absolute bottom-[13rem] z-30 flex flex-wrap items-center gap-2",
					controlsPlace,
				)}
			>
				{isPlacing ? (
					<div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-card p-2">
						<output className="px-2 text-sm">Marque a entrada no mapa.</output>
						<Button
							variant="ghost"
							size="touch"
							onClick={() => setPlacing(false)}
						>
							Cancelar
						</Button>
					</div>
				) : (
					<Button
						variant="secondary"
						size="touch"
						onClick={() => open({ kind: "list" })}
					>
						Passagens
					</Button>
				)}
				{!isPlacing && requestCount > 0 && (
					<Button
						type="button"
						size="touch"
						className="shadow-lg"
						title={storedRequest ? undefined : passageRequest?.userName}
						aria-label={
							requestCount > 1
								? `Revisar pedido de passagem (${requestCount})`
								: undefined
						}
						onClick={reviewPassageRequest}
					>
						Revisar pedido de passagem
						{requestCount > 1 && (
							<span className="tabular-nums">({requestCount})</span>
						)}
					</Button>
				)}
			</div>
		),
		dialog: enabled && panel && (
			<Dialog
				open
				onOpenChange={(next) => {
					if (!next && !request.current) setPanel(undefined);
				}}
			>
				<DialogContent className="max-h-[90dvh] overflow-y-auto">
					<DialogHeader>
						<DialogTitle>
							{panel.kind === "create"
								? "Nova passagem"
								: panel.kind === "edit"
									? "Editar passagem"
									: panel.kind === "remove"
										? "Remover passagem?"
										: (choice?.label ?? "Passagens da cena")}
						</DialogTitle>
						<DialogDescription>
							{panel.kind === "create"
								? "Vincule esta entrada a outra cena da campanha."
								: panel.kind === "edit"
									? "Altere o nome ou a cena de destino desta entrada."
									: panel.kind === "remove"
										? "O marcador será removido deste mapa."
										: panel.kind === "visit"
											? target
												? `Todos na mesa passam a ver ${target.name}.`
												: "A cena de destino está indisponível."
											: "Marque portas, escadas ou outras entradas que levam a uma cena."}
						</DialogDescription>
						{panel.kind === "visit" && panel.requestedBy && (
							<p className="break-words text-muted-foreground text-sm">
								Pedido de {panel.requestedBy}
							</p>
						)}
					</DialogHeader>
					{panel.kind === "list" && (
						<div className="space-y-3">
							{busy ? (
								<output className="text-muted-foreground text-sm">
									Verificando a passagem…
								</output>
							) : loadError ? (
								<div className="space-y-2">
									<p role="alert" className="text-sm text-destructive">
										Não foi possível carregar as passagens.
									</p>
									<Button
										size="touch"
										variant="secondary"
										onClick={() => {
											setLoadError(false);
											reload((value) => value + 1);
										}}
									>
										Tentar novamente
									</Button>
								</div>
							) : passages ? (
								<>
									{passages.length >= 6 && (
										<Input
											aria-label="Buscar passagem"
											placeholder="Buscar passagem"
											value={search}
											onChange={(event) => setSearch(event.currentTarget.value)}
										/>
									)}
									{visiblePassages && visiblePassages.length > 0 && (
										<ul className="space-y-1">
											{visiblePassages.map((passage) => (
												<li
													key={passage.id}
													className="flex items-center gap-1"
												>
													<Button
														variant="ghost"
														size="touch"
														className="h-auto min-w-0 flex-1 justify-start whitespace-normal break-words text-left"
														onClick={() => open({ kind: "visit", passage })}
													>
														{passage.label}
													</Button>
													{focusPoint && (
														<Button
															type="button"
															variant="ghost"
															size="icon-touch"
															className="shrink-0"
															aria-label={`Localizar: ${passage.label}`}
															title="Localizar no mapa"
															onClick={() => {
																focusPoint({
																	x: passage.x_ratio * width,
																	y: passage.y_ratio * height,
																});
																setPanel(undefined);
															}}
														>
															<LocateFixed aria-hidden="true" />
														</Button>
													)}
												</li>
											))}
										</ul>
									)}
									{visiblePassages?.length === 0 && (
										<p className="text-sm text-muted-foreground">
											{query
												? "Nenhuma passagem corresponde à busca."
												: "Esta cena ainda não tem passagens."}
										</p>
									)}
									{!placeable && (
										<p className="text-sm text-muted-foreground">
											Crie outra cena na campanha para vinculá-la aqui.
										</p>
									)}
									<Button
										size="touch"
										disabled={!placeable}
										onClick={() => {
											setPanel(undefined);
											setPlacing(true);
										}}
									>
										Marcar passagem
									</Button>
								</>
							) : (
								<output className="text-sm text-muted-foreground">
									Carregando passagens…
								</output>
							)}
						</div>
					)}
					{(panel.kind === "create" || panel.kind === "edit") && (
						<form
							key={panel.kind === "edit" ? panel.passage.id : "create"}
							className="space-y-4"
							onSubmit={(event) => {
								event.preventDefault();
								const fields = new FormData(event.currentTarget);
								save(
									String(fields.get("label") ?? ""),
									fields.has("playerVisible"),
									panel,
								);
							}}
						>
							<div className="space-y-2">
								<label
									className="text-sm font-medium"
									htmlFor={`${prefix}-destination`}
								>
									Cena de destino
								</label>
								<SelectRoot
									value={destination}
									disabled={busy}
									onValueChange={(id) => {
										setDestination(id);
										setAddReturn(false);
										setReturnPoint(undefined);
									}}
								>
									<SelectTrigger
										id={`${prefix}-destination`}
										className="min-h-11"
									>
										<SelectValue>
											{(value) =>
												destinations.find(({ id }) => id === value)?.name ??
												"Escolha a cena"
											}
										</SelectValue>
									</SelectTrigger>
									<SelectContent>
										{destinations.map((entry) => (
											<SelectItem key={entry.id} value={entry.id}>
												{entry.name}
											</SelectItem>
										))}
									</SelectContent>
								</SelectRoot>
							</div>
							<div className="space-y-2">
								<label
									className="text-sm font-medium"
									htmlFor={`${prefix}-label`}
								>
									Nome no mapa (opcional)
								</label>
								<Input
									id={`${prefix}-label`}
									name="label"
									disabled={busy}
									defaultValue={
										panel.kind === "edit" ? panel.passage.label : ""
									}
									maxLength={80}
									className="min-h-11 text-base"
									placeholder="Ex. Entrar na taverna"
								/>
							</div>
							<label
								id={`${prefix}-player-visible-label`}
								htmlFor={`${prefix}-player-visible`}
								className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"
							>
								<Checkbox
									id={`${prefix}-player-visible`}
									aria-labelledby={`${prefix}-player-visible-label`}
									name="playerVisible"
									disabled={busy}
									defaultChecked={
										panel.kind === "edit" && panel.passage.player_visible
									}
								/>
								Mostrar a passagem aos jogadores próximos
							</label>
							{panel.kind === "create" && formTarget?.mapImageUrl && (
								<div className="space-y-2 rounded-xl border border-border/70 bg-background/40 px-3 pb-3">
									<label
										id={`${prefix}-return-label`}
										htmlFor={`${prefix}-return`}
										className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium"
									>
										<Checkbox
											id={`${prefix}-return`}
											aria-labelledby={`${prefix}-return-label`}
											checked={addReturn}
											disabled={busy}
											onCheckedChange={setAddReturn}
										/>
										Criar passagem de volta
									</label>
									{addReturn && (
										<>
											<p className="pb-1 text-sm text-muted-foreground">
												Marque em {formTarget.name} de onde se volta para{" "}
												{scene.name}.
											</p>
											<PassagePointPicker
												image={formTarget.mapImageUrl}
												label="Marcar o ponto de volta no mapa"
												point={returnPoint}
												disabled={busy}
												onPick={setReturnPoint}
											/>
										</>
									)}
								</div>
							)}
							<div className="flex flex-wrap justify-end gap-2">
								{panel.kind === "edit" && (
									<Button
										size="touch"
										variant="ghost"
										disabled={busy}
										onClick={() =>
											open({ kind: "visit", passage: panel.passage })
										}
									>
										Voltar
									</Button>
								)}
								<Button size="touch" type="submit" disabled={busy || !canSave}>
									{busy
										? "Salvando…"
										: needsReturnPoint
											? "Salvar ida e volta"
											: "Salvar passagem"}
								</Button>
							</div>
						</form>
					)}
					{panel.kind === "visit" && (
						<VTTPassageArrival
							key={panel.passage.id}
							sourceId={scene.id}
							scene={target}
							busy={busy}
							selectedTokenIds={selected}
							groupTokenIds={party.ids}
							lockedNames={party.locked}
							availableTokens={tokens.filter(
								({ sceneId, layer, isHidden, isLocked }) =>
									sceneId === scene.id &&
									layer === "token" &&
									!isHidden &&
									!isLocked,
							)}
							onEdit={() => {
								setDestination(target?.id ?? null);
								open({ kind: "edit", passage: panel.passage });
							}}
							onRemove={() => open({ kind: "remove", passage: panel.passage })}
							onDecline={
								panel.requestedBy && panel.requesterId
									? () =>
											decline(
												panel.passage,
												panel.requestedBy ?? "Jogador",
												panel.requesterId ?? "",
											)
									: undefined
							}
							onConfirm={(point, tokenIds) => {
								if (target && activate)
									void run(
										async () => {
											if (tokenIds?.length)
												await activate(target.id, point, tokenIds);
											else await activate(target.id, point);
											setPanel(undefined);
										},
										"Não foi possível trocar a cena da mesa.",
										true,
									);
							}}
						/>
					)}
					{panel.kind === "remove" && (
						<div className="flex flex-wrap justify-end gap-2">
							<Button
								size="touch"
								variant="ghost"
								disabled={busy}
								onClick={() => open({ kind: "visit", passage: panel.passage })}
							>
								Voltar
							</Button>
							<Button
								size="touch"
								variant="destructive"
								disabled={busy}
								onClick={() => remove(panel.passage)}
							>
								{busy ? "Removendo…" : "Remover passagem"}
							</Button>
						</div>
					)}
					{error && (
						<p role="alert" className="text-sm text-destructive">
							{error}
						</p>
					)}
				</DialogContent>
			</Dialog>
		),
	};
}
