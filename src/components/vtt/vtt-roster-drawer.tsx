import { Link } from "@tanstack/react-router";
import {
	Crosshair,
	Eye,
	EyeOff,
	FileText,
	Maximize2,
	Plus,
	Search,
	Skull,
	Trash2,
	Users,
	X,
} from "lucide-react";
import {
	lazy,
	Suspense,
	useDeferredValue,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import { CharacterPlayerSelect } from "@/components/character-player-select";
import { useIsMobile } from "@/components/character-sheet/view/number-detail";
import { ImageViewer } from "@/components/images/image-viewer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	SelectContent,
	SelectItem,
	SelectRoot,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { greetArrival } from "@/components/vtt/use-own-character-entry";
import {
	useMapUpload,
	VTTMapDropzone,
	type VTTMapImage,
} from "@/components/vtt/vtt-map-dropzone";
import {
	readyPendingId,
	VTTReadyTokensTab,
} from "@/components/vtt/vtt-ready-tokens-tab";
import {
	matchesRemovalTarget,
	type TokenRemovalRequest,
	tokenRemovalKind,
	tokenRemovalTarget,
	VTTRemoveTokenDialog,
} from "@/components/vtt/vtt-remove-token-dialog";
import { VTTTokenSizeSettings } from "@/components/vtt/vtt-token-size-settings";
import { useAuth } from "@/lib/auth";
import { resolveCharacterImageUrl } from "@/lib/character-images";
import { canViewCharacter } from "@/lib/content-audience";
import { resolveEntityImageUrl } from "@/lib/entity-images";
import { useImageAssetLookup, useRPGStore } from "@/lib/store";
import type { Character } from "@/lib/store/types";
import { cn } from "@/lib/utils";
import type { CampaignTokenSizes } from "@/lib/vtt/campaign-token-sizes";
import {
	characterSheetOwnsHp,
	resolveTokenHp,
	selectSheetHealth,
	selectSheetHealthMax,
	visibleHpLabel,
} from "@/lib/vtt/character-hp";
import { findFreeCell, type OccupiedFootprint } from "@/lib/vtt/grid-math";
import { dragHasFiles } from "@/lib/vtt/map-upload";
import {
	canControlVTTToken,
	canPlaceTokenAsPlayer,
} from "@/lib/vtt/permissions";
import {
	arrivalLanding,
	NO_LANDING_SPACE,
	staffLanding,
} from "@/lib/vtt/player-landing";
import { type ReadyToken, readyTokenNames } from "@/lib/vtt/ready-tokens";
import { stage } from "@/lib/vtt/stage";
import { tokenInitials } from "@/lib/vtt/token-initials";
import {
	DEFAULT_TOKEN_SIZES,
	formatTokenSize,
	isValidTokenSize,
	MAX_TOKEN_SIZE,
	MIN_TOKEN_SIZE,
	TOKEN_SIZE_KEYS,
	TOKEN_SIZE_LABELS,
	TOKEN_SIZE_STEP,
	type TokenSizeKey,
} from "@/lib/vtt/token-sizes";
import type { VTTScene, VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import type { WallPoint } from "@/lib/vtt/walls";
import { canViewScopedContent } from "@/lib/worldbuilding/visibility";

const NewCharacter = lazy(() => import("./vtt-new-character"));
const SpellSearchDialog = lazy(() =>
	import("@/components/spell-search-dialog").then((module) => ({
		default: module.SpellSearchDialog,
	})),
);

interface Props {
	canSeeToken?: (token: VTTToken) => boolean;
	scene: VTTScene | null;
	sizeSettings?: CampaignTokenSizes;
	onSpawnToken: (
		data: Partial<VTTToken>,
		landing?: readonly WallPoint[],
	) => Promise<void>;
	onFocusPoint: (x: number, y: number) => void;
	onSetSceneMap: (sceneId: string, map: VTTMapImage) => Promise<void>;
	/** `false` quando o servidor recusou a remoção. */
	onRemoveToken: (tokenId: string) => Promise<boolean | undefined>;
	/** Só o mestre: mostrar ou ocultar uma peça direto da lista. */
	onUpdateToken?: (
		tokenId: string,
		updates: Partial<VTTToken>,
	) => Promise<unknown>;
	initialTab?: RosterTab;
	/** Ficha que a pessoa acabou de trazer: vem primeiro na lista. */
	firstCharacterId?: string | null;
}

export type RosterTab =
	| "scene"
	| "characters"
	| "npcs"
	| "ready"
	| "custom"
	| "map";

const PLACE_FAILED = "Não foi possível colocar o token. Tente novamente.";

/** Casa livre mais perto do centro da tela, dentro do mapa. */
function freeCellInView(
	scene: VTTScene,
	sizeCells: number,
	occupied: readonly OccupiedFootprint[],
) {
	const { viewport } = useVTTStore.getState();
	return findFreeCell(
		{
			x: Math.max(
				scene.gridSize,
				Math.min(
					(window.innerWidth / 2 - viewport.x) / viewport.scale,
					scene.width - scene.gridSize,
				),
			),
			y: Math.max(
				scene.gridSize,
				Math.min(
					(window.innerHeight / 2 - viewport.y) / viewport.scale,
					scene.height - scene.gridSize,
				),
			),
		},
		occupied,
		{
			gridType: scene.gridType,
			gridSize: scene.gridSize,
			sizeCells,
			bounds: { width: scene.width, height: scene.height },
			origin: { x: scene.gridOffsetX ?? 0, y: scene.gridOffsetY ?? 0 },
		},
	);
}

const isConcealed = (token: VTTToken) => token.isHidden || token.layer === "gm";

export function VTTRosterDrawer({
	canSeeToken,
	sizeSettings,
	scene,
	onSpawnToken,
	onFocusPoint,
	onSetSceneMap,
	onRemoveToken,
	onUpdateToken,
	initialTab,
	firstCharacterId,
}: Props) {
	const open = useVTTStore((s) => s.showRosterDrawer);
	const mobile = useIsMobile();
	const close = useVTTStore((s) => s.setShowRosterDrawer);
	const isGM = useVTTStore((s) => s.isGM);
	const allTokens = useVTTStore((s) => s.tokens);
	const tokens = useMemo(
		() =>
			!open
				? []
				: allTokens.filter(
						(t) =>
							t.sceneId === scene?.id &&
							(isGM ||
								(!t.isHidden &&
									t.layer !== "gm" &&
									(canSeeToken?.(t) ?? !scene.fogEnabled))),
					),
		[open, allTokens, isGM, scene, canSeeToken],
	);
	const characters = useRPGStore((s) => s.characters);
	const { session } = useAuth();
	const npcs = useRPGStore((s) => s.npcs);
	const campaigns = useRPGStore((s) => s.campaigns);
	const campaignId = useRPGStore((s) => s.activeCampaignId);
	const campaign = campaigns.find((c) => c.id === scene?.campaignId);
	const imageAssetLookup = useImageAssetLookup();
	const [chosenTab, setTab] = useState<RosterTab | null>(initialTab ?? null);
	// Enquanto o personagem da pessoa não está na cena, ela veio colocá-lo. Só
	// conta a peça dela: a de um colega não troca a lista que ela está lendo.
	const userId = session?.user.id;
	const ownInScene = useMemo(
		() =>
			allTokens.some(
				(token) =>
					token.sceneId === scene?.id &&
					token.layer === "token" &&
					canControlVTTToken(
						{ ...token, isLocked: false },
						userId,
						false,
						characters,
					),
			),
		[allTokens, characters, scene?.id, userId],
	);
	const tab = chosenTab ?? (isGM || ownInScene ? "scene" : "characters");
	const concealed = tokens.filter(isConcealed).length;
	const [revealing, setRevealing] = useState<string | null>(null);
	const [query, setQuery] = useState("");
	const [spellCompendiumOpen, setSpellCompendiumOpen] = useState(false);
	const searchInputRef = useRef<HTMLInputElement>(null);
	const term = query.trim();
	const clearSearch = () => {
		setQuery("");
		searchInputRef.current?.focus();
	};
	const searchEmpty = <SearchEmpty term={term} onClear={clearSearch} />;
	const search = useDeferredValue(query.trim().toLocaleLowerCase());
	const [pending, setPending] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [removal, setRemoval] = useState<TokenRemovalRequest | null>(null);
	const [removing, setRemoving] = useState(false);
	const [removeError, setRemoveError] = useState<string | null>(null);
	const formId = useId();
	const [name, setName] = useState("");
	const [hp, setHp] = useState(25);
	const [sizeKey, setSizeKey] = useState<TokenSizeKey | "custom">("medium");
	const [customSize, setCustomSize] = useState("");
	const [sizeSettingsOpen, setSizeSettingsOpen] = useState(false);
	const sizes = sizeSettings?.presets ?? DEFAULT_TOKEN_SIZES;
	const size = sizeKey === "custom" ? Number(customSize) : sizes[sizeKey];
	const [customImage, setCustomImage] = useState<VTTMapImage | null>(null);
	const tokenImageUpload = useMapUpload(
		scene?.campaignId ?? "",
		(image) => {
			setCustomImage(image);
			setName((current) => current || image.name);
		},
		{ kind: "token", defaultName: name },
	);
	const visibleCharacters = useMemo(
		() =>
			campaignId === scene?.campaignId
				? characters
						.filter(
							(c) =>
								canViewCharacter(c, {
									userId: session?.user.id,
									role: campaign?.myRole,
								}) && c.characterName.toLocaleLowerCase().includes(search),
						)
						// A ficha de quem está olhando vem primeiro.
						.sort(
							(a, b) =>
								Number(b.id === firstCharacterId) -
									Number(a.id === firstCharacterId) ||
								Number(b.createdBy === session?.user.id) -
									Number(a.createdBy === session?.user.id),
						)
				: [],
		[
			characters,
			campaignId,
			scene?.campaignId,
			search,
			session?.user.id,
			campaign?.myRole,
			firstCharacterId,
		],
	);
	const visibleNpcs = useMemo(
		() =>
			npcs.filter(
				(n) =>
					canViewScopedContent(
						n,
						campaign,
						campaign?.myRole,
						campaigns,
						session?.user.id,
					) && n.name.toLocaleLowerCase().includes(search),
			),
		[npcs, campaign, campaigns, search, session?.user.id],
	);
	const visibleTokens = useMemo(
		() => tokens.filter((t) => t.name.toLocaleLowerCase().includes(search)),
		[tokens, search],
	);
	if (!open || !scene) return null;
	// Mestre coloca direto; jogador só na cena publicada, pela RPC da 0081.
	const canPlace = isGM || canPlaceTokenAsPlayer(scene, campaign?.myRole);

	async function spawn(id: string, data: Partial<VTTToken>) {
		if (!scene || !canPlace || pending) return;
		setPending(id);
		setError(null);
		const sceneTokens = useVTTStore
			.getState()
			.tokens.filter(({ sceneId }) => sceneId === scene.id);
		const sizeCells = data.sizeCells ?? 1;
		try {
			const landing = isGM ? undefined : arrivalLanding(scene);
			const position = landing
				? landing[0]
				: (isGM && staffLanding(scene, data.characterId, userId)) ||
					freeCellInView(scene, sizeCells, sceneTokens);
			if (!position) throw new Error(NO_LANDING_SPACE);
			const payload = {
				...data,
				x: position.x,
				y: position.y,
				sceneId: scene.id,
				layer: "token" as const,
			};
			if (landing) await onSpawnToken(payload, landing);
			else await onSpawnToken(payload);
			if (id === "custom") {
				setName("");
				setCustomImage(null);
			}
			setTab("scene");
			if (!isGM) {
				// A chegada é o momento da pessoa: no celular a lista sai da frente.
				if (mobile) close(false);
				if (document.querySelector("[data-vtt-canvas]")) greetArrival();
				// A primeira peça já puxa a câmera pela abertura da cena.
				if (ownInScene) onFocusPoint(position.x, position.y);
			}
		} catch (error) {
			setError(error instanceof Error ? error.message : PLACE_FAILED);
		} finally {
			setPending(null);
		}
	}

	/**
	 * Token pronto: mesmo caminho do "Criar", uma chamada por cópia. Cada cópia
	 * conta como casa ocupada para a seguinte, então nenhuma cai em cima da
	 * outra. A aba continua aberta para o mestre montar o encontro de uma vez.
	 */
	async function spawnReady(token: ReadyToken, copies: number) {
		if (!scene || !isGM || pending) return 0;
		setPending(readyPendingId(token.id));
		setError(null);
		const sceneTokens = useVTTStore
			.getState()
			.tokens.filter(({ sceneId }) => sceneId === scene.id);
		const occupied: OccupiedFootprint[] = [...sceneTokens];
		const names = readyTokenNames(
			token.name,
			copies,
			sceneTokens.map(({ name }) => name),
		);
		const sizeCells = sizes[token.size];
		let placed = 0;
		try {
			for (const name of names) {
				const position = freeCellInView(scene, sizeCells, occupied);
				await onSpawnToken({
					name,
					avatarUrl: token.image,
					hpCurrent: token.hp,
					hpMax: token.hp,
					sizeCells,
					x: position.x,
					y: position.y,
					sceneId: scene.id,
					layer: "token",
				});
				occupied.push({ ...position, sizeCells });
				placed += 1;
			}
		} catch (error) {
			const reason = error instanceof Error ? error.message : PLACE_FAILED;
			setError(
				placed > 0 ? `${placed} de ${names.length} na cena. ${reason}` : reason,
			);
		} finally {
			setPending(null);
		}
		return placed;
	}

	function openSheet(id: string) {
		useVTTStore.getState().setShowCharacterSheetId(id);
		if (mobile) close(false);
	}

	async function toggleConcealed(token: VTTToken) {
		if (!onUpdateToken || revealing) return;
		setRevealing(token.id);
		try {
			await onUpdateToken(
				token.id,
				isConcealed(token)
					? // Na camada do mestre, só revelar não bastaria.
						{
							isHidden: false,
							...(token.layer === "gm" && { layer: "token" }),
						}
					: { isHidden: true },
			);
		} finally {
			setRevealing(null);
		}
	}

	function askRemove(request: TokenRemovalRequest) {
		if (removing || request.targets.length === 0) return;
		setRemoveError(null);
		setRemoval(request);
	}

	const staleRemoval =
		!!removal &&
		(!isGM ||
			removal.targets.some(
				(target) =>
					target.sceneId !== scene?.id ||
					!matchesRemovalTarget(
						target,
						tokens.find((t) => t.id === target.id),
					),
			));
	async function confirmRemoval() {
		if (!removal || removing || staleRemoval) return;
		setRemoving(true);
		setRemoveError(null);
		const failed = "Não foi possível remover o token. Ele foi mantido na mesa.";
		try {
			for (const target of removal.targets) {
				const state = useVTTStore.getState();
				const id = target.id;
				if (
					!state.isGM ||
					!matchesRemovalTarget(
						target,
						state.tokens.find((t) => t.id === id),
					)
				) {
					setRemoveError("A mesa mudou. Revise os tokens restantes.");
					return;
				}
				const ok = await onRemoveToken(id);
				if (ok === false) {
					setRemoveError(failed);
					return;
				}
			}
			setRemoval(null);
		} catch (cause) {
			setRemoveError(cause instanceof Error ? cause.message : failed);
		} finally {
			setRemoving(false);
		}
	}

	const busy = pending !== null || removing || tokenImageUpload.isUploading;
	const tabs: { id: typeof tab; label: string }[] = [
		{ id: "scene", label: "Na cena" },
		{ id: "characters", label: "Fichas" },
		...(isGM || canPlace ? [{ id: "npcs" as const, label: "NPCs" }] : []),
		...(isGM
			? [
					{ id: "ready" as const, label: "Prontos" },
					{ id: "custom" as const, label: "Criar" },
					{ id: "map" as const, label: "Mapa" },
				]
			: []),
	];
	return (
		<aside
			aria-label="Biblioteca da mesa"
			data-vtt-overlay="open"
			{...stage("panel")}
			onDragEnter={(event) => {
				// A file dragged over the library opens the map tab, unless the GM is
				// already on the custom token tab where the token dropzone receives it.
				if (
					isGM &&
					tab !== "map" &&
					tab !== "custom" &&
					dragHasFiles(event.dataTransfer.types)
				) {
					setTab("map");
					setError(null);
				}
			}}
			className="absolute right-3 top-32 bottom-20 z-40 flex w-[min(24rem,calc(100%-1.5rem))] flex-col overflow-hidden rounded-2xl border border-border/70 bg-card/95 shadow-xl backdrop-blur-md"
		>
			<div className="flex items-center justify-between gap-3 border-b border-border/70 p-4">
				<div>
					<p className="text-[10px] font-semibold uppercase tracking-widest text-primary">
						Sua campanha, à mão
					</p>
					<h2 className="mt-1 font-display text-lg font-bold">
						Biblioteca da mesa
					</h2>
				</div>
				<Button
					variant="ghost"
					aria-label="Fechar biblioteca"
					data-vtt-back=""
					className="size-11 shrink-0 px-0"
					onClick={() => {
						tokenImageUpload.cancel();
						close(false);
					}}
				>
					<X className="size-4" />
				</Button>
			</div>
			<nav
				aria-label="Conteúdo da biblioteca"
				className="grid grid-cols-[repeat(auto-fit,minmax(4.75rem,1fr))] gap-1 border-b border-border/70 p-2"
			>
				{tabs.map((item) => (
					<button
						type="button"
						key={item.id}
						aria-pressed={tab === item.id}
						onClick={() => {
							setTab(item.id);
							setError(null);
						}}
						className={cn(
							"min-h-11 min-w-0 whitespace-nowrap rounded-xl px-2 text-[13px] font-medium focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.98]",
							tab === item.id
								? "bg-primary/15 text-primary"
								: "text-muted-foreground hover:bg-accent",
						)}
					>
						{item.label}
					</button>
				))}
				{(campaign?.system === "dnd5e" || campaign?.system === "dnd2024") && (
					<button
						type="button"
						aria-haspopup="dialog"
						className="min-h-11 min-w-0 select-none whitespace-nowrap rounded-xl px-2 text-[13px] font-medium text-muted-foreground focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.98] [@media(hover:hover)]:hover:bg-accent"
						onClick={() => setSpellCompendiumOpen(true)}
					>
						Magias
					</button>
				)}
			</nav>
			{spellCompendiumOpen && campaign?.system && (
				<Suspense
					fallback={
						<output className="px-4 py-2 text-sm text-muted-foreground">
							Abrindo compêndio…
						</output>
					}
				>
					<SpellSearchDialog
						key={campaign.id}
						system={campaign.system}
						open
						onOpenChange={setSpellCompendiumOpen}
					/>
				</Suspense>
			)}
			{error && (
				<p role="alert" className="px-4 pt-3 text-sm text-destructive">
					{error}
				</p>
			)}
			{tab !== "custom" && tab !== "map" && (
				<div className="relative m-4">
					<Search className="pointer-events-none absolute left-3 top-3.5 size-4 text-muted-foreground" />
					<Input
						ref={searchInputRef}
						aria-label="Buscar na biblioteca"
						placeholder="Buscar na biblioteca…"
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						className="h-11 pl-9 text-base"
					/>
				</div>
			)}
			<div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 pb-4">
				{tab === "scene" && (
					<>
						<p className="mb-3 text-xs leading-relaxed text-muted-foreground">
							{isGM
								? "Toque no nome para achar a peça no mapa. "
								: "Encontre um token no mapa ou abra sua ficha. "}
							{isGM && (
								<>
									<span className="sm:hidden">
										Para editar, toque duas vezes na peça.
									</span>
									<span className="hidden sm:inline">
										No mapa, dois cliques abrem a ficha e o botão direito abre o
										menu da peça.
									</span>
								</>
							)}
						</p>
						{isGM && concealed > 0 && (
							<p className="mb-3 text-sm">
								{concealed === 1
									? "1 peça oculta: só você vê."
									: `${concealed} peças ocultas: só você vê.`}
							</p>
						)}
						{visibleTokens.map((token) => {
							const tokenAvatarUrl =
								token.avatarUrl ||
								(token.hasIndependentSheet
									? null
									: token.characterId
										? (() => {
												const c = characters.find(
													(char) => char.id === token.characterId,
												);
												return c
													? resolveCharacterImageUrl(
															c,
															imageAssetLookup,
															campaign?.myRole,
															session?.user.id,
														) || c.imageUrl
													: null;
											})()
										: token.npcId
											? (() => {
													const n = npcs.find(
														(item) => item.id === token.npcId,
													);
													return n
														? resolveEntityImageUrl(
																n,
																imageAssetLookup,
																campaign?.myRole,
																session?.user.id,
															) || n.imageUrl
														: null;
												})()
											: null);
							return (
								<div
									key={token.id}
									className={cn(
										"flex items-center gap-2 rounded-xl border border-border/70 bg-card-elevated p-2",
										// Com as ações do mestre, o nome fica com a linha toda.
										isGM && "flex-wrap gap-x-1 gap-y-0",
									)}
								>
									<button
										type="button"
										onClick={() => {
											onFocusPoint(token.x, token.y);
											close(false);
										}}
										aria-label={`Localizar ${token.name}`}
										className={cn(
											"flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg text-left focus-visible:ring-2 focus-visible:ring-primary",
											isGM && "basis-full",
										)}
									>
										<span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border/70 bg-primary/10 font-display text-xs font-bold text-primary select-none">
											{tokenAvatarUrl ? (
												<img
													src={tokenAvatarUrl}
													alt=""
													decoding="async"
													className="size-full object-cover"
												/>
											) : (
												tokenInitials(token.name)
											)}
										</span>
										<span className="min-w-0">
											<span className="block truncate text-sm font-semibold">
												{token.name}
											</span>
											<span className="text-xs tabular-nums text-muted-foreground">
												{[
													rosterHpText(token, characters, {
														userId: session?.user.id,
														canManage: isGM || campaign?.myRole === "editor",
														ownerId: campaign?.ownerId,
													}),
													(token.layer === "gm" || token.isHidden) && "Oculto",
												]
													.filter(Boolean)
													.join(" · ")}
											</span>
										</span>
										<Crosshair className="ml-auto size-4 shrink-0 text-muted-foreground" />
									</button>
									{isGM && onUpdateToken && token.layer !== "map" && (
										<Button
											type="button"
											variant={isConcealed(token) ? "secondary" : "ghost"}
											className="mr-auto ml-[2.625rem] h-11 shrink-0 gap-2 px-2.5 text-xs"
											aria-label={`${isConcealed(token) ? "Mostrar" : "Ocultar"} ${token.name} ${isConcealed(token) ? "aos" : "dos"} jogadores`}
											disabled={busy || revealing === token.id}
											onClick={() => void toggleConcealed(token)}
										>
											{isConcealed(token) ? (
												<EyeOff className="size-4" aria-hidden />
											) : (
												<Eye className="size-4" aria-hidden />
											)}
											{isConcealed(token) ? "Mostrar" : "Ocultar"}
										</Button>
									)}
									{!token.hasIndependentSheet && token.characterId && (
										<button
											type="button"
											aria-label={`Abrir ficha de ${token.name}`}
											className="flex size-11 shrink-0 items-center justify-center rounded-lg text-primary focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.98] [@media(hover:hover)]:hover:bg-accent"
											onClick={() => openSheet(token.id)}
										>
											<FileText className="size-4" />
										</button>
									)}
									{isGM && (
										<RemoveFromTableButton
											subtle
											label={removeLabel(token.name, 1)}
											disabled={busy}
											onClick={() =>
												askRemove({
													name: token.name,
													targets: [tokenRemovalTarget(token)],
													kind: tokenRemovalKind(token),
												})
											}
										/>
									)}
								</div>
							);
						})}
						{visibleTokens.length === 0 && term ? searchEmpty : null}
						{visibleTokens.length === 0 && !term && (
							<div className="rounded-xl border border-dashed border-border/70 p-5 text-center">
								<Users className="mx-auto mb-3 size-7 text-primary" />
								<p className="text-sm font-medium">
									A cena está pronta para seu grupo
								</p>
								<p className="mt-2 text-xs leading-relaxed text-muted-foreground">
									{isGM
										? "Coloque personagens da campanha ou crie um token para começar."
										: "Aguarde o mestre colocar os personagens na cena."}
								</p>
								{isGM && (
									<Button
										variant="outline"
										className="mt-4 h-11"
										onClick={() => setTab("characters")}
									>
										Escolher personagens
									</Button>
								)}
							</div>
						)}
					</>
				)}
				{tab === "characters" && (
					<>
						{visibleCharacters.map((char) => {
							const placed = tokens.filter(
								(token) =>
									!token.hasIndependentSheet && token.characterId === char.id,
							);
							const charImageUrl =
								resolveCharacterImageUrl(
									char,
									imageAssetLookup,
									campaign?.myRole,
									session?.user.id,
								) || char.imageUrl;
							return (
								<div
									key={char.id}
									className="rounded-xl border border-border/70 bg-card-elevated p-3"
								>
									<div className="flex items-center gap-3">
										<span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border/70 bg-primary/10 font-display text-xs font-bold text-primary select-none">
											{charImageUrl ? (
												<img
													src={charImageUrl}
													alt=""
													decoding="async"
													className="size-full object-cover"
												/>
											) : char.characterName ? (
												tokenInitials(char.characterName)
											) : (
												<Users className="size-5 text-primary" />
											)}
										</span>
										<div className="min-w-0">
											<h3 className="truncate text-sm font-semibold">
												{char.characterName}
											</h3>
											<p className="text-xs text-muted-foreground">
												{char.class} · {char.health ?? "—"}/
												{char.healthMax ?? "—"} PV
											</p>
											{placed.length > 0 && (
												<p className="text-xs tabular-nums text-primary">
													{placed.length === 1
														? "Na mesa"
														: `${placed.length} na mesa`}
												</p>
											)}
										</div>
									</div>
									{isGM && (
										<CharacterPlayerSelect
											characterId={char.id}
											campaignId={scene.campaignId}
											className="mt-3"
										/>
									)}
									<div className="mt-3 flex flex-wrap gap-2">
										{mobile ? (
											<button
												type="button"
												className="inline-flex min-h-11 min-w-32 flex-1 items-center justify-center gap-2 rounded-lg border border-border/70 text-xs font-medium focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.98]"
												onClick={() => openSheet(char.id)}
											>
												<FileText className="size-4" />
												Abrir ficha
											</button>
										) : (
											<Link
												to="/sheets/$characterId"
												params={{ characterId: char.id }}
												target="_blank"
												rel="noopener noreferrer"
												className="inline-flex min-h-11 min-w-32 flex-1 items-center justify-center gap-2 rounded-lg border border-border/70 text-xs font-medium focus-visible:ring-2"
											>
												<FileText className="size-4" />
												Abrir ficha ↗
											</Link>
										)}
										{isGM && placed.length > 0 && (
											<RemoveFromTableButton
												label={removeLabel(char.characterName, placed.length)}
												disabled={busy}
												onClick={() =>
													askRemove({
														name: char.characterName,
														targets: placed.map(tokenRemovalTarget),
														kind: "character",
													})
												}
											/>
										)}
										{canPlace && (
											<Button
												type="button"
												disabled={busy}
												className="h-11"
												onClick={() => {
													const ownsSheet = characterSheetOwnsHp(char);
													void spawn(char.id, {
														characterId: char.id,
														name: char.characterName,
														avatarUrl: charImageUrl || char.imageUrl || null,
														hpCurrent: ownsSheet ? null : char.health,
														hpMax: ownsSheet ? null : char.healthMax,
													});
												}}
											>
												<Plus className="size-4" />
												Colocar
											</Button>
										)}
									</div>
								</div>
							);
						})}
						{visibleCharacters.length === 0 && term ? searchEmpty : null}
						{visibleCharacters.length === 0 && !term && !isGM && (
							<p className="py-8 text-center text-sm text-muted-foreground">
								Você ainda não tem personagem nesta campanha. Quem cria a ficha
								é o mestre: peça a ele e ela aparece aqui.
							</p>
						)}
						{isGM && !term && campaignId === scene.campaignId && (
							<Suspense fallback={null}>
								<NewCharacter
									campaignId={scene.campaignId}
									empty={visibleCharacters.length === 0}
								/>
							</Suspense>
						)}
					</>
				)}
				{tab === "npcs" && canPlace && (
					<>
						{visibleNpcs.map((npc) => {
							const placed = tokens.filter(
								(token) => !token.hasIndependentSheet && token.npcId === npc.id,
							);
							const npcImageUrl =
								resolveEntityImageUrl(
									npc,
									imageAssetLookup,
									campaign?.myRole,
									session?.user.id,
								) || npc.imageUrl;
							const isMonster = npc.kind === "monster";
							const FallbackIcon = isMonster ? Skull : Users;
							return (
								<div
									key={npc.id}
									className="flex items-center gap-3 rounded-xl border border-border/70 bg-card-elevated p-3"
								>
									<span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border/70 bg-primary/10 font-display text-xs font-bold text-primary select-none">
										{npcImageUrl ? (
											<img
												src={npcImageUrl}
												alt=""
												decoding="async"
												className="size-full object-cover"
											/>
										) : npc.name ? (
											tokenInitials(npc.name)
										) : (
											<FallbackIcon className="size-5 text-primary" />
										)}
									</span>
									<div className="min-w-0 flex-1">
										<h3 className="truncate text-sm font-semibold">
											{npc.name}
										</h3>
										<p className="truncate text-xs text-muted-foreground">
											{npc.role || npc.kind}
										</p>
										{placed.length > 0 && (
											<p className="text-xs tabular-nums text-primary">
												{placed.length === 1
													? "Na mesa"
													: `${placed.length} na mesa`}
											</p>
										)}
									</div>
									{isGM && placed.length > 0 && (
										<RemoveFromTableButton
											label={removeLabel(npc.name, placed.length)}
											disabled={busy}
											onClick={() =>
												askRemove({
													name: npc.name,
													targets: placed.map(tokenRemovalTarget),
													kind: "npc",
												})
											}
										/>
									)}
									<Button
										type="button"
										disabled={busy}
										className="h-11 shrink-0"
										onClick={() =>
											void spawn(npc.id, {
												npcId: npc.id,
												name: npc.name,
												avatarUrl: npcImageUrl || npc.imageUrl || null,
											})
										}
									>
										Colocar
									</Button>
								</div>
							);
						})}
						{visibleNpcs.length === 0 && term ? searchEmpty : null}
						{visibleNpcs.length === 0 && !term && (
							<p className="py-8 text-center text-sm text-muted-foreground">
								Nenhum NPC disponível nesta campanha.
							</p>
						)}
					</>
				)}
				{tab === "map" && isGM && (
					<SceneMapTab scene={scene} onSetSceneMap={onSetSceneMap} />
				)}
				{tab === "ready" && isGM && (
					<VTTReadyTokensTab
						search={search}
						searchEmpty={searchEmpty}
						busy={busy}
						pendingId={pending}
						onPlace={spawnReady}
					/>
				)}
				{tab === "custom" && isGM && (
					<form
						className="space-y-4 pt-4"
						onSubmit={(e) => {
							e.preventDefault();
							if (
								name.trim() &&
								isValidTokenSize(size) &&
								!tokenImageUpload.isUploading
							)
								void spawn("custom", {
									name: name.trim(),
									avatarUrl: customImage?.url ?? null,
									hpCurrent: hp,
									hpMax: hp,
									sizeCells: size,
								});
						}}
					>
						<p className="text-sm leading-relaxed text-muted-foreground">
							Crie um figurante ou criatura para este encontro.
						</p>
						<div className="space-y-2">
							<label htmlFor={`${formId}-name`} className="text-sm font-medium">
								Nome
							</label>
							<Input
								id={`${formId}-name`}
								value={name}
								onChange={(e) => setName(e.target.value)}
								required
								className="h-11 text-base"
								placeholder="Ex.: Guardião das ruínas"
							/>
						</div>
						<div className="grid grid-cols-2 gap-3">
							<div className="space-y-2">
								<label htmlFor={`${formId}-hp`} className="text-sm">
									Pontos de vida
								</label>
								<Input
									id={`${formId}-hp`}
									type="number"
									min={1}
									required
									value={hp}
									onChange={(e) => setHp(Number(e.target.value))}
									className="h-11 text-base"
								/>
							</div>
							<div className="space-y-2">
								<label htmlFor={`${formId}-size`} className="text-sm">
									Tamanho do token
								</label>
								<SelectRoot<TokenSizeKey | "custom">
									value={sizeKey}
									onValueChange={(key) => {
										if (!key) return;
										if (key === "custom") setCustomSize(String(size));
										setSizeKey(key);
									}}
								>
									<SelectTrigger id={`${formId}-size`} className="h-11 w-full">
										<SelectValue>
											{() =>
												sizeKey === "custom"
													? "Personalizado"
													: TOKEN_SIZE_LABELS[sizeKey]
											}
										</SelectValue>
									</SelectTrigger>
									<SelectContent className="min-w-48">
										{TOKEN_SIZE_KEYS.map((key) => (
											<SelectItem
												key={key}
												value={key}
												label={TOKEN_SIZE_LABELS[key]}
											>
												{TOKEN_SIZE_LABELS[key]} · {formatTokenSize(sizes[key])}
											</SelectItem>
										))}
										<SelectItem value="custom">Personalizado</SelectItem>
									</SelectContent>
								</SelectRoot>
								{sizeKey === "custom" && (
									<Input
										aria-label="Células por lado"
										type="number"
										inputMode="decimal"
										min={MIN_TOKEN_SIZE}
										max={MAX_TOKEN_SIZE}
										step={TOKEN_SIZE_STEP}
										required
										value={customSize}
										onChange={(e) => setCustomSize(e.target.value)}
										className="h-11 text-base [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
									/>
								)}
							</div>
						</div>
						<div className="space-y-2">
							<span className="block text-sm font-medium">
								Imagem (opcional)
							</span>
							<VTTMapDropzone
								kind="token"
								campaignId={scene.campaignId}
								upload={tokenImageUpload}
								value={customImage}
								onRemove={() => setCustomImage(null)}
								label="Enviar imagem do token"
							/>
						</div>
						{sizeSettings?.save && (
							<Button
								type="button"
								variant="ghost"
								className="h-11"
								onClick={() => setSizeSettingsOpen(true)}
							>
								Tamanhos da mesa
							</Button>
						)}
						<Button type="submit" disabled={busy} className="h-11 w-full">
							<Plus className="size-4" />
							{pending ? "Colocando…" : "Colocar na cena"}
						</Button>
					</form>
				)}
			</div>
			<p className="border-t border-border/70 px-4 py-3 text-[11px] text-muted-foreground">
				{scene.name} · {isGM ? "Visão do mestre" : "Visão do jogador"}
			</p>
			{sizeSettingsOpen && sizeSettings && (
				<VTTTokenSizeSettings
					settings={sizeSettings}
					onClose={() => setSizeSettingsOpen(false)}
				/>
			)}
			<VTTRemoveTokenDialog
				request={removal}
				stale={staleRemoval}
				pending={removing}
				error={removeError}
				onOpenChange={(open) => {
					if (!open) setRemoval(null);
				}}
				onConfirm={() => {
					void confirmRemoval();
				}}
			/>
		</aside>
	);
}

export function SceneMapTab({
	scene,
	onSetSceneMap,
}: {
	scene: VTTScene;
	onSetSceneMap: Props["onSetSceneMap"];
}) {
	const [applied, setApplied] = useState<string | null>(null);
	const isGM = useVTTStore((s) => s.isGM);
	const [viewerOpen, setViewerOpen] = useState(false);
	const viewerOpenerRef = useRef<HTMLElement | null>(null);
	const openViewer = (opener: HTMLElement) => {
		viewerOpenerRef.current = opener;
		setViewerOpen(true);
	};
	const upload = useMapUpload(scene.campaignId, async (map) => {
		setApplied(null);
		await onSetSceneMap(scene.id, map);
		setApplied(map.name);
	});
	const current: VTTMapImage | null = scene.mapImageUrl
		? {
				url: scene.mapImageUrl,
				width: scene.width,
				height: scene.height,
				name: "Mapa atual",
			}
		: null;
	return (
		<div className="space-y-4 pt-4">
			<p className="text-sm leading-relaxed text-muted-foreground">
				{current
					? `Troque o mapa de “${scene.name}”. Os tokens ficam onde estão.`
					: `“${scene.name}” ainda não tem mapa. Envie uma imagem para começar.`}
			</p>
			<VTTMapDropzone
				campaignId={scene.campaignId}
				upload={upload}
				value={current}
				label={`Enviar mapa da cena ${scene.name}`}
				// Tela cheia do mapa cru: só o mestre (ignora névoa e camada gm).
				onViewFullscreen={isGM ? openViewer : undefined}
				viewName={scene.name}
			/>
			{isGM && current && (
				<>
					<Button
						type="button"
						variant="outline"
						onClick={(event) => openViewer(event.currentTarget)}
						aria-haspopup="dialog"
						className="h-[48px] w-full justify-start gap-2 rounded-xl text-xs font-semibold"
					>
						<Maximize2 className="h-3.5 w-3.5 text-primary" aria-hidden />
						Ver mapa em tela cheia
					</Button>
					<ImageViewer
						open={viewerOpen}
						onOpenChange={setViewerOpen}
						src={current.url}
						alt={`Mapa de ${scene.name}`}
						title={scene.name}
						finalFocus={viewerOpenerRef}
					/>
				</>
			)}
			{applied && upload.state.status === "idle" && (
				<output className="block text-sm text-primary">
					Mapa aplicado na cena.
				</output>
			)}
		</div>
	);
}

function removeLabel(name: string, count: number): string {
	if (count <= 1) return `Remover ${name} da mesa`;
	return `Remover os ${count} tokens de ${name} da mesa`;
}

function RemoveFromTableButton({
	label,
	disabled,
	subtle = false,
	onClick,
}: {
	label: string;
	disabled: boolean;
	subtle?: boolean;
	onClick: () => void;
}) {
	return (
		<Button
			type="button"
			variant={subtle ? "ghost" : "destructive"}
			aria-label={label}
			disabled={disabled}
			className={cn(
				"h-11 shrink-0 px-3",
				subtle && "gap-2 px-2.5 text-xs text-muted-foreground",
			)}
			onClick={onClick}
		>
			<Trash2 className="size-4" />
			Remover
		</Button>
	);
}

function hpState(current: number, max: number): string {
	if (!(max > 0)) return "";
	if (current <= 0) return "Caído";
	if (current >= max) return "Ileso";
	return current <= max / 4 ? "Por um fio" : "Ferido";
}

function rosterHpText(
	token: VTTToken,
	characters: readonly Character[],
	viewer: {
		userId: string | undefined;
		canManage: boolean;
		ownerId: string | undefined;
	},
): string {
	const id = token.hasIndependentSheet ? undefined : token.characterId;
	const hp = resolveTokenHp({
		tokenHpCurrent: token.hpCurrent,
		tokenHpMax: token.hpMax,
		sheetHealth: selectSheetHealth({ characters }, id),
		sheetHealthMax: selectSheetHealthMax({ characters }, id),
	});
	const empty = !hp.fromSheet && token.hpCurrent == null && token.hpMax == null;
	const sheetAuthor = characters.find((item) => item.id === id)?.createdBy;
	const ally =
		hp.fromSheet && Boolean(sheetAuthor) && sheetAuthor !== viewer.ownerId;
	// Dos inimigos o jogador sabe o estado, nunca a conta que o mestre guarda.
	if (
		!ally &&
		!canControlVTTToken(token, viewer.userId, viewer.canManage, characters)
	)
		return empty ? "" : hpState(hp.current, hp.max);
	if (empty) return "— / — PV";
	return `${visibleHpLabel(hp.current, hp.max, viewer.canManage || !hp.fromSheet)} PV`;
}

/**
 * Busca sem resultado (ref. paleta de comandos do Linear): diz o termo e
 * oferece limpar a busca, em vez do vazio de "cena sem tokens".
 */
function SearchEmpty({ term, onClear }: { term: string; onClear: () => void }) {
	return (
		<output className="block rounded-xl border border-dashed border-border/70 p-5 text-center">
			<Search className="mx-auto mb-3 size-7 text-muted-foreground" />
			<p className="break-words text-sm font-medium">
				Nada encontrado para "{term}"
			</p>
			<Button variant="outline" className="mt-4 h-11" onClick={onClear}>
				Limpar busca
			</Button>
		</output>
	);
}
