import {
	BrickWall,
	ChevronsLeft,
	ChevronsRight,
	Dices,
	Eye,
	Footprints,
	Grid,
	Hand,
	Hexagon,
	Map as MapIcon,
	Maximize,
	Minimize2,
	MousePointer2,
	NotebookPen,
	Radio,
	Ruler,
	ShieldAlert,
	Sun,
	Swords,
	Users,
} from "lucide-react";
import {
	type ComponentType,
	Fragment,
	type ReactNode,
	type PointerEvent as ReactPointerEvent,
	useEffect,
	useRef,
	useState,
} from "react";
import { useIsMobile } from "@/components/character-sheet/view/number-detail";
import {
	Popover,
	PopoverContent,
	PopoverTitle,
	PopoverTrigger,
} from "@/components/ui/popover";
import {
	ToolbarButton,
	ToolbarDivider,
	ToolbarGroup,
	ToolbarHeading,
	ToolTile,
} from "@/components/vtt/vtt-toolbar-parts";
import { cn } from "@/lib/utils";
import {
	COMBAT_UNAVAILABLE_LABEL,
	useCombatStore,
} from "@/lib/vtt/combat-store";
import {
	TOOLBAR_WITH_GRID_BAR_CLASS,
	ZOOM_ABOVE_GRID_BAR_CLASS,
} from "@/lib/vtt/grid-bar-layout";
import { handleLightKey } from "@/lib/vtt/light-zone-sync";
import { isLightSourceMode } from "@/lib/vtt/light-zones";
import { useMoveStore } from "@/lib/vtt/move-store";
import { useNotesStore } from "@/lib/vtt/notes-store";
import { pingKindsFor } from "@/lib/vtt/ping-kinds";
import {
	PICKER_HOLD_MS,
	PICKER_MOVE_SLOP_PX,
	pickerBox,
	pickerIndexAt,
} from "@/lib/vtt/ping-picker";
import { paintPickerHover } from "@/lib/vtt/ping-wheel-dom";
import { openRightPanel } from "@/lib/vtt/right-panel";
import { useRollStore } from "@/lib/vtt/roll-store";
import {
	hasOpenVttDialog,
	isVttShortcutBlocked,
} from "@/lib/vtt/shortcut-guard";
import { stage } from "@/lib/vtt/stage";
import { setRailWide, useRailRoom, useRailWide } from "@/lib/vtt/toolbar-rail";
import type { VTTLayer } from "@/lib/vtt/types";
import {
	useVTTStore,
	type VTTTool,
	type VTTWallsStatus,
} from "@/lib/vtt/vtt-store";
import { handleWallKey } from "@/lib/vtt/wall-sync";
import { useCompactTable } from "./use-compact-table";
import { damageCountLabel, usePendingDamage } from "./use-pending-damage";
import { unseenLabel, useUnseenMessages } from "./use-unseen-messages";

/** Texto do Tooltip quando a ferramenta Parede está desabilitada. */
export function wallToolDisabledReason(
	status: VTTWallsStatus,
	isMobile: boolean,
): string | null {
	if (status === "missing")
		return "Paredes chegam quando a atualização do banco for aplicada";
	if (status === "loading" || status === "idle") return "Carregando paredes…";
	if (status === "error") return "Não foi possível carregar as paredes";
	if (isMobile) return "Desenhe paredes no computador";
	return null;
}

function openLightTool(in3D: boolean) {
	const state = useVTTStore.getState();
	if (
		in3D &&
		state.lightDrawShape !== "select" &&
		!isLightSourceMode(state.lightDrawShape)
	) {
		state.setLightDrawShape("select");
	}
	state.setActiveTool("light");
}

function FeedButton({ name }: { name?: string }) {
	const feedOpen = useRollStore((s) => s.panelOpen);
	const damage = usePendingDamage().size;
	const unseen = useUnseenMessages();
	const whispers = unseen.filter(({ kind }) => kind === "whisper").length;
	const count = damage + unseen.length;
	return (
		<ToolbarButton
			label={[
				"Rolagens e chat",
				unseen.length && unseenLabel(unseen.length, whispers),
				damage && damageCountLabel(damage),
			]
				.filter(Boolean)
				.join(" · ")}
			name={name}
			icon={Dices}
			kind="toggle"
			badge={count}
			active={feedOpen}
			onClick={() => openRightPanel("feed")}
		/>
	);
}

export function VTTToolbar({
	in3D = false,
	immersion,
	children,
}: {
	in3D?: boolean;
	immersion?: { exit: () => void; reframe: () => void };
	children?: ReactNode;
}) {
	const activeTool = useVTTStore((s) => s.activeTool);
	const setActiveTool = useVTTStore((s) => s.setActiveTool);
	const activeLayer = useVTTStore((s) => s.activeLayer);
	const setActiveLayer = useVTTStore((s) => s.setActiveLayer);
	const isGM = useVTTStore((s) => s.isGM);
	const isStaff = useVTTStore((s) => s.isGM || s.isCoGM);
	const movesOpen = useMoveStore((s) => s.panelOpen);
	const showGridSettings = useVTTStore((s) => s.showGridSettings);
	const setShowGridSettings = useVTTStore((s) => s.setShowGridSettings);
	const gridBarOpen = isGM && showGridSettings;
	const gridMoreOpen = useVTTStore((s) => s.gridMoreOpen);
	const setShowFogControls = useVTTStore((s) => s.setShowFogControls);
	const wallsStatus = useVTTStore((s) => s.wallsStatus);
	const combatOpen = useCombatStore((s) => s.panelOpen);
	const combatStatus = useCombatStore((s) => s.status);
	const notesOpen = useNotesStore((s) => s.panelOpen);
	const isMobile = useIsMobile();
	const compact = useCompactTable();
	const wide = useRailWide();
	const railRoom = useRailRoom();
	const [toolsOpen, setToolsOpen] = useState(false);
	const sheetOpen = useVTTStore((s) => s.showCharacterSheetId);
	const wallDisabledReason = wallToolDisabledReason(wallsStatus, isMobile);

	// Segurar o botão de Ping abre a lista de tipos ao lado dele; arrastar o dedo
	// escolhe e soltar fixa o tipo (e liga a ferramenta). É o jeito do celular
	// trocar o tipo; no computador o mesmo vale com o mouse. Um toque rápido segue
	// só ligando a ferramenta, como antes.
	const suppressPingClickRef = useRef(false);
	const handlePingPointerDown = (
		event: ReactPointerEvent<HTMLButtonElement>,
	) => {
		if (event.button !== 0) return;
		const rect = event.currentTarget.getBoundingClientRect();
		const start = useVTTStore.getState();
		const kinds = pingKindsFor(start.isGM || start.isCoGM).map(
			(kind) => kind.id,
		);
		const box = pickerBox(rect, kinds.length, {
			width: window.innerWidth,
			height: window.innerHeight,
		});
		const hold = {
			opened: false,
			x: event.clientX,
			y: event.clientY,
			timer: null as ReturnType<typeof setTimeout> | null,
		};
		const stop = () => {
			if (hold.timer) clearTimeout(hold.timer);
			window.removeEventListener("pointermove", move);
			window.removeEventListener("pointerup", finish);
			window.removeEventListener("pointercancel", finish);
		};
		const move = (e: PointerEvent) => {
			if (!hold.opened) {
				// Mexeu antes da lista abrir: não é um "segurar".
				if (
					Math.hypot(e.clientX - hold.x, e.clientY - hold.y) >
					PICKER_MOVE_SLOP_PX
				)
					stop();
				return;
			}
			const index = pickerIndexAt(
				{ x: e.clientX, y: e.clientY },
				box,
				kinds.length,
			);
			const hover = index >= 0 ? (kinds[index] ?? null) : null;
			useVTTStore.getState().setPingPickerHover(hover);
			const picker = document.querySelector<HTMLElement>("[data-ping-picker]");
			if (picker) paintPickerHover(picker, hover);
		};
		const finish = (e: PointerEvent) => {
			stop();
			if (!hold.opened) return;
			const live = useVTTStore.getState();
			const picked = live.pingPicker?.hover ?? null;
			live.closePingPicker();
			// Soltar fora do botão não dispara o clique dele; soltar nele dispara.
			// A trava expira sozinha para não engolir o próximo toque de verdade.
			suppressPingClickRef.current = true;
			setTimeout(() => {
				suppressPingClickRef.current = false;
			}, 120);
			if (e.type !== "pointercancel" && picked) {
				live.setPingKind(picked);
				live.setActiveTool("ping");
				setShowFogControls(false);
				setToolsOpen(false);
			}
		};
		hold.timer = setTimeout(() => {
			hold.opened = true;
			useVTTStore.getState().openPingPicker({
				left: box.left,
				top: box.top,
				kinds,
				hover: null,
			});
		}, PICKER_HOLD_MS);
		window.addEventListener("pointermove", move);
		window.addEventListener("pointerup", finish);
		window.addEventListener("pointercancel", finish);
	};

	const exitImmersion = immersion?.exit;
	// Global Keyboard Shortcuts
	useEffect(() => {
		const handleKeyDown = (e: KeyboardEvent) => {
			// Esc fecha a Biblioteca da mesa (com qualquer foco). Com um dialog
			// aberto por cima (ex.: tela cheia), o Esc fecha só o dialog.
			if (
				e.key === "Escape" &&
				useVTTStore.getState().wallDraft.length > 0 &&
				!isVttShortcutBlocked(e) &&
				handleWallKey(e)
			) {
				e.preventDefault();
				return;
			}
			// Esc na ferramenta Luz: cancela o polígono ou tira a seleção antes de
			// qualquer outra coisa (como a Parede).
			if (
				e.key === "Escape" &&
				(useVTTStore.getState().lightDraft.length > 0 ||
					useVTTStore.getState().selectedLightZoneId !== null) &&
				!isVttShortcutBlocked(e) &&
				handleLightKey(e)
			) {
				e.preventDefault();
				return;
			}
			if (e.key === "Escape" && !e.defaultPrevented && !hasOpenVttDialog()) {
				const { showRosterDrawer, setShowRosterDrawer } =
					useVTTStore.getState();
				if (showRosterDrawer) setShowRosterDrawer(false);
				else if (
					exitImmersion &&
					!e.repeat &&
					!isVttShortcutBlocked(e) &&
					!useVTTStore.getState().showCharacterSheetId &&
					!useVTTStore.getState().activeTokenIdForMenu &&
					!useCombatStore.getState().panelOpen &&
					!useRollStore.getState().panelOpen &&
					!useMoveStore.getState().panelOpen &&
					!useNotesStore.getState().panelOpen &&
					!document.querySelector(
						"[data-vtt-cancel-first], [data-vtt-attack-dock]",
					)
				) {
					e.preventDefault();
					exitImmersion();
				}
				return;
			}
			if (isVttShortcutBlocked(e)) return;
			// Ferramenta Parede: Esc/Enter encerram o desenho, Backspace tira o
			// último ponto, Delete/Backspace apagam a seleção, Ctrl/⌘+Z desfaz.
			if (!e.defaultPrevented && handleWallKey(e)) {
				e.preventDefault();
				return;
			}
			// Ferramenta Luz: Enter fecha o polígono, Backspace tira um ponto,
			// Delete/Backspace apagam a área selecionada.
			if (!e.defaultPrevented && handleLightKey(e)) {
				e.preventDefault();
				return;
			}

			if (e.ctrlKey || e.metaKey || e.altKey) return;
			const key = e.key.toLowerCase();
			if (key === "c") {
				openRightPanel("combat");
				return;
			}
			if (key === "m") {
				const role = useVTTStore.getState();
				if (role.isGM || role.isCoGM) openRightPanel("moves");
				return;
			}
			if (key === "n") {
				openRightPanel("notes");
				return;
			}
			if (key === "v") setActiveTool("select");
			if (key === "h") setActiveTool("pan");
			if (key === "r") setActiveTool("ruler");
			if (key === "g") setActiveTool("ping");
			if (key === "t") setActiveTool("template");
			if (key === "w" && isGM && !wallDisabledReason) setActiveTool("wall");
			if (key === "l" && isGM) openLightTool(in3D);
			if (key === "f" && isGM) {
				setActiveTool("fog");
				setShowFogControls(true);
			}
		};

		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [
		exitImmersion,
		in3D,
		isGM,
		setActiveTool,
		setShowFogControls,
		wallDisabledReason,
	]);

	const tools: {
		id: VTTTool;
		label: string;
		/** Nome curto, no painel do celular. */
		name: string;
		tooltip?: string;
		icon: ComponentType<{ className?: string }>;
		shortcut: string;
	}[][] = [
		[
			{
				id: "select",
				label: "Selecionar e mover vários",
				name: "Selecionar",
				tooltip:
					"Selecionar e mover (setas movem · Shift+arrastar soma à seleção · Ctrl+arrastar abre a roda de ping)",
				icon: MousePointer2,
				shortcut: "V",
			},
			{
				id: "pan",
				label: in3D
					? "Arraste para mover a câmera"
					: "Mover a câmera com o botão direito",
				name: "Câmera",
				tooltip: "Mover o mapa (arraste)",
				icon: Hand,
				shortcut: "H",
			},
		],
		[
			{
				id: "ruler",
				label: "Régua de Medição",
				name: "Régua",
				tooltip: "Régua (clique marca pontos)",
				icon: Ruler,
				shortcut: "R",
			},
			{
				id: "template",
				label: "Moldes de magia",
				name: "Moldes",
				icon: Hexagon,
				shortcut: "T",
			},
			{
				id: "ping",
				label: "Ponteiro Laser (Ping)",
				name: "Ping",
				tooltip: "Sinalizar um ponto (segure para escolher o tipo)",
				icon: Radio,
				shortcut: "G",
			},
		],
	];

	const layers: {
		id: VTTLayer;
		label: string;
		name: string;
		hint: string;
		icon: ComponentType<{ className?: string }>;
	}[] = [
		{
			id: "map",
			label: "Camada do Mapa",
			name: "Mapa",
			hint: "Camada do mapa: cenário e objetos fixos",
			icon: MapIcon,
		},
		{
			id: "token",
			label: "Camada de Tokens",
			name: "Peças",
			hint: "Camada das peças: personagens e criaturas",
			icon: Users,
		},
		{
			id: "gm",
			label: "Camada do Mestre",
			name: "Mestre",
			hint: "Camada do mestre: os jogadores não veem",
			icon: ShieldAlert,
		},
	];

	const pickTool = (id: VTTTool) => {
		if (id === "ping" && suppressPingClickRef.current) {
			suppressPingClickRef.current = false;
			return false;
		}
		if (id === "light") openLightTool(in3D);
		else setActiveTool(id);
		if (id === "fog") setShowFogControls(true);
		else if (id !== "light" && id !== "wall") setShowFogControls(false);
		return true;
	};
	const showLight = !isMobile || in3D;
	const combatTooltip =
		combatStatus === "unavailable" ? COMBAT_UNAVAILABLE_LABEL : "Combate";

	if (isMobile && sheetOpen) return null;
	if (immersion)
		return (
			<nav
				data-slot="vtt-immersive-tools"
				aria-label="Controles do modo imersivo"
				className="absolute left-3 z-30 flex max-h-[60dvh] flex-col items-center gap-1 overflow-y-auto rounded-2xl border border-border/70 bg-card/90 p-1 shadow-lg backdrop-blur-md [scrollbar-width:none]"
			>
				<ToolbarButton
					label="Sair do modo imersivo"
					shortcut="Escape"
					icon={Minimize2}
					active={false}
					onClick={immersion.exit}
				/>
				<FeedButton />
				<ToolbarButton
					label="Enquadrar cena 3D"
					icon={Maximize}
					active={false}
					onClick={immersion.reframe}
				/>
				{children}
			</nav>
		);

	if (compact) {
		const staffTools: (typeof tools)[number] = [
			{
				id: "fog",
				label: "Névoa de Guerra",
				name: "Névoa",
				icon: Eye,
				shortcut: "F",
			},
		];
		if (showLight)
			staffTools.push({
				id: "light",
				label: "Luz",
				name: "Luz",
				icon: Sun,
				shortcut: "L",
			});
		if (!isMobile)
			staffTools.push({
				id: "wall",
				label: "Parede",
				name: "Parede",
				icon: BrickWall,
				shortcut: "W",
			});
		const flat = [...tools.flat(), ...(isGM ? staffTools : [])];
		const current = flat.find(({ id }) => id === activeTool) ?? flat[0];
		const CurrentIcon = current.icon;
		const closing = (action: () => void) => () => {
			action();
			setToolsOpen(false);
		};
		return (
			<nav
				aria-label="Ferramentas da mesa"
				data-slot="vtt-toolbar"
				{...stage("dock")}
				className={cn(
					"pointer-events-auto absolute bottom-[max(0.5rem,env(safe-area-inset-bottom))] left-[max(0.5rem,env(safe-area-inset-left))] z-30 flex items-center gap-0.5 rounded-2xl border border-border/70 bg-card/95 p-0.5 shadow-lg backdrop-blur-md select-none",
					gridBarOpen &&
						(gridMoreOpen
							? TOOLBAR_WITH_GRID_BAR_CLASS.open
							: ZOOM_ABOVE_GRID_BAR_CLASS.closed),
				)}
			>
				{/* Modal: o toque no mapa que fecha o painel não pode marcar destino,
				    mandar ping nem mexer na névoa. */}
				<Popover modal open={toolsOpen} onOpenChange={setToolsOpen}>
					<PopoverTrigger
						render={
							<button
								type="button"
								aria-label={`Ferramentas. Em uso: ${current.name}`}
								className={cn(
									"flex size-11 shrink-0 items-center justify-center rounded-xl transition-colors duration-150 active:scale-[0.98]",
									activeTool === "select"
										? "bg-primary/15 text-primary"
										: "bg-primary text-primary-foreground",
								)}
							/>
						}
					>
						<CurrentIcon className="size-[1.125rem]" />
					</PopoverTrigger>
					<PopoverContent
						side="top"
						align="start"
						sideOffset={10}
						className="vtt-dialog max-h-[var(--available-height)] w-[19.5rem] max-w-[calc(100vw-1rem)] gap-1.5 overflow-y-auto overscroll-contain p-2"
					>
						<PopoverTitle className="sr-only">Ferramentas da mesa</PopoverTitle>
						<div className="grid grid-cols-4 gap-1">
							{flat.map((tool) => (
								<ToolTile
									key={tool.id}
									name={tool.name}
									label={tool.label}
									icon={tool.icon}
									active={activeTool === tool.id}
									disabled={tool.id === "wall" && Boolean(wallDisabledReason)}
									onPointerDown={
										tool.id === "ping" ? handlePingPointerDown : undefined
									}
									className={tool.id === "ping" ? "touch-none" : undefined}
									onClick={() => {
										if (pickTool(tool.id)) setToolsOpen(false);
									}}
								/>
							))}
							<ToolTile
								name="Notas"
								label="Notas"
								icon={NotebookPen}
								active={notesOpen}
								onClick={closing(() => openRightPanel("notes"))}
							/>
							{isStaff && (
								<ToolTile
									name="Passos"
									label="Movimentos dos tokens"
									icon={Footprints}
									active={movesOpen}
									onClick={closing(() => openRightPanel("moves"))}
								/>
							)}
							{isGM && (
								<ToolTile
									name="Grid"
									label="Configurações do Grid"
									icon={Grid}
									active={showGridSettings}
									expanded={showGridSettings}
									onClick={closing(() =>
										setShowGridSettings(!showGridSettings),
									)}
								/>
							)}
						</div>
						{isGM && (
							<fieldset className="rounded-xl bg-background/60 p-1 ring-1 ring-inset ring-border/70">
								<legend className="sr-only">Camada em edição</legend>
								<div className="flex items-center gap-1">
									<span className="px-1.5 text-xs text-muted-foreground">
										Camada
									</span>
									{layers.map((layer) => (
										<button
											key={layer.id}
											type="button"
											aria-label={layer.label}
											aria-pressed={activeLayer === layer.id}
											onClick={closing(() => setActiveLayer(layer.id))}
											className={cn(
												"min-h-11 min-w-0 flex-1 rounded-lg text-xs font-medium transition-colors duration-150 active:scale-[0.98]",
												activeLayer === layer.id
													? "bg-primary/15 text-foreground ring-1 ring-inset ring-primary/40"
													: "text-muted-foreground",
											)}
										>
											{layer.name}
										</button>
									))}
								</div>
							</fieldset>
						)}
					</PopoverContent>
				</Popover>
				{children}
				<ToolbarButton
					label="Combate"
					tooltip={combatTooltip}
					shortcut="C"
					icon={Swords}
					kind="toggle"
					active={combatOpen}
					onClick={() => openRightPanel("combat")}
				/>
				<FeedButton />
			</nav>
		);
	}

	const named = (name: string) => (wide ? name : undefined);
	const groupNames = ["Ferramentas", null];
	// Na barra larga cabe o nome inteiro; no celular fica a palavra curta.
	const railNames: Partial<Record<VTTTool, string>> = {
		pan: "Mover mapa",
		template: "Áreas de magia",
		ping: "Sinalizar",
	};
	return (
		<nav
			aria-label="Ferramentas da mesa"
			data-slot="vtt-toolbar"
			data-rail={wide ? "wide" : "narrow"}
			className={cn(
				"absolute left-3 top-32 z-30 flex flex-col items-center overflow-y-auto rounded-2xl border border-border/70 bg-card/95 p-1.5 shadow-xl backdrop-blur-md pointer-events-auto select-none animate-in fade-in slide-in-from-left-2 duration-200",
				wide
					? "max-h-[calc(100dvh-9rem)] w-48 gap-0 [scrollbar-width:thin]"
					: "max-h-[calc(100dvh-14rem)] w-14 gap-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
				// 390 px: com a barra do grid aberta, a toolbar termina acima dela
				// e rola por dentro; com "Mais ajustes" aberto recolhe junto.
				gridBarOpen &&
					TOOLBAR_WITH_GRID_BAR_CLASS[gridMoreOpen ? "open" : "closed"],
			)}
		>
			{children}
			{tools.map((group, index) => (
				<Fragment key={group[0].id}>
					{index > 0 && !wide && <ToolbarDivider />}
					<ToolbarGroup tight={wide}>
						{wide &&
							(index === 0 ? (
								<div className="flex w-full items-center justify-between">
									<ToolbarHeading>{groupNames[index]}</ToolbarHeading>
									<button
										type="button"
										aria-label="Recolher os controles"
										aria-expanded
										title="Recolher os controles"
										onClick={() => setRailWide(false)}
										className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary [@media(hover:hover)]:hover:bg-accent [@media(hover:hover)]:hover:text-foreground"
									>
										<ChevronsLeft className="size-4" />
									</button>
								</div>
							) : null)}
						{group.map((tool) => (
							<ToolbarButton
								key={tool.id}
								label={tool.label}
								name={named(railNames[tool.id] ?? tool.name)}
								tooltip={tool.tooltip}
								shortcut={tool.shortcut}
								icon={tool.icon}
								active={activeTool === tool.id}
								onPointerDown={
									tool.id === "ping" ? handlePingPointerDown : undefined
								}
								className={tool.id === "ping" ? "touch-none" : undefined}
								onClick={() => pickTool(tool.id)}
							/>
						))}
					</ToolbarGroup>
				</Fragment>
			))}

			{isGM && (
				<>
					{!wide && <ToolbarDivider />}
					<ToolbarGroup tight={wide}>
						{wide && <ToolbarHeading>Preparar o mapa</ToolbarHeading>}
						<ToolbarButton
							label="Névoa de Guerra"
							name={named("Névoa")}
							tooltip="Névoa: esconde ou revela partes do mapa"
							shortcut="F"
							icon={Eye}
							active={activeTool === "fog"}
							onClick={() => pickTool("fog")}
						/>
						{showLight && (
							<ToolbarButton
								label="Luz"
								name={named("Luz")}
								tooltip="Luz: tochas e áreas claras ou escuras"
								shortcut="L"
								icon={Sun}
								active={activeTool === "light"}
								onClick={() => pickTool("light")}
							/>
						)}
						{/* Celular: só visualização (o mestre vê as paredes no mapa; o
						    Tooltip não abre no toque, então o botão nem aparece). */}
						{!isMobile && (
							<ToolbarButton
								label="Parede"
								name={named("Paredes")}
								tooltip={
									wallDisabledReason ?? "Paredes e portas: bloqueiam a visão"
								}
								shortcut={wallDisabledReason ? undefined : "W"}
								icon={BrickWall}
								active={activeTool === "wall"}
								disabled={Boolean(wallDisabledReason)}
								onClick={() => pickTool("wall")}
							/>
						)}
						<ToolbarButton
							label="Configurações do Grid"
							name={named("Grade")}
							tooltip="Ajuste da grade"
							icon={Grid}
							kind="toggle"
							active={showGridSettings}
							expanded={showGridSettings}
							onClick={() => setShowGridSettings(!showGridSettings)}
						/>
					</ToolbarGroup>
				</>
			)}

			{!wide && <ToolbarDivider />}
			<ToolbarGroup tight={wide}>
				{wide && <ToolbarHeading>Painéis</ToolbarHeading>}
				<ToolbarButton
					label="Combate"
					name={named("Combate")}
					tooltip={combatTooltip}
					shortcut="C"
					icon={Swords}
					kind="toggle"
					active={combatOpen}
					onClick={() => openRightPanel("combat")}
				/>
				<FeedButton name={named("Rolagens e chat")} />
				<ToolbarButton
					label="Notas"
					name={named("Notas")}
					tooltip={
						isGM ? "Notas do mestre (só você vê)" : "Minhas notas (só você vê)"
					}
					shortcut="N"
					icon={NotebookPen}
					kind="toggle"
					active={notesOpen}
					onClick={() => openRightPanel("notes")}
				/>
				{isStaff && (
					<ToolbarButton
						label="Movimentos dos tokens"
						name={named("Passos")}
						tooltip="Histórico de movimentos das peças"
						shortcut="M"
						icon={Footprints}
						kind="toggle"
						active={movesOpen}
						onClick={() => openRightPanel("moves")}
					/>
				)}
			</ToolbarGroup>

			{isGM &&
				(wide ? (
					<fieldset className="w-full">
						<legend className="contents">
							<ToolbarHeading>Camada em edição</ToolbarHeading>
						</legend>
						<div className="flex gap-0.5 rounded-xl bg-background/60 p-0.5 ring-1 ring-inset ring-border/70">
							{layers.map((layer) => (
								<button
									key={layer.id}
									type="button"
									aria-label={layer.label}
									aria-pressed={activeLayer === layer.id}
									title={layer.hint}
									onClick={() => setActiveLayer(layer.id)}
									className={cn(
										"h-9 min-w-0 flex-1 rounded-lg text-xs font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.98]",
										activeLayer === layer.id
											? "bg-primary/15 text-primary"
											: "text-muted-foreground [@media(hover:hover)]:hover:text-foreground",
									)}
								>
									{layer.name}
								</button>
							))}
						</div>
					</fieldset>
				) : (
					<>
						<ToolbarDivider />
						<ToolbarGroup inset>
							{layers.map((layer) => (
								<ToolbarButton
									key={layer.id}
									label={layer.label}
									tooltip={layer.hint}
									icon={layer.icon}
									kind="layer"
									active={activeLayer === layer.id}
									onClick={() => setActiveLayer(layer.id)}
								/>
							))}
						</ToolbarGroup>
					</>
				))}

			{!wide && railRoom && (
				<>
					<ToolbarDivider />
					<ToolbarButton
						label="Mostrar o nome dos controles"
						icon={ChevronsRight}
						kind="toggle"
						active={false}
						expanded={false}
						onClick={() => setRailWide(true)}
					/>
				</>
			)}
		</nav>
	);
}
