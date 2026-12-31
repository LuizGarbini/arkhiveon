import { type AreaEffect, readAreaFootprint } from "@/lib/vtt/area-impact";
import { useCampaignTokenSizes } from "@/lib/vtt/campaign-token-sizes";
import { passagesLinked } from "@/lib/vtt/passage-links";
import { stage } from "@/lib/vtt/stage";
import type { WallPoint } from "@/lib/vtt/walls";
import "@/components/vtt/vtt.css";
import { createFileRoute, useParams } from "@tanstack/react-router";
import { Compass } from "lucide-react";
import {
	useCallback,
	useEffect,
	useId,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { useIsPhone } from "@/components/character-sheet/view/number-detail";
import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast";
import { useVTTSaveRequests } from "@/components/vtt/use-vtt-save-requests";
import {
	readImportedAdventure,
	saveImportedAdventure,
	VTTAdventureReady,
	type VTTImportedAdventure,
} from "@/components/vtt/vtt-adventure-ready";
import { VTTAiChat } from "@/components/vtt/vtt-ai-chat";
import { VTTArrivalNotice } from "@/components/vtt/vtt-arrival-notice";
import { VTTBattleOverlay } from "@/components/vtt/vtt-battle-overlay";
import { VTTCanvas } from "@/components/vtt/vtt-canvas";
import { VTTCombatSync } from "@/components/vtt/vtt-combat-panel";
import { VTTConnectionNotice } from "@/components/vtt/vtt-connection-notice";
import { VTTEmptyTable, VTTNotMember } from "@/components/vtt/vtt-empty-table";
import { VTTFeedNotice } from "@/components/vtt/vtt-feed-notice";
import { VTTFeedPanel } from "@/components/vtt/vtt-feed-panel";
import { VTTFogControls } from "@/components/vtt/vtt-fog-controls";
import { VTTGMTableBar } from "@/components/vtt/vtt-gm-table-bar";
import { VTTGridSettings } from "@/components/vtt/vtt-grid-settings";
import { VTTInviteDialog } from "@/components/vtt/vtt-invite-dialog";
import { VTTJournal } from "@/components/vtt/vtt-journal";
import { VTTLightControls } from "@/components/vtt/vtt-light-controls";
import { VTTLiveDice } from "@/components/vtt/vtt-live-dice";
import type { VTTMapImage } from "@/components/vtt/vtt-map-dropzone";
import { VTTMoveHistoryPanel } from "@/components/vtt/vtt-move-history-panel";
import { VTTNotesPanel } from "@/components/vtt/vtt-notes-panel";
import { VTTOutcomeLive } from "@/components/vtt/vtt-outcome-live";
import { VTTPingControls } from "@/components/vtt/vtt-ping-controls";
import { VTTPingPicker } from "@/components/vtt/vtt-ping-picker";
import { VTTPingWheel } from "@/components/vtt/vtt-ping-wheel";
import { VTTPinnedRuler } from "@/components/vtt/vtt-pinned-ruler";
import {
	matchesRemovalTarget,
	type TokenRemovalTarget,
	tokenRemovalTarget,
} from "@/components/vtt/vtt-remove-token-dialog";
import {
	type RosterTab,
	VTTRosterDrawer,
} from "@/components/vtt/vtt-roster-drawer";
import { VTTRulerControls } from "@/components/vtt/vtt-ruler-controls";
import { VTTSaveRequests } from "@/components/vtt/vtt-save-requests";
import { VTTScene3D } from "@/components/vtt/vtt-scene-3d";
import { VTTSceneArrival } from "@/components/vtt/vtt-scene-arrival";
import { VTTSceneBar } from "@/components/vtt/vtt-scene-bar";
import { VTTPlanCommandSlot } from "@/components/vtt/vtt-scene-commands";
import { VTTSheetDrawer } from "@/components/vtt/vtt-sheet-drawer";
import type { VTTStaffAccess } from "@/components/vtt/vtt-staff-access-dialog";
import { VTTStudioImport } from "@/components/vtt/vtt-studio-import";
import { VTTTemplateControls } from "@/components/vtt/vtt-template-controls";
import {
	VTTTokenDeleteDialog,
	VTTTokenPasteDialog,
} from "@/components/vtt/vtt-token-action-dialogs";
import { VTTTokenMenu } from "@/components/vtt/vtt-token-menu";
import { VTTToolbar } from "@/components/vtt/vtt-toolbar";
import { VTTWallControls } from "@/components/vtt/vtt-wall-controls";
import { VTTZoomControls } from "@/components/vtt/vtt-zoom-controls";
import type { StudioCameraMode } from "@/components/vtt-v2/studio-camera-angle";
import { studioPaintedFogCoverage } from "@/components/vtt-v2/studio-fog-mask";
import type { StudioCameraControls } from "@/components/vtt-v2/studio-table-3d";
import { resolveTablePhoto } from "@/lib/account/table-photo";
import { fetchMesaPilotEnabled } from "@/lib/ai-mesa/client";
import { canUseMesaAssistant } from "@/lib/ai-mesa/gate";
import { useAuth } from "@/lib/auth";
import type { Database, Json } from "@/lib/database.types";
import { useRPGStore } from "@/lib/store";
import { isNetworkError } from "@/lib/store/helpers";
import { getSupabase } from "@/lib/supabase";
import { useTeamRevision } from "@/lib/team-revision";
import { arrivingSheet, takeArrivingSheet } from "@/lib/vtt/arriving-sheet";
import { playPingAudio } from "@/lib/vtt/audio";
import { CAMERA_PULL_MS, resolveCameraPull } from "@/lib/vtt/camera-pull";
import { canViewCampaign3D } from "@/lib/vtt/campaign-3d";
import {
	characterSheetOwnsHp,
	saveLinkedCharacterHp,
	selectSheetHealth,
	tokenHpInsert,
} from "@/lib/vtt/character-hp";
import { useCombatStore } from "@/lib/vtt/combat-store";
import { devExposeWritesBusy } from "@/lib/vtt/dev-probe";
import { controllableMoves, type DragMove } from "@/lib/vtt/drag-broadcast";
import { senderMayDrag } from "@/lib/vtt/drag-permission";
import { useExploredStore } from "@/lib/vtt/explored-store";
import { exploredSync } from "@/lib/vtt/explored-sync";
import { hearsMember } from "@/lib/vtt/feed-sync";
import {
	loadLightZones,
	subscribeLightZoneChanges,
} from "@/lib/vtt/light-zone-sync";
import {
	geometryToJson,
	isLightSourceMode,
	type VTTLightSource,
} from "@/lib/vtt/light-zones";
import { useMoveStore } from "@/lib/vtt/move-store";
import { subscribeMoves } from "@/lib/vtt/move-sync";
import { useNotesStore } from "@/lib/vtt/notes-store";
import {
	flushAllNotes,
	loadNotes,
	saveImportedNote,
} from "@/lib/vtt/notes-sync";
import {
	MAX_PASSAGE_PARTY,
	planPassageFormation,
} from "@/lib/vtt/passage-formation";
import { loadPassageLayout } from "@/lib/vtt/passage-layout";
import {
	canControlVTTToken,
	canPlaceTokenAsPlayer,
	tableRole,
	type VTTCharacterOwner,
} from "@/lib/vtt/permissions";
import {
	type PublishSceneRpc,
	publishScene,
} from "@/lib/vtt/persist-publication";
import { phoneTable } from "@/lib/vtt/phone-table";
import { prefersReducedMotion } from "@/lib/vtt/ping-motion";
import {
	glidePlanCamera,
	keepPlanView,
	keptPlanView,
	readPlanInsets,
	viewportKeeping,
} from "@/lib/vtt/plan-camera";
import { planOpeningFocus } from "@/lib/vtt/plan-opening";
import { postgresCatchup } from "@/lib/vtt/postgres-catchup";
import { createRemoteWalks } from "@/lib/vtt/remote-walks";
import { openRightPanel } from "@/lib/vtt/right-panel";
import { useRollStore } from "@/lib/vtt/roll-store";
import {
	openPrivateRoom,
	type RoomTransport,
	roomDisplayName,
	roomMessages,
	roomPresencePayload,
} from "@/lib/vtt/room-channel";
import {
	isRepeatedCreate,
	newSceneId,
	singleFlight,
} from "@/lib/vtt/scene-create";
import {
	folderSaveMessage,
	moveScene,
	nextOrderIndex,
	normalizeFolderName,
	reconcileFolderName,
	reconcileSceneFolder,
} from "@/lib/vtt/scene-folders";
import { scenePatchFromDb, scenePatchToDb } from "@/lib/vtt/scene-persistence";
import {
	createSceneWriter,
	type SceneSaveClient,
} from "@/lib/vtt/scene-persistence-writer";
import {
	mapFogRow,
	mapFolderRow,
	mapSceneRow,
	mapTokenRow,
} from "@/lib/vtt/scene-row";
import { createSceneSession } from "@/lib/vtt/scene-session";
import { useSecondGM } from "@/lib/vtt/second-gm";
import { subscribeSpells } from "@/lib/vtt/spell-fx/store";
import {
	forgetStudioDraft,
	pendingStudioDraft,
	type StudioDraftPassage,
	type StudioDraftPlay,
} from "@/lib/vtt/studio-draft";
import { studioEnemySheet } from "@/lib/vtt/studio-enemy-sheet";
import { studioEntrance } from "@/lib/vtt/studio-environment";
import {
	enterTableCampaign,
	leaveTableCampaign,
} from "@/lib/vtt/table-campaign";
import { useTableConnection } from "@/lib/vtt/table-connection";
import type { VTTSpellTemplate } from "@/lib/vtt/template-math";
import {
	prepareTokenPaste,
	type TokenPasteMode,
} from "@/lib/vtt/token-actions";
import {
	buildTokenAvatarMap,
	EMPTY_AVATAR_ASSETS,
	EMPTY_AVATAR_SHEETS,
	retainTokenAvatarMap,
	tokenImageRole,
} from "@/lib/vtt/token-avatar";
import type { PastedToken } from "@/lib/vtt/token-clipboard";
import { remoteTokenPatch, tokenPatchIsNoop } from "@/lib/vtt/token-remote";
import { acceptTokenSheet, subscribeTokenSheets } from "@/lib/vtt/token-sheet";
import {
	buildTokenInsertPayload,
	insertVttToken,
	placeTokenViaRpc,
	playerPlaceArgs,
	requirePlaceContext,
	TOKEN_PLACE_FAILED,
} from "@/lib/vtt/token-spawn";
import {
	createTokenWriteQueue,
	isMoveOnlyUpdate,
	type TokenWriteQueue,
} from "@/lib/vtt/token-write-queue";
import type {
	VTTFogPath,
	VTTPingEvent,
	VTTRulerMeasurement,
	VTTScene,
	VTTSceneSettingsPatch,
	VTTToken,
} from "@/lib/vtt/types";
import { useLiveCharacterOwners } from "@/lib/vtt/use-live-character-owners";
import {
	planOpeningViewport,
	resizePlanViewport,
	sameInsets,
	sameViewport,
	VTT_TOOLBAR_INSET_PX,
	viewportCenteredOn,
} from "@/lib/vtt/viewport";
import { isTokenDragged, useVTTStore } from "@/lib/vtt/vtt-store";
import { loadWalls, subscribeWallChanges } from "@/lib/vtt/wall-sync";
import type { VTTWall } from "@/lib/vtt/walls";

/** Retângulo visível do mapa. Sem medida, "Atenção" não puxa a câmera. */
/** `quiet`: quem grava mostra o próprio erro (painel de PV); sem banner da mesa. */
type TokenWriteOptions = { quiet?: boolean };

function readVttCanvasScreen(): { width: number; height: number } {
	if (typeof document === "undefined") return { width: 0, height: 0 };
	const el = document.querySelector("[data-vtt-canvas]");
	if (!(el instanceof HTMLElement)) return { width: 0, height: 0 };
	const rect = el.getBoundingClientRect();
	return { width: rect.width, height: rect.height };
}

/** Onde centralizar o ponto: o canvas, se já tiver tamanho; senão a janela. */
function readPullScreen(): { width: number; height: number } {
	const canvas = readVttCanvasScreen();
	if (canvas.width > 0 && canvas.height > 0) return canvas;
	if (typeof window === "undefined") return { width: 0, height: 0 };
	return { width: window.innerWidth, height: window.innerHeight };
}

function readCampaignCharacters() {
	if (typeof useRPGStore.getState !== "function") return [];
	return useRPGStore.getState().characters;
}

export const Route = createFileRoute("/campaigns/$campaignId/vtt")({
	// Na entrada, e não em beforeLoad: o pré-carregamento do link não troca nada.
	onEnter: ({ params }) => enterTableCampaign(params.campaignId),
	onStay: ({ params }) => enterTableCampaign(params.campaignId),
	onLeave: leaveTableCampaign,
	component: VTTPage,
});

function VTTPage() {
	const { campaignId } = useParams({ from: "/campaigns/$campaignId/vtt" });
	const { user } = useAuth();
	const campaign = useRPGStore((s) =>
		s.campaigns.find((c) => c.id === campaignId),
	);
	const leftCampaign = useRPGStore(
		(s) =>
			s.hasLoadedCampaigns === true &&
			s.campaignLoadStatus === "ready" &&
			!s.campaigns.some((c) => c.id === campaignId),
	);
	const owner = !!user?.id && campaign?.ownerId === user.id;
	const editor = !!user?.id && !owner && campaign?.myRole === "editor";
	const assignment = useSecondGM(owner || editor ? campaignId : null);
	let staffAccess: VTTStaffAccess | undefined;
	if (assignment.ready && !assignment.error) {
		if (owner) {
			staffAccess = {
				role: "owner",
				ownerId: user.id,
				assignedId: assignment.userId,
				refresh: assignment.refresh,
			};
		} else if (editor) {
			staffAccess = {
				role: assignment.userId === user.id ? "delegate" : "editor",
			};
		}
	}
	const delegated = staffAccess?.role === "delegate";
	if (user && leftCampaign) return <VTTNotMember />;
	// Desmontar também fecha painéis e cancela leituras da sessão privilegiada.
	return (
		<VTTSession
			key={`${campaignId}:${user?.id ?? "signed-out"}:${delegated}`}
			secondGMId={delegated ? assignment.userId : null}
			staffAccess={staffAccess}
		/>
	);
}
type VTTView3D = { mode: StudioCameraMode; lowWalls: boolean };

function readVTTView3D(key: string): VTTView3D | null {
	try {
		const view = JSON.parse(globalThis.localStorage?.getItem(key) ?? "null");
		if (
			(view?.mode === "orbit" || view?.mode === "tactical") &&
			typeof view.lowWalls === "boolean"
		)
			return { mode: view.mode, lowWalls: view.lowWalls };
	} catch {
		// A planta é a vista padrão se o navegador não puder ler a escolha.
	}
	return null;
}

function VTTSession({
	secondGMId,
	staffAccess,
}: {
	secondGMId: string | null;
	staffAccess?: VTTStaffAccess;
}) {
	const boardTokenMenuId = useId();
	const { campaignId } = useParams({ from: "/campaigns/$campaignId/vtt" });
	const { user } = useAuth();
	const [studioImportId, setStudioImportId] = useState(() =>
		typeof window === "undefined"
			? null
			: (new URLSearchParams(window.location.search).get("studio") ??
				pendingStudioDraft(campaignId)),
	);
	const [importedAdventure, setImportedAdventure] =
		useState<VTTImportedAdventure | null>(() =>
			readImportedAdventure(campaignId),
		);
	const [restoredAdventureId] = useState(importedAdventure?.sceneId);
	function keepImportedAdventure(adventure: VTTImportedAdventure | null) {
		setImportedAdventure(adventure);
		saveImportedAdventure(campaignId, adventure);
	}
	const [inviting, setInviting] = useState(false);
	const [invited, setInvited] = useState(0);
	// `visit` remonta a Biblioteca: pedir a mesma aba de novo volta a ela.
	const [firstCharacterId] = useState(arrivingSheet);
	const [roster, setRoster] = useState<{ tab?: RosterTab; visit: number }>({
		tab: firstCharacterId ? "characters" : undefined,
		visit: 0,
	});
	function openRosterAt(tab: RosterTab) {
		const table = useVTTStore.getState();
		if (
			importedAdventure &&
			table.scenes.some(({ id }) => id === importedAdventure.sceneId)
		)
			table.setActiveSceneId(importedAdventure.sceneId);
		setRoster(({ visit }) => ({ tab, visit: visit + 1 }));
		table.setShowRosterDrawer(true);
	}
	function openAdventureGuide() {
		if (!useNotesStore.getState().panelOpen) openRightPanel("notes");
		if (importedAdventure?.guideId)
			useNotesStore.getState().openNote(importedAdventure.guideId);
	}
	const viewKey = `arkhiveon:vtt:view3d:${user?.id ?? "signed-out"}:${campaignId}`;
	const [view3D, setView3D] = useState<VTTView3D | null>(() =>
		user ? readVTTView3D(viewKey) : null,
	);
	function chooseView3D(view: VTTView3D | null) {
		setView3D(view);
		if (!user) return;
		try {
			if (view) globalThis.localStorage?.setItem(viewKey, JSON.stringify(view));
			else globalThis.localStorage?.removeItem(viewKey);
		} catch {
			// A escolha ainda vale para a sessão atual.
		}
	}
	const cameraPingsKey = `arkhiveon:vtt:camera-pings:${user?.id ?? "signed-out"}`;
	const [followCameraPings, setFollowCameraPings] = useState(() => {
		try {
			return globalThis.localStorage?.getItem(cameraPingsKey) !== "off";
		} catch {
			return true;
		}
	});
	function chooseCameraPings(follow: boolean) {
		setFollowCameraPings(follow);
		try {
			globalThis.localStorage?.setItem(cameraPingsKey, follow ? "on" : "off");
		} catch {
			// A escolha continua valendo na sessão atual.
		}
	}
	const [playerPreviewSceneId, setPlayerPreviewSceneId] = useState<
		string | null
	>(null);
	const [immersiveScene, setImmersiveScene] = useState<string | null>(null);
	const leaveImmersion = useCallback(() => {
		setImmersiveScene(null);
		requestAnimationFrame(() => {
			const button = document.querySelector<HTMLElement>(
				'[data-slot="vtt-enter-immersion"]',
			);
			if (button?.getClientRects().length)
				button.focus({ preventScroll: true });
			else
				document
					.querySelector<HTMLElement>(
						'[data-slot="vtt-scene-header"] [aria-label="Mais opções da mesa"]',
					)
					?.focus({ preventScroll: true });
		});
	}, []);
	const frameImmersion = useRef<(() => void) | null>(null);
	function returnToPlan() {
		setImmersiveScene(null);
		useVTTStore.getState().setActiveTokenIdForMenu(null);
		setPlayerPreviewSceneId(null);
		chooseView3D(null);
	}
	const camera3D = useRef<StudioCameraControls | null>(null);
	const [attackViewAvailable, setAttackViewAvailable] = useState(false);
	const activeTableTool = useVTTStore((s) => s.activeTool);
	const lightDrawShape = useVTTStore((s) => s.lightDrawShape);
	function closeStudioImport() {
		setStudioImportId(null);
		forgetStudioDraft(campaignId);
		const url = new URL(window.location.href);
		url.searchParams.delete("studio");
		window.history.replaceState(window.history.state, "", url);
	}
	const tokenSizes = useCampaignTokenSizes(campaignId, Boolean(user));
	const campaigns = useRPGStore((state) => state.campaigns);
	const activeCampaign = campaigns.find((c) => c.id === campaignId);

	const [reconnectingCampaign, setReconnectingCampaign] = useState<
		string | null
	>(null);
	const scenes = useVTTStore((s) => s.scenes);
	const setScenes = useVTTStore((s) => s.setScenes);
	// Ao trocar de acesso, o store ainda contém a cena da sessão anterior.
	// Aguarde a nova leitura antes de montar o tabuleiro e assinar a cena.
	const [isLoading, setIsLoading] = useState(true);
	const activeSceneId = useVTTStore((s) =>
		isLoading ? null : s.activeSceneId,
	);
	const saveRequests = useVTTSaveRequests(activeSceneId);
	const passageArrival = useVTTStore((s) => s.passageArrival);
	const sheetOpenId = useVTTStore((s) => s.showCharacterSheetId);
	const isMobile = useIsPhone();
	const [planCommandTarget, setPlanCommandTarget] =
		useState<HTMLDivElement | null>(null);
	const setActiveSceneId = useVTTStore((s) => s.setActiveSceneId);
	const addScene = useVTTStore((s) => s.addScene);
	const updateScene = useVTTStore((s) => s.updateScene);
	const tokens = useVTTStore((s) => s.tokens);
	const characters = useRPGStore((s) =>
		Array.isArray(s.characters) ? s.characters : EMPTY_AVATAR_SHEETS,
	);
	const imageAssets = useRPGStore((s) =>
		Array.isArray(s.imageAssets) ? s.imageAssets : EMPTY_AVATAR_ASSETS,
	);
	const imageRole = tokenImageRole(activeCampaign, user?.id);
	const tokenAvatarCache = useRef<Map<string, string | null>>(new Map());
	// A foto sai da ficha na hora de desenhar. O mapa só troca de referência
	// quando a url resolvida muda: arrastar o token não redesenha o Pixi.
	const tokenAvatars = useMemo(() => {
		const next = buildTokenAvatarMap(
			tokens,
			characters,
			imageAssets,
			imageRole,
			user?.id ?? null,
		);
		const kept = retainTokenAvatarMap(tokenAvatarCache.current, next);
		tokenAvatarCache.current = kept;
		return kept;
	}, [tokens, characters, imageAssets, imageRole, user?.id]);
	const setTokens = useVTTStore((s) => s.setTokens);
	const addToken = useVTTStore((s) => s.addToken);
	const updateToken = useVTTStore((s) => s.updateToken);
	const setTokenTargetPosition = useVTTStore((s) => s.setTokenTargetPosition);
	const removeToken = useVTTStore((s) => s.removeToken);
	const activeTokenIdForMenu = useVTTStore((s) => s.activeTokenIdForMenu);
	const setOnlineUsers = useVTTStore((s) => s.setOnlineUsers);
	const setRemoteCursor = useVTTStore((s) => s.setRemoteCursor);
	const removeRemoteCursor = useVTTStore((s) => s.removeRemoteCursor);
	const setRemoteMeasurement = useVTTStore((s) => s.setRemoteMeasurement);
	const addPing = useVTTStore((s) => s.addPing);
	const userColor = useVTTStore((s) => s.userColor);
	const userColorChosen = useVTTStore((s) => s.userColorChosen);
	const setFogPaths = useVTTStore((s) => s.setFogPaths);
	const addFogPath = useVTTStore((s) => s.addFogPath);
	const fogLoadStatus = useVTTStore((s) => s.fogLoadStatus);
	const clearFog = useVTTStore((s) => s.clearFog);
	const setViewport = useVTTStore((s) => s.setViewport);
	const setIsGM = useVTTStore((s) => s.setIsGM);
	const setIsCoGM = useVTTStore((s) => s.setIsCoGM);
	const isGM = useVTTStore((s) => s.isGM);
	const isCoGM = useVTTStore((s) => s.isCoGM);
	const canManageTokens = useVTTStore((s) => s.isGM || s.isCoGM);
	const setRemoteTemplate = useVTTStore((s) => s.setRemoteTemplate);

	const [sceneSession] = useState(() =>
		createSceneSession({
			campaignId,
			userId: user?.id ?? "signed-out",
			sessionId: crypto.randomUUID(),
			onReadError: () =>
				setSceneDataError(
					"Não foi possível reler a geometria após a escala. Recarregue a cena para conferir.",
				),
			writeScene: (write) =>
				createSceneWriter(getSupabase() as unknown as SceneSaveClient | null)(
					write,
				),
			scaleScene: async (id, factor, { signal }) => {
				const client = getSupabase();
				if (!client)
					return { kind: "unknown", error: new Error("Sem conexão") };
				const { error } = await client
					.rpc("scale_scene_geometry", { p_scene_id: id, p_factor: factor })
					.abortSignal(signal);
				if (!error) return { kind: "confirmed" };
				return {
					kind: ["42501", "P0001", "23514", "22023"].includes(error.code)
						? "rejected"
						: "unknown",
					error,
				};
			},
			readGeometry: async (id) => {
				const client = getSupabase();
				if (!client) return null;
				const scene = await client
					.from("vtt_scenes")
					.select("*")
					.eq("campaign_id", campaignId)
					.eq("id", id)
					.maybeSingle();
				if (scene.error || !scene.data) return null;
				const [tokens, walls] = await Promise.all([
					client.from("vtt_tokens").select("*").eq("scene_id", id),
					client
						.from("vtt_walls")
						.select("id, scene_id, x1, y1, x2, y2")
						.eq("scene_id", id),
				]);
				if (tokens.error || walls.error || !tokens.data || !walls.data)
					return null;
				return {
					scene: mapSceneRow(scene.data),
					tokens: tokens.data.map(mapTokenRow),
					walls: walls.data.map((r) => ({
						id: r.id,
						sceneId: r.scene_id,
						x1: Number(r.x1),
						y1: Number(r.y1),
						x2: Number(r.x2),
						y2: Number(r.y2),
					})),
				};
			},
		}),
	);
	const [mutationError, setMutationError] = useState<string | null>(null);
	const [sceneDataError, setSceneDataError] = useState<string | null>(null);
	const [fetchedOwners, setCharacterOwners] = useState<VTTCharacterOwner[]>([]);
	const characterOwners = useLiveCharacterOwners(fetchedOwners);
	const [ownershipError, setOwnershipError] = useState<string | null>(null);
	const [ownershipLoading, setOwnershipLoading] = useState(false);
	const ownershipRequestRef = useRef(0);
	const sessionGenerationRef = useRef(0);
	useEffect(() => {
		const detach = sceneSession.mount();
		return () => {
			sessionGenerationRef.current += 1;
			detach();
		};
	}, [sceneSession]);
	const sceneRequestRef = useRef(0);
	const refreshPublishedSceneRef = useRef<(() => void) | null>(null);
	const sceneCreateFlightRef = useRef(singleFlight<void>());
	// Movimento ou renomear em voo: o eco da rede não desfaz a pasta/nome local.
	const pendingSceneFoldersRef = useRef(new Map<string, string | null>());
	const pendingFolderNamesRef = useRef(new Map<string, string>());
	const scenePublishFlightRef = useRef(singleFlight<void>());
	const tokenRequestRef = useRef(0);
	const fogRequestRef = useRef(0);
	const tokenMutationRef = useRef(new Map<string, number>());
	// Posição/direção dos tokens grava por esta fila (uma gravação em voo por token,
	// passos rápidos fundidos, a última sempre enviada): veja token-write-queue.ts.
	const tokenMoveQueueRef = useRef<TokenWriteQueue | null>(null);
	const characterOwnersRef = useRef(characterOwners);
	characterOwnersRef.current = characterOwners;
	const remoteWalksRef = useRef<ReturnType<typeof createRemoteWalks> | null>(
		null,
	);
	const writeTokenUpdatesRef = useRef<
		(tokenId: string, updates: Partial<VTTToken>) => Promise<boolean>
	>(async () => false);
	if (!tokenMoveQueueRef.current) {
		const queue = createTokenWriteQueue({
			send: (tokenId, updates) =>
				writeTokenUpdatesRef.current(tokenId, updates),
		});
		tokenMoveQueueRef.current = queue;
		devExposeWritesBusy(queue.busyCount);
	}
	const [loadError, setLoadError] = useState<string | null>(null);
	const [isJournalOpen, setIsJournalOpen] = useState(false);

	// Notas privadas: carrega ao entrar na mesa; ao sair, grava o que estiver
	// pendente. O store não é limpo aqui: ele troca sozinho ao mudar de campanha
	// (limpar na saída apagaria a carga de uma remontagem logo em seguida).
	useEffect(() => {
		void loadNotes(campaignId);
		return () => {
			void flushAllNotes();
			useNotesStore.getState().setPanelOpen(false);
		};
	}, [campaignId]);
	const roomChannelRef = useRef<RoomTransport | null>(null);

	// Expose stores for dev & preview test tooling on localhost only (stripped on production domains)
	useEffect(() => {
		const isLocalhost =
			typeof window !== "undefined" &&
			(window.location.hostname === "localhost" ||
				window.location.hostname === "127.0.0.1");

		if ((import.meta.env.DEV || isLocalhost) && typeof window !== "undefined") {
			const win = window as unknown as {
				__vtt_store__?: typeof useVTTStore;
				__rpg_store__?: typeof useRPGStore;
				__combat_store__?: typeof useCombatStore;
				__roll_store__?: typeof useRollStore;
				__move_store__?: typeof useMoveStore;
				__explored_store__?: typeof useExploredStore;
			};
			win.__vtt_store__ = useVTTStore;
			win.__rpg_store__ = useRPGStore;
			win.__combat_store__ = useCombatStore;
			win.__roll_store__ = useRollStore;
			win.__move_store__ = useMoveStore;
			win.__explored_store__ = useExploredStore;
		}
	}, []);

	// Revogar antes de pintar o próximo quadro, inclusive com a camada do mestre aberta.
	const role = tableRole(activeCampaign, user?.id, secondGMId);
	useLayoutEffect(() => {
		setIsGM(role.isGM);
		setIsCoGM(role.isCoGM);
	}, [role.isGM, role.isCoGM, setIsGM, setIsCoGM]);

	// Assistente da mesa (piloto): só aparece se a campanha estiver na allowlist
	// `ia_mesa_pilot_campaigns` do Supabase. Fora dela: nenhuma UI.
	const canUsePilot = canUseMesaAssistant(activeCampaign, user?.id);
	const [iaMesaEnabled, setIaMesaEnabled] = useState(false);
	useEffect(() => {
		let cancelled = false;
		setIaMesaEnabled(false);
		if (!canUsePilot || !campaignId || !user) return;
		void fetchMesaPilotEnabled(campaignId).then((enabled) => {
			if (!cancelled) setIaMesaEnabled(enabled);
		});
		return () => {
			cancelled = true;
		};
	}, [campaignId, canUsePilot, user]);

	const fetchCharacterOwners = useCallback(async () => {
		const requestId = ++ownershipRequestRef.current;
		const client = getSupabase();
		if (!client || !user) return;
		setOwnershipLoading(true);
		setOwnershipError(null);
		try {
			const { data, error } = await client
				.from("characters")
				.select("id,user_id,created_by")
				.eq("campaign_id", campaignId);
			if (error) throw error;
			if (requestId !== ownershipRequestRef.current) return;
			setCharacterOwners(
				(data || []).map((row) => ({
					id: row.id,
					userId: row.user_id,
					createdBy: row.created_by,
				})),
			);
		} catch {
			if (requestId === ownershipRequestRef.current)
				setOwnershipError(
					"Não foi possível carregar as permissões das fichas. Alguns tokens podem ficar indisponíveis.",
				);
		} finally {
			if (requestId === ownershipRequestRef.current) setOwnershipLoading(false);
		}
	}, [campaignId, user]);
	useEffect(() => {
		setCharacterOwners([]);
		void fetchCharacterOwners();
		return () => {
			ownershipRequestRef.current += 1;
		};
	}, [fetchCharacterOwners]);

	// 2. Fetch scenes for this campaign from Supabase
	const fetchScenes = useCallback(async () => {
		const requestId = ++sceneRequestRef.current;
		const readGeneration = sceneSession.getReadGeneration();
		const client = getSupabase();
		setIsLoading(true);
		setLoadError(null);
		if (!client || !campaignId) {
			setLoadError("A conexão com a mesa não está configurada.");
			setIsLoading(false);
			return;
		}

		try {
			const [scenesResult, foldersResult] = await Promise.all([
				client
					.from("vtt_scenes")
					.select("*")
					.eq("campaign_id", campaignId)
					.order("order_index", { ascending: true })
					.order("created_at", { ascending: true }),
				client
					.from("vtt_scene_folders")
					.select("*")
					.eq("campaign_id", campaignId)
					.order("order_index", { ascending: true })
					.order("created_at", { ascending: true }),
			]);

			if (scenesResult.error) throw scenesResult.error;
			if (foldersResult.error) {
				console.warn(
					"Pastas de cena indisponíveis:",
					foldersResult.error.message,
				);
			}

			const mapped = (scenesResult.data || []).map(mapSceneRow);
			const folders = foldersResult.error
				? []
				: (foldersResult.data || []).map(mapFolderRow);

			if (
				requestId !== sceneRequestRef.current ||
				!sceneSession.isReadCurrent(readGeneration)
			)
				return;
			setScenes(
				mapped.map((scene) =>
					sceneSession.acceptRemote(
						reconcileSceneFolder(scene, pendingSceneFoldersRef.current),
					),
				),
			);
			useVTTStore
				.getState()
				.setSceneFolders(
					folders.map((folder) =>
						reconcileFolderName(folder, pendingFolderNamesRef.current),
					),
				);

			// Automatically select active scene or first scene
			const active = mapped.find((s) => s.isActive);
			setActiveSceneId(
				active?.id ?? (role.isGM ? mapped[0]?.id : null) ?? null,
			);
			if (takeArrivingSheet()) useVTTStore.getState().setShowRosterDrawer(true);
		} catch (err) {
			if (requestId !== sceneRequestRef.current) return;
			console.error("Erro ao carregar cenas do VTT:", err);
			setLoadError(
				"Não foi possível carregar a mesa. Verifique sua conexão e tente novamente.",
			);
		} finally {
			if (requestId === sceneRequestRef.current) setIsLoading(false);
		}
	}, [campaignId, role.isGM, setScenes, setActiveSceneId, sceneSession]);

	useEffect(() => {
		setScenes([]);
		setActiveSceneId(null);
		void fetchScenes();
		return () => {
			sceneRequestRef.current++;
		};
	}, [fetchScenes, setScenes, setActiveSceneId]);

	// A câmera só escolhe a peça inicial depois de as peças da cena chegarem.
	const [tokensLoadedFor, setTokensLoadedFor] = useState<string | null>(null);
	// 3. Fetch tokens whenever activeSceneId changes
	const fetchTokens = useCallback(
		async (sceneId: string, reconnect = false, rejectedMoveId?: string) => {
			const requestId = ++tokenRequestRef.current;
			const tokensAtRead = useVTTStore.getState().tokens;
			const readGeneration = sceneSession.getReadGeneration(sceneId);
			setSceneDataError(null);
			const client = getSupabase();
			if (!client || !sceneId) return;

			try {
				const { data, error } = await client
					.from("vtt_tokens")
					.select("*")
					.eq("scene_id", sceneId)
					.order("created_at", { ascending: true });

				if (error) throw error;

				const current = useVTTStore.getState();
				if (
					requestId !== tokenRequestRef.current ||
					!sceneSession.isReadCurrent(readGeneration, sceneId) ||
					current.activeSceneId !== sceneId
				)
					return;
				const mappedTokens = (data || []).map(mapTokenRow);
				setTokensLoadedFor(sceneId);
				if (!reconnect) {
					setTokens(mappedTokens);
					return;
				}

				// A read taken during reconnect can finish after new live events.
				const before = new Map(tokensAtRead.map((token) => [token.id, token]));
				const latest = new Map(
					current.tokens.map((token) => [token.id, token]),
				);
				const recovered = new Map<string, VTTToken>();
				for (const token of mappedTokens) {
					const local = latest.get(token.id);
					if (before.get(token.id) !== local) {
						if (local) recovered.set(token.id, local);
					} else if (
						local &&
						(isTokenDragged(current, token.id) ||
							(token.id !== rejectedMoveId &&
								(tokenMoveQueueRef.current?.isStaleEcho(token.id, token) ||
									(rejectedMoveId &&
										tokenMoveQueueRef.current?.isBusy(token.id)))))
					) {
						recovered.set(token.id, {
							...token,
							x: local.x,
							y: local.y,
							rotation: local.rotation,
							targetX: local.targetX,
							targetY: local.targetY,
							travelPath: local.travelPath,
						});
					} else recovered.set(token.id, token);
				}
				for (const [id, token] of latest) {
					if (!recovered.has(id) && before.get(id) !== token)
						recovered.set(id, token);
				}
				setTokens([...recovered.values()]);
			} catch (err) {
				if (
					requestId === tokenRequestRef.current &&
					sceneSession.isReadCurrent(readGeneration, sceneId) &&
					useVTTStore.getState().activeSceneId === sceneId
				)
					setSceneDataError(
						"Não foi possível carregar os personagens desta cena. Tente novamente.",
					);
				console.error("Erro ao carregar tokens da cena:", err);
			}
		},
		[setTokens, sceneSession],
	);

	useEffect(() => {
		if (activeSceneId) {
			void fetchTokens(activeSceneId, true);
		}
		return () => {
			tokenRequestRef.current++;
		};
	}, [activeSceneId, fetchTokens]);

	// Uma mudança de escala invalida também as leituras iniciadas pelo canal.
	useEffect(() => {
		if (!activeSceneId) return;
		const captureRevision = () => {
			const revision = sceneSession.getReadGeneration(activeSceneId);
			return () => sceneSession.isReadCurrent(revision, activeSceneId);
		};
		let stopped = false;
		const current = captureRevision();
		void loadWalls(activeSceneId, () => !stopped && current());
		void loadLightZones(activeSceneId, () => !stopped && current());
		const closeWalls = subscribeWallChanges(activeSceneId, captureRevision);
		const closeLights = subscribeLightZoneChanges(
			activeSceneId,
			captureRevision,
		);
		return () => {
			stopped = true;
			closeWalls();
			closeLights();
		};
	}, [activeSceneId, sceneSession]);

	// Com combate, o jogador usa os passos da própria peça para ver o saldo do
	// turno, na planta e no 3D. O banco limita o histórico que ele recebe.
	const inCombat = useCombatStore(
		(s) => s.sceneId === activeSceneId && Boolean(s.combatId),
	);
	const canTrackMovement = isGM || isCoGM || Boolean(view3D) || inCombat;
	useEffect(() => {
		if (!activeSceneId || !canTrackMovement) return;
		const stop = subscribeMoves(
			activeSceneId,
			isGM || isCoGM ? "staff" : "combat",
		);
		return () => {
			stop();
			useMoveStore.getState().focusMove(null);
		};
	}, [activeSceneId, canTrackMovement, isGM, isCoGM]);

	const fetchFog = useCallback(async (sceneId: string) => {
		const requestId = ++fogRequestRef.current;
		const initial = useVTTStore.getState();
		const client = getSupabase();
		if (!client) {
			initial.setFogLoadStatus(sceneId, "error");
			return;
		}
		initial.setFogLoadStatus(sceneId, "loading");

		try {
			const { data, error } = await client
				.from("vtt_fog_states")
				.select("*")
				.eq("scene_id", sceneId)
				.maybeSingle();
			const current = useVTTStore.getState();
			if (
				requestId !== fogRequestRef.current ||
				current.activeSceneId !== sceneId
			)
				return;
			if (error) throw error;

			// A leitura inicial não desfaz uma pintura que chegou ao vivo.
			if (current.fogPaths === initial.fogPaths)
				current.setFogState(data ? mapFogRow(data) : null);
			current.setFogLoadStatus(sceneId, "ready");
		} catch {
			const current = useVTTStore.getState();
			if (
				requestId === fogRequestRef.current &&
				current.fogLoadStatus !== "ready"
			)
				current.setFogLoadStatus(sceneId, "error");
		}
	}, []);

	useEffect(() => {
		if (activeSceneId) void fetchFog(activeSceneId);
		return () => {
			fogRequestRef.current++;
		};
	}, [activeSceneId, fetchFog]);

	// 4. Realtime subscription on vtt_scenes for scene activation & live edits
	useEffect(() => {
		const client = getSupabase();
		if (!client || !campaignId) return;
		let cancelled = false;
		let disconnected = false;

		const channel = client
			.channel(`vtt-scenes-live:${campaignId}`)
			.on("system", {}, (message) => {
				// O socket pode reconectar antes da assinatura das mudanças no banco.
				if (
					!cancelled &&
					message.extension === "postgres_changes" &&
					message.status === "ok"
				) {
					refreshPublishedSceneRef.current?.();
				}
			})
			.on(
				"postgres_changes",
				{
					event: "*",
					schema: "public",
					table: "vtt_scenes",
					filter: `campaign_id=eq.${campaignId}`,
				},
				(payload) => {
					if (cancelled) return;
					if (
						payload.eventType === "INSERT" ||
						payload.eventType === "UPDATE"
					) {
						const row =
							payload.new as Database["public"]["Tables"]["vtt_scenes"]["Row"];
						// A desativação anterior à publicação é ignorada pela store.
						// O destino substitui o mapa do jogador ao ficar ativo.
						addScene(
							sceneSession.acceptRemote(
								reconcileSceneFolder(
									mapSceneRow(row),
									pendingSceneFoldersRef.current,
								),
							),
						);
					} else if (payload.eventType === "DELETE" && payload.old.id) {
						useVTTStore.getState().removeScene(payload.old.id);
					}
				},
			)
			.subscribe((status) => {
				if (cancelled) return;
				setReconnectingCampaign(status === "SUBSCRIBED" ? null : campaignId);
				if (status === "SUBSCRIBED") {
					if (disconnected) refreshPublishedSceneRef.current?.();
					disconnected = false;
				} else disconnected = true;
			});

		// O navegador pode voltar à rede antes do fechamento do socket antigo.
		const onOnline = () => {
			if (channel.state === "joined" && client.realtime.isConnected()) return;
			disconnected = true;
			setReconnectingCampaign(campaignId);
		};
		window.addEventListener("online", onOnline);
		return () => {
			cancelled = true;
			window.removeEventListener("online", onOnline);
			client.removeChannel(channel);
		};
	}, [campaignId, addScene, sceneSession]);

	// Reconcile committed edits if a Realtime message was missed. The player's
	// camera and loaded scene contents stay in place for edits to the same map.
	useEffect(() => {
		const client = getSupabase();
		if (!client || !campaignId || !user?.id || isGM || isLoading) return;
		let cancelled = false;
		let inFlight = false;
		let refreshQueued = false;

		const refreshPublishedScene = async () => {
			if (inFlight) {
				refreshQueued = true;
				return;
			}
			if (cancelled || document.hidden || navigator.onLine === false) return;
			inFlight = true;
			try {
				const before = useVTTStore.getState();
				const previous = before.scenes.find(
					(scene) => scene.id === before.activeSceneId,
				);
				const result = await client
					.from("vtt_scenes")
					.select("*")
					.eq("campaign_id", campaignId)
					.eq("is_active", true)
					.maybeSingle();
				const current = useVTTStore.getState();
				const currentScene = current.scenes.find(
					(scene) => scene.id === current.activeSceneId,
				);
				if (
					cancelled ||
					result.error ||
					current.isGM ||
					currentScene !== previous
				)
					return;
				const row = result.data;
				if (!row) {
					if (currentScene) current.removeScene(currentScene.id);
					return;
				}
				const sameScene = row.id === current.activeSceneId;
				if (!sameScene || row.updated_at !== currentScene?.updatedAt) {
					addScene(sceneSession.acceptRemote(mapSceneRow(row)));
				}
				if (!sameScene || !row.fog_enabled) return;

				const fogAtRead = useVTTStore.getState();
				let fogQuery = client
					.from("vtt_fog_states")
					.select("*")
					.eq("scene_id", row.id);
				if (fogAtRead.fogState?.updatedAt)
					fogQuery = fogQuery.gt("updated_at", fogAtRead.fogState.updatedAt);
				const fog = await fogQuery.maybeSingle();
				const latest = useVTTStore.getState();
				if (
					!cancelled &&
					!fog.error &&
					latest.activeSceneId === row.id &&
					latest.fogPaths === fogAtRead.fogPaths
				) {
					if (fog.data) latest.setFogState(mapFogRow(fog.data));
					latest.setFogLoadStatus(row.id, "ready");
				}
			} finally {
				inFlight = false;
				if (refreshQueued && !cancelled) {
					refreshQueued = false;
					refresh();
				}
			}
		};

		const refresh = () => {
			void refreshPublishedScene().catch((error) =>
				console.warn("Não foi possível sincronizar a cena da mesa.", error),
			);
		};
		refreshPublishedSceneRef.current = refresh;
		const timer = setInterval(refresh, 5000);
		window.addEventListener("online", refresh);
		document.addEventListener("visibilitychange", refresh);
		return () => {
			cancelled = true;
			refreshPublishedSceneRef.current = null;
			clearInterval(timer);
			window.removeEventListener("online", refresh);
			document.removeEventListener("visibilitychange", refresh);
		};
	}, [campaignId, user?.id, isGM, isLoading, addScene, sceneSession]);

	// Pastas da barra. Canal separado: se a tabela ainda não existe, as cenas
	// continuam ao vivo.
	useEffect(() => {
		const client = getSupabase();
		if (!client || !campaignId) return;
		let cancelled = false;
		const channel = client
			.channel(`vtt-scene-folders:${campaignId}`)
			.on(
				"postgres_changes",
				{
					event: "*",
					schema: "public",
					table: "vtt_scene_folders",
					filter: `campaign_id=eq.${campaignId}`,
				},
				(payload) => {
					if (cancelled) return;
					const store = useVTTStore.getState();
					if (payload.eventType === "DELETE") {
						const id = payload.old.id;
						if (typeof id === "string") store.removeSceneFolder(id);
						return;
					}
					const row =
						payload.new as Database["public"]["Tables"]["vtt_scene_folders"]["Row"];
					if (!row?.id || row.campaign_id !== campaignId) return;
					store.upsertSceneFolder(
						reconcileFolderName(
							mapFolderRow(row),
							pendingFolderNamesRef.current,
						),
					);
				},
			)
			.subscribe();
		return () => {
			cancelled = true;
			client.removeChannel(channel);
		};
	}, [campaignId]);

	// 5. Realtime subscription on vtt_tokens for live token positions & status
	useEffect(() => {
		const client = getSupabase();
		if (!client || !activeSceneId) return;
		let cancelled = false;
		const walks = createRemoteWalks(activeSceneId);
		remoteWalksRef.current = walks;
		const catchup = postgresCatchup(() => {
			if (!cancelled && useVTTStore.getState().activeSceneId === activeSceneId)
				void fetchTokens(activeSceneId, true);
		});

		const channel = client
			.channel(`vtt-tokens-live:${activeSceneId}`)
			.on("system", {}, catchup.system)
			.on(
				"postgres_changes",
				{
					event: "*",
					schema: "public",
					table: "vtt_tokens",
					filter: `scene_id=eq.${activeSceneId}`,
				},
				(payload) => {
					if (
						cancelled ||
						useVTTStore.getState().activeSceneId !== activeSceneId
					)
						return;
					if (payload.eventType === "INSERT") {
						const row =
							payload.new as Database["public"]["Tables"]["vtt_tokens"]["Row"];
						addToken(mapTokenRow(row));
					} else if (payload.eventType === "UPDATE") {
						const row =
							payload.new as Database["public"]["Tables"]["vtt_tokens"]["Row"];
						// A atualização do banco é a verdade final. O token sob o ponteiro
						// local (sozinho ou em grupo) não é tocado: o ponteiro manda.
						// O eco da MINHA gravação (posição que eu enviei) chega com atraso
						// e velho demais num passo rápido: não reaplica a posição. E se a
						// linha não muda nada na mesa, nem mexe na store (sem render à toa).
						const rowX = Number(row.x);
						const rowY = Number(row.y);
						const rowRotation = Number(row.rotation || 0);
						const local = useVTTStore
							.getState()
							.tokens.find((token) => token.id === row.id);
						// Revealing a hidden token delivers an UPDATE to players who
						// could not read its original INSERT.
						if (!local) {
							addToken(mapTokenRow(row));
							return;
						}
						// Eco velho de uma gravação minha, ou linha que só repete o que a
						// mesa já mostra: a posição/direção não é reaplicada.
						const ownEcho =
							(tokenMoveQueueRef.current?.isStaleEcho(row.id, {
								x: rowX,
								y: rowY,
								rotation: rowRotation,
							}) ??
								false) ||
							(local.x === rowX &&
								local.y === rowY &&
								local.rotation === rowRotation);
						const patch = walks.reconcile(
							local,
							remoteTokenPatch(
								row,
								isTokenDragged(useVTTStore.getState(), row.id),
								ownEcho,
							),
						);
						if (!tokenPatchIsNoop(local, patch)) {
							updateToken(row.id, patch);
						}
					} else if (payload.eventType === "DELETE") {
						const oldRow = payload.old as { id?: string };
						if (oldRow?.id) {
							walks.clear(oldRow.id);
							removeToken(oldRow.id);
						}
					}
				},
			)
			.subscribe(catchup.status);

		return () => {
			cancelled = true;
			catchup.stop();
			remoteWalksRef.current = null;
			walks.dispose();
			client.removeChannel(channel);
		};
	}, [activeSceneId, addToken, updateToken, removeToken, fetchTokens]);

	const templateRoleRef = useRef({
		ownerId: null as string | null,
		memberships: [] as { userId: string; role: string }[],
	});
	const selfRole =
		activeCampaign?.myRole === "owner" || activeCampaign?.myRole === "editor"
			? activeCampaign.myRole
			: activeCampaign?.ownerId === user?.id
				? "owner"
				: "player";
	templateRoleRef.current = {
		ownerId: activeCampaign?.ownerId ?? null,
		memberships: user?.id ? [{ userId: user.id, role: selfRole }] : [],
	};

	// Ping do mestre que leva a câmera: "Todos aqui" sempre, "Atenção" só quando
	// o ponto está fora da tela. O movimento nasce aqui, no ping recebido.
	// Com menos movimento, a câmera pula. O zoom de quem recebe fica.
	const cameraAnimationRef = useRef<number | null>(null);
	const pullCameraRef = useRef<
		| ((world: { x: number; y: number }, notice: "focus" | "attention") => void)
		| null
	>(null);
	pullCameraRef.current = (world, notice) => {
		if (camera3D.current && !followCameraPings) return;
		if (cameraAnimationRef.current !== null) {
			cancelAnimationFrame(cameraAnimationRef.current);
			cameraAnimationRef.current = null;
		}
		if (camera3D.current) {
			camera3D.current.focus(world);
		} else {
			const from = useVTTStore.getState().viewport;
			const screen = readPullScreen();
			const reduced = prefersReducedMotion();
			const apply = (elapsedMs: number) => {
				useVTTStore.getState().setViewport(
					resolveCameraPull({
						from,
						world,
						screen,
						elapsedMs,
						reducedMotion: reduced,
					}),
				);
			};
			if (reduced) {
				apply(CAMERA_PULL_MS);
			} else {
				const startedAt = performance.now();
				const step = (now: number) => {
					const elapsed = now - startedAt;
					apply(elapsed);
					cameraAnimationRef.current =
						elapsed < CAMERA_PULL_MS ? requestAnimationFrame(step) : null;
				};
				cameraAnimationRef.current = requestAnimationFrame(step);
			}
		}
		showToast(
			"info",
			notice === "attention"
				? {
						title: "O mestre chamou atenção",
						description: "A câmera foi até o ponto, que estava fora da tela.",
					}
				: {
						title: "O mestre levou a câmera",
						description: "Sua câmera foi até o ponto marcado no mapa.",
					},
		);
	};

	// Quem entra depois precisa de um canal novo: a sala reabre com a equipe atual.
	const teamRevision = useTeamRevision((s) => s.revisions[campaignId] ?? 0);
	// 6. Canais privados da sala (0066): setAuth, u:<id>, gm, gmonly.
	// Efeito externo real: assina o Realtime e carrega os memberships da campanha
	// (lista de tópicos e papel do remetente). Não é estado derivado.
	// biome-ignore lint/correctness/useExhaustiveDependencies: teamRevision reabre a sala
	useEffect(() => {
		const client = getSupabase();
		if (!client || !campaignId || !user || !activeSceneId) return;
		let cancelled = false;
		let close: (() => void) | null = null;

		const currentUserName = roomDisplayName(user);

		const ctx = {
			campaignId,
			sceneId: activeSceneId,
			selfUserId: user.id,
			isCancelled: () => cancelled,
			vtt: useVTTStore.getState,
			explored: useExploredStore.getState,
			roleSource: () => templateRoleRef.current,
			readScreen: readVttCanvasScreen,
			refreshTokens: () => void fetchTokens(activeSceneId, true),
			mayDrag: (sender: string, tokenId: string) =>
				senderMayDrag(sender, tokenId, {
					tokens: useVTTStore.getState().tokens,
					owners: characterOwnersRef.current,
					roles: {
						campaignOwnerId: templateRoleRef.current.ownerId,
						memberships: templateRoleRef.current.memberships,
					},
				}),
			isMember: (sender: string) => hearsMember(campaignId, sender),
			observeWalks: (moves: readonly DragMove[], author: string) =>
				remoteWalksRef.current?.observe(moves, author),
			pointOnScreen: (point: { x: number; y: number }) =>
				camera3D.current?.pointOnScreen(point),
			playPing: playPingAudio,
			pullCamera: (
				world: { x: number; y: number },
				notice: "focus" | "attention",
			) => pullCameraRef.current?.(world, notice),
			actions: {
				setOnlineUsers,
				setTokenTargetPosition,
				setRemoteCursor,
				removeRemoteCursor,
				setRemoteMeasurement,
				addPing,
				addFogPath,
				setFogPaths,
				setRemoteTemplate,
			},
		};

		void (async () => {
			const { data, error } = await client.rpc("get_campaign_members", {
				p_campaign_id: campaignId,
			});
			if (cancelled) return;
			if (error) {
				console.warn(
					"Não foi possível carregar os membros da mesa para o canal privado.",
				);
			}
			const rows = !error && Array.isArray(data) ? data : [];
			const members = rows
				.map((row) => {
					const record = row as { user_id?: unknown; role?: unknown };
					if (typeof record.user_id !== "string") return null;
					return {
						userId: record.user_id,
						role: typeof record.role === "string" ? record.role : "viewer",
					};
				})
				.filter((row): row is { userId: string; role: string } => row !== null);
			if (!members.some((m) => m.userId === user.id)) {
				members.push({
					userId: user.id,
					role: templateRoleRef.current.memberships[0]?.role ?? "viewer",
				});
			}
			templateRoleRef.current = {
				ownerId: templateRoleRef.current.ownerId,
				memberships: members,
			};
			const opened = await openPrivateRoom({
				client,
				campaignId,
				sceneId: activeSceneId,
				selfUserId: user.id,
				memberUserIds: members.map((m) => m.userId),
				isGmOrCoGm: isGM || isCoGM,
				ctx,
				onOwnSubscribed: async (transport) => {
					if (cancelled) return;
					useVTTStore.getState().initUserColor(user.id);
					await transport.track(
						roomPresencePayload(user.id, {
							userName: currentUserName,
							avatarUrl: resolveTablePhoto(user.user_metadata).url,
							color: useVTTStore.getState().userColor,
							colorChosen: useVTTStore.getState().userColorChosen,
							isGM,
							isCoGM,
						}),
					);
				},
			});
			if (cancelled) {
				opened.close();
				return;
			}
			roomChannelRef.current = opened.transport;
			close = opened.close;
			exploredSync.bind((event, payload) => {
				roomChannelRef.current?.send(roomMessages.explored(event, payload), {
					isGmOrCoGm: isGM || isCoGM,
				});
			});
		})();

		return () => {
			cancelled = true;
			setOnlineUsers([]);
			void exploredSync.flush();
			exploredSync.bind(null);
			close?.();
			roomChannelRef.current = null;
		};
	}, [
		campaignId,
		activeSceneId,
		user,
		isGM,
		isCoGM,
		setOnlineUsers,
		setTokenTargetPosition,
		setRemoteCursor,
		removeRemoteCursor,
		setRemoteMeasurement,
		addPing,
		addFogPath,
		setFogPaths,
		setRemoteTemplate,
		fetchTokens,
		teamRevision,
	]);

	// Update user presence when color changes without tearing down the room channel
	useEffect(() => {
		if (!roomChannelRef.current || !user) return;
		void roomChannelRef.current.track(
			roomPresencePayload(user.id, {
				userName: roomDisplayName(user),
				avatarUrl: resolveTablePhoto(user.user_metadata).url,
				color: userColor,
				colorChosen: userColorChosen,
				isGM,
				isCoGM,
			}),
		);
	}, [userColor, userColorChosen, user, isGM, isCoGM]);

	// Broadcast Helper Handlers
	const handleBroadcastDrag = useCallback(
		(tokenId: string, x: number, y: number) => {
			if (!roomChannelRef.current || !user) return;
			const token = useVTTStore.getState().tokens.find((t) => t.id === tokenId);
			if (
				!token ||
				!canControlVTTToken(token, user.id, canManageTokens, characterOwners)
			)
				return;
			roomChannelRef.current.send(
				roomMessages.tokenDrag(tokenId, x, y, user.id),
				{
					tokenHiddenOrGm: token.isHidden || token.layer === "gm",
				},
			);
		},
		[user, canManageTokens, characterOwners],
	);

	// Um tick do arrasto vira UMA mensagem com todos os tokens do grupo.
	const handleBroadcastDragBatch = useCallback(
		(moves: DragMove[]) => {
			if (!roomChannelRef.current || !user) return;
			const tokens = useVTTStore.getState().tokens;
			const mine = controllableMoves(moves, (id) => {
				const token = tokens.find((t) => t.id === id);
				return (
					!!token &&
					canControlVTTToken(token, user.id, canManageTokens, characterOwners)
				);
			});
			if (mine.length === 0) return;
			const visible = mine.filter((move) => {
				const token = tokens.find((item) => item.id === move.tokenId);
				return !token || !(token.isHidden || token.layer === "gm");
			});
			const hidden = mine.filter((move) => {
				const token = tokens.find((item) => item.id === move.tokenId);
				return !!token && (token.isHidden || token.layer === "gm");
			});
			if (visible.length > 0) {
				roomChannelRef.current.send(
					roomMessages.tokenDragBatch(visible, user.id),
				);
			}
			if (hidden.length > 0) {
				roomChannelRef.current.send(
					roomMessages.tokenDragBatch(hidden, user.id),
					{ tokenHiddenOrGm: true },
				);
			}
		},
		[user, canManageTokens, characterOwners],
	);

	const handleBroadcastCursor = useCallback(
		(x: number, y: number) => {
			if (!roomChannelRef.current || !user) return;
			roomChannelRef.current.send(
				roomMessages.cursor(user.id, roomDisplayName(user), userColor, x, y),
			);
		},
		[user, userColor],
	);

	const handleBroadcastRuler = useCallback(
		(measurement: VTTRulerMeasurement | null) => {
			if (!roomChannelRef.current || !user) return;
			roomChannelRef.current.send(
				roomMessages.ruler(
					user.id,
					roomDisplayName(user),
					userColor,
					measurement,
				),
			);
		},
		[user, userColor],
	);

	const handleBroadcastPing = useCallback(
		(ping: VTTPingEvent) => {
			if (!roomChannelRef.current || !user) return;
			roomChannelRef.current.send(roomMessages.ping(ping), {
				pingKind: ping.kind,
				isGmOrCoGm: canManageTokens,
			});
		},
		[user, canManageTokens],
	);

	const handleBroadcastFog = useCallback((fogPath: VTTFogPath) => {
		if (!roomChannelRef.current) return;
		roomChannelRef.current.send(roomMessages.fogPath(fogPath));
	}, []);

	const broadcastTemplateRemoval = useCallback(
		(ids: string[]) => {
			if (!roomChannelRef.current || !user || ids.length === 0) return;
			roomChannelRef.current.send(
				roomMessages.templateRemoval(
					user.id,
					useVTTStore.getState().activeSceneId,
					ids,
				),
			);
		},
		[user],
	);

	const handleBroadcastTemplate = useCallback(
		(template: VTTSpellTemplate | null, placed = false) => {
			if (!roomChannelRef.current || !user) return;
			roomChannelRef.current.send(
				roomMessages.template(
					user.id,
					useVTTStore.getState().activeSceneId,
					template,
					placed,
				),
			);
		},
		[user],
	);

	const handlePersistFog = useCallback(
		async (paths: VTTFogPath[]) => {
			const client = getSupabase();
			if (!client || !activeSceneId) return;

			try {
				const { error } = await client.from("vtt_fog_states").upsert(
					{
						scene_id: activeSceneId,
						revealed_paths:
							paths as unknown as import("@/lib/database.types").Json,
						updated_at: new Date().toISOString(),
					},
					{ onConflict: "scene_id" },
				);
				if (error) throw error;
			} catch (err) {
				setMutationError(
					"A alteração da névoa não foi salva. Verifique a conexão e tente novamente.",
				);
				console.warn("Falha ao persistir estado da névoa no banco:", err);
			}
		},
		[activeSceneId],
	);

	const handleClearFog = useCallback(
		(mode: "all_hidden" | "all_revealed") => {
			clearFog(mode);
			const updatedPaths = useVTTStore.getState().fogPaths;
			if (roomChannelRef.current) {
				void roomChannelRef.current.send(roomMessages.fogPaths(updatedPaths));
			}
			void handlePersistFog(updatedPaths);
			// Cobrir o mapa todo também apaga o que o grupo já tinha explorado.
			const live = useVTTStore.getState();
			const scene = live.scenes.find((item) => item.id === live.activeSceneId);
			if (mode === "all_hidden" && scene?.fogExploration) {
				void exploredSync.reset(scene.id);
			}
		},
		[clearFog, handlePersistFog],
	);

	// Focus camera on coordinate
	const handleFocusPoint = useCallback(
		(worldX: number, worldY: number) => {
			if (camera3D.current) {
				camera3D.current.center({ x: worldX, y: worldY });
				return;
			}
			const screenCenterX = window.innerWidth / 2;
			const screenCenterY = window.innerHeight / 2;
			const { scale } = useVTTStore.getState().viewport;
			setViewport({
				x: screenCenterX - worldX * scale,
				y: screenCenterY - worldY * scale,
			});
		},
		[setViewport],
	);

	// Scene Management Handlers
	// One create at a time, and each create carries its own id so a repeat of
	// the same create (network retry, retry after an error, double press) reads
	// the scene back instead of inserting a copy. See lib/vtt/scene-create.ts.
	const handleCreateScene = (sceneData: Partial<VTTScene>) =>
		sceneCreateFlightRef.current(() => createScene(sceneData));

	const createScene = async (
		sceneData: Partial<VTTScene>,
		studioWalls: VTTWall[] = [],
		studioLights: VTTLightSource[] = [],
		open = true,
		studioPlay?: StudioDraftPlay,
	) => {
		const client = getSupabase();
		if (!client || !isGM)
			throw new Error(
				"É necessário estar conectado como mestre para criar uma cena.",
			);

		const sceneId = sceneData.id ?? newSceneId();
		const insertData: Database["public"]["Tables"]["vtt_scenes"]["Insert"] = {
			id: sceneId,
			campaign_id: campaignId,
			name: sceneData.name || "Nova Cena",
			...(sceneData.folderId && { folder_id: sceneData.folderId }),
			map_image_url: sceneData.mapImageUrl || null,
			...(sceneData.studioEntryPoint && {
				studio_entry_x_ratio: sceneData.studioEntryPoint.x,
				studio_entry_y_ratio: sceneData.studioEntryPoint.y,
			}),
			...(sceneData.studioEnvironment
				? { studio_environment: sceneData.studioEnvironment }
				: {}),
			...(sceneData.studioCryptFloor && {
				studio_crypt_floor: sceneData.studioCryptFloor,
			}),
			...(sceneData.studioSurfaceEffects?.length
				? {
						studio_surface_effects: sceneData.studioSurfaceEffects.map(
							(effect) => ({
								...effect,
								points: effect.points.map(({ x, y }) => ({ x, y })),
							}),
						),
					}
				: {}),
			...(sceneData.studioWater?.length
				? { studio_water: sceneData.studioWater }
				: {}),
			...(sceneData.studioFurniture?.length
				? { studio_furniture: sceneData.studioFurniture }
				: {}),
			...(sceneData.lightLevel && { light_level: sceneData.lightLevel }),
			...(sceneData.fogEnabled !== undefined && {
				fog_enabled: sceneData.fogEnabled,
			}),
			...(sceneData.fogExploration !== undefined && {
				fog_exploration: sceneData.fogExploration,
			}),
			...(sceneData.ambiencePreset && {
				ambience_preset: sceneData.ambiencePreset,
			}),
			...(sceneData.arrivalText && { arrival_text: sceneData.arrivalText }),
			grid_type: sceneData.gridType || "square",
			grid_size: sceneData.gridSize || 70,
			grid_scale_distance: sceneData.gridScaleDistance || 1.5,
			grid_scale_unit: sceneData.gridScaleUnit || "m",
			width: sceneData.width || 4000,
			height: sceneData.height || 4000,
			is_active: sceneData.isActive ?? scenes.length === 0,
			order_index: nextOrderIndex(useVTTStore.getState().scenes),
		};

		let { data, error } = await client
			.from("vtt_scenes")
			.insert(insertData)
			.select()
			.single();
		// Banco ainda sem a frase de chegada: a cena nasce igual, só sem ela.
		if (error?.code === "PGRST204" && insertData.arrival_text) {
			const { arrival_text: _later, ...withoutPhrase } = insertData;
			({ data, error } = await client
				.from("vtt_scenes")
				.insert(withoutPhrase)
				.select()
				.single());
		}
		if (isRepeatedCreate(error)) {
			({ data, error } = await client
				.from("vtt_scenes")
				.select("*")
				.eq("campaign_id", campaignId)
				.eq("id", sceneId)
				.single());
		}

		if (error) {
			console.error("Erro ao criar cena:", error);
			throw new Error(
				"Não foi possível criar a cena. Seus dados foram mantidos; tente novamente.",
			);
		}

		if (data) {
			if (studioWalls.length) {
				const { error: wallError } = await client.from("vtt_walls").upsert(
					studioWalls.map(({ id, kind, isOpen, x1, x2, y1, y2 }) => ({
						id,
						scene_id: sceneId,
						kind: kind ?? "wall",
						is_open: isOpen === true,
						x1,
						x2,
						y1,
						y2,
					})),
					{ onConflict: "id", ignoreDuplicates: true },
				);
				if (wallError)
					throw new Error(
						"O rascunho foi salvo, mas as paredes ainda não foram gravadas. Tente novamente.",
					);
			}
			if (studioLights.length) {
				const { data: existing, error: readError } = await client
					.from("vtt_light_zones")
					.select("id")
					.eq("scene_id", sceneId);
				const retryMessage =
					"O rascunho foi salvo, mas as luzes ainda não foram gravadas. Tente novamente.";
				if (readError) throw new Error(retryMessage);
				const saved = new Set(existing?.map(({ id }) => id));
				const missing = studioLights.filter(({ id }) => !saved.has(id));
				if (missing.length) {
					const { error: lightError } = await client
						.from("vtt_light_zones")
						.upsert(
							missing.map((light) => ({
								id: light.id,
								scene_id: sceneId,
								shape: light.shape,
								level: light.level,
								geometry: geometryToJson(light) as Json,
							})),
							{ onConflict: "id", ignoreDuplicates: true },
						);
					if (lightError) throw new Error(retryMessage);
				}
			}

			if (studioPlay?.discoveries.length) {
				const { error: discoveryError } = await client
					.from("vtt_scene_discoveries")
					.upsert(
						studioPlay.discoveries.map((clue) => ({
							...clue,
							scene_id: sceneId,
						})),
						{
							onConflict: "id",
							ignoreDuplicates: true,
							defaultToNull: false,
						},
					);
				if (discoveryError)
					throw new Error(
						"A cena foi criada, mas as pistas ainda não foram gravadas. Tente novamente.",
					);
			}

			if (studioPlay?.enemies.length) {
				const retryMessage =
					"A cena foi criada, mas os inimigos ainda não foram gravados. Tente novamente.";
				const quickTokens = [];
				for (const enemy of studioPlay.enemies) {
					const { id, name, point, figure, hp } = enemy;
					const payload = {
						id,
						...buildTokenInsertPayload(
							sceneId,
							{
								name,
								figure,
								isHidden: !enemy.visible,
								x: point.x * data.width * data.map_scale,
								y: point.y * data.height * data.map_scale,
							},
							{ hp_current: hp, hp_max: hp },
						),
					};
					const sheet = studioEnemySheet(
						enemy,
						Date.parse(data.created_at ?? "") || 0,
					);
					if (!sheet) {
						quickTokens.push(payload);
						continue;
					}
					const { data: saved, error: enemyError } = await client
						.rpc("create_vtt_token_clone", {
							p_token: payload as unknown as Json,
							p_sheet: sheet as unknown as Json,
							p_retry_id: id,
						})
						.single();
					if (enemyError || saved?.id !== id) throw new Error(retryMessage);
				}
				if (quickTokens.length) {
					const { error: enemyError } = await client
						.from("vtt_tokens")
						.upsert(quickTokens, { onConflict: "id", ignoreDuplicates: true });
					if (enemyError) throw new Error(retryMessage);
				}
			}

			const newScene = mapSceneRow(data);
			addScene(newScene);
			if (open) setActiveSceneId(newScene.id);
		}
	};

	async function linkStudioScenes(
		rootId: string,
		passages: StudioDraftPassage[],
	) {
		const client = getSupabase();
		if (!client || !isGM)
			throw new Error(
				"É necessário estar conectado como mestre para ligar as cenas.",
			);
		// Supabase sends bulk rows with a shared set of columns. Older drafts
		// may omit visibility entirely and use the database default.
		const rows = passages.some(
			({ player_visible }) => player_visible !== undefined,
		)
			? passages.map((passage) => ({
					...passage,
					player_visible: passage.player_visible === true,
				}))
			: passages;
		const { error } = await client.from("vtt_scene_passages").upsert(rows, {
			onConflict: "id",
			ignoreDuplicates: true,
		});
		if (error)
			throw new Error(
				"As cenas foram criadas. Tente novamente para gravar as passagens.",
			);
		passagesLinked();
		setActiveSceneId(rootId);
	}

	// Pastas: só o mestre, como criar e excluir cena. O co-mestre vê a mesa
	// como jogador. A RLS ainda aceita editor, igual a vtt_scenes.
	const handleCreateFolder = async (input: { id: string; name: string }) => {
		const client = getSupabase();
		if (!client || !isGM) {
			throw new Error(
				"É necessário estar conectado como mestre para criar uma pasta.",
			);
		}
		const parsed = normalizeFolderName(input.name);
		if (!parsed.ok) throw new Error(parsed.reason);
		const orderIndex = nextOrderIndex(useVTTStore.getState().sceneFolders);
		let { data, error } = await client
			.from("vtt_scene_folders")
			.insert({
				id: input.id,
				campaign_id: campaignId,
				name: parsed.name,
				order_index: orderIndex,
			})
			.select()
			.single();
		if (isRepeatedCreate(error)) {
			({ data, error } = await client
				.from("vtt_scene_folders")
				.select("*")
				.eq("campaign_id", campaignId)
				.eq("id", input.id)
				.single());
		}
		if (error || !data) {
			throw new Error(
				folderSaveMessage(
					error,
					"Não foi possível criar a pasta. Tente novamente.",
				),
			);
		}
		useVTTStore.getState().upsertSceneFolder(mapFolderRow(data));
	};

	const handleRenameFolder = async (folderId: string, name: string) => {
		const client = getSupabase();
		if (!client || !isGM) {
			throw new Error(
				"É necessário estar conectado como mestre para renomear a pasta.",
			);
		}
		const parsed = normalizeFolderName(name);
		if (!parsed.ok) throw new Error(parsed.reason);
		const current = useVTTStore
			.getState()
			.sceneFolders.find((folder) => folder.id === folderId);
		pendingFolderNamesRef.current.set(folderId, parsed.name);
		if (current) {
			useVTTStore.getState().upsertSceneFolder({
				...current,
				name: parsed.name,
			});
		}
		const { data, error } = await client
			.from("vtt_scene_folders")
			.update({ name: parsed.name })
			.eq("campaign_id", campaignId)
			.eq("id", folderId)
			.select()
			.single();
		if (error || !data) {
			if (pendingFolderNamesRef.current.get(folderId) === parsed.name) {
				pendingFolderNamesRef.current.delete(folderId);
			}
			if (current) useVTTStore.getState().upsertSceneFolder(current);
			throw new Error(
				folderSaveMessage(error, "Não foi possível renomear a pasta."),
			);
		}
		useVTTStore
			.getState()
			.upsertSceneFolder(
				reconcileFolderName(mapFolderRow(data), pendingFolderNamesRef.current),
			);
	};

	const handleDeleteFolder = async (folderId: string) => {
		const client = getSupabase();
		if (!client || !isGM) {
			throw new Error(
				"É necessário estar conectado como mestre para excluir a pasta.",
			);
		}
		const { data, error } = await client
			.from("vtt_scene_folders")
			.delete()
			.eq("campaign_id", campaignId)
			.eq("id", folderId)
			.select("id");
		if (error || !data?.length) {
			throw new Error(
				folderSaveMessage(error, "Não foi possível excluir a pasta."),
			);
		}
		useVTTStore.getState().removeSceneFolder(folderId);
	};

	const handleMoveSceneToFolder = async (
		sceneId: string,
		folderId: string | null,
	) => {
		const client = getSupabase();
		if (!client || !isGM) {
			throw new Error("É necessário estar conectado como mestre.");
		}
		const state = useVTTStore.getState();
		const original = state.scenes.find((scene) => scene.id === sceneId);
		if (!original) throw new Error("Cena não encontrada.");
		const moved = moveScene(
			state.scenes,
			sceneId,
			folderId,
			state.sceneFolders,
		);
		const after = moved.find((scene) => scene.id === sceneId);
		if (!after || (after.folderId ?? null) !== folderId) {
			throw new Error("Pasta não encontrada.");
		}
		const previous = original.folderId ?? null;
		pendingSceneFoldersRef.current.set(sceneId, folderId);
		updateScene(sceneId, { folderId });
		const { data, error } = await client
			.from("vtt_scenes")
			.update({ folder_id: folderId })
			.eq("campaign_id", campaignId)
			.eq("id", sceneId)
			.select("id");
		if (error || !data?.length) {
			if (pendingSceneFoldersRef.current.get(sceneId) === folderId) {
				pendingSceneFoldersRef.current.delete(sceneId);
			}
			updateScene(sceneId, { folderId: previous });
			throw new Error(
				folderSaveMessage(error, "Não foi possível mover a cena."),
			);
		}
	};

	const handleActivateScene = async (
		sceneId: string,
		arrival?: WallPoint | null,
	) => {
		const client = getSupabase();
		if (!client || !campaignId || !isGM)
			throw new Error("É necessário estar conectado como mestre.");

		// Single-flight no cliente; a exclusão mútua fica na RPC da 0053.
		await scenePublishFlightRef.current(async () => {
			const scenes = useVTTStore.getState().scenes;
			const scene = scenes.find(({ id }) => id === sceneId);
			const confirmed = await publishScene({
				sceneId,
				arrival:
					arrival === null
						? undefined
						: (arrival ??
							(scene && (scene.studioEntryPoint ?? studioEntrance(scene)))),
				rpc: client.rpc.bind(client) as PublishSceneRpc,
				scenes,
				toast: showToast,
			});
			setScenes(confirmed);
		});
	};

	async function broadcastAreaImpact(
		sceneId: string,
		batchId: string,
		effect: AreaEffect,
	) {
		const client = getSupabase();
		if (!client) return;
		const [{ data, error }, area] = await Promise.all([
			client
				.from("vtt_save_requests")
				.select("token_id")
				.eq("scene_id", sceneId)
				.eq("batch_id", batchId)
				.gt("damage_applied", 0),
			client
				.from("vtt_save_area_footprints")
				.select("footprint")
				.eq("scene_id", sceneId)
				.eq("batch_id", batchId)
				.maybeSingle(),
		]);
		const board = useVTTStore.getState();
		if (
			error ||
			!data?.length ||
			!board.isGM ||
			board.activeSceneId !== sceneId
		)
			return;

		const hitIds = new Set(data.map(({ token_id }) => token_id));
		const targets = board.tokens.filter(
			(token) => token.sceneId === sceneId && hitIds.has(token.id),
		);
		if (!targets.length) return;
		const footprint = readAreaFootprint(area.data?.footprint);
		const local = {
			id: batchId,
			effect,
			sceneId,
			tokenIds: targets.map(({ id }) => id),
			...(footprint && { footprint }),
		};
		board.showAreaImpact(local);

		const publicIds = targets
			.filter((token) => !token.isHidden && token.layer !== "gm")
			.map(({ id }) => id);
		if (publicIds.length)
			roomChannelRef.current?.send(
				roomMessages.areaImpact({ ...local, tokenIds: publicIds }),
			);
	}

	const handleFollowPassage = async (
		sceneId: string,
		arrival?: { x: number; y: number },
		tokenIds?: readonly string[],
	) => {
		const sourceId = useVTTStore.getState().activeSceneId;
		if (!sourceId) return;

		if (tokenIds?.length) {
			if (tokenIds.length > MAX_PASSAGE_PARTY)
				throw new Error(
					`Selecione até ${MAX_PASSAGE_PARTY} tokens por passagem.`,
				);
			const client = getSupabase();
			if (!client || !campaignId || !isGM)
				throw new Error("É necessário estar conectado como mestre.");
			if (!arrival) throw new Error("Marque onde os tokens devem chegar.");
			let transported = false;
			await scenePublishFlightRef.current(async () => {
				const before = useVTTStore.getState();
				const destination = before.scenes.find((scene) => scene.id === sceneId);
				if (!destination)
					throw new Error("A cena de destino não está disponível.");

				const { occupants, walls } = await loadPassageLayout(sceneId);

				const current = useVTTStore.getState();
				const selected = new Set(tokenIds);
				const members = current.tokens.filter(
					(token) =>
						selected.has(token.id) &&
						token.sceneId === sourceId &&
						token.layer === "token" &&
						!token.isHidden &&
						!token.isLocked,
				);
				if (
					current.activeSceneId !== sourceId ||
					members.length !== tokenIds.length
				)
					throw new Error(
						"A seleção de tokens mudou. Selecione o grupo novamente.",
					);

				const positions = planPassageFormation(
					destination,
					arrival,
					members,
					occupants,
					walls,
				);
				if (!positions)
					throw new Error(
						"Não há espaço para o grupo perto da entrada. Marque outro ponto de chegada.",
					);

				const { error } = await client.rpc("vtt_publish_passage_party", {
					p_source_id: sourceId,
					p_scene_id: sceneId,
					p_arrival_x: arrival.x,
					p_arrival_y: arrival.y,
					p_positions: positions,
				});
				if (error) {
					const known = ["22023", "23514", "40001", "42501"].includes(
						error.code,
					);
					throw new Error(
						known
							? error.message
							: "Não foi possível levar os tokens pela passagem.",
					);
				}
				setScenes(
					useVTTStore.getState().scenes.map((scene) => ({
						...scene,
						isActive: scene.id === sceneId,
						publicationArrival: scene.id === sceneId ? arrival : undefined,
					})),
				);
				transported = true;
			});
			if (!transported)
				throw new Error(
					"Outra troca de cena estava em andamento. Abra a passagem novamente.",
				);
		} else {
			await handleActivateScene(sceneId, arrival ?? null);
		}

		const state = useVTTStore.getState();
		if (state.activeSceneId !== sourceId) return;
		setPlayerPreviewSceneId(null);
		state.followPublishedPassage(campaignId, sourceId, sceneId, arrival);
	};

	// Bug 06: the GM deletes a scene after confirming in the scene bar. RLS
	// ("GM can delete scenes") allows it; tokens and fog go with it (on delete
	// cascade). A delete that matched no row (e.g. refused by RLS) is an error.
	const handleDeleteScene = async (sceneId: string) => {
		if (!sceneSession.canDelete(sceneId))
			throw new Error(
				"Salve ou reconcilie os ajustes antes de excluir a cena.",
			);
		const client = getSupabase();
		if (!client || !campaignId || !isGM)
			throw new Error("É necessário estar conectado como mestre.");
		const { data, error } = await client
			.from("vtt_scenes")
			.delete()
			.eq("campaign_id", campaignId)
			.eq("id", sceneId)
			.select("id");
		if (error || !data?.length)
			throw new Error(
				"Não foi possível excluir a cena. Ela foi mantida na mesa.",
			);
		useVTTStore.getState().removeScene(sceneId);
	};

	const handleUpdateSceneSettings = (
		patch: VTTSceneSettingsPatch,
	): Promise<boolean> => {
		return activeSceneId
			? sceneSession.update(activeSceneId, patch)
			: Promise.resolve(false);
	};
	const handleScaleMap = (nextScale: number): Promise<boolean> =>
		activeSceneId
			? sceneSession.resize(activeSceneId, nextScale)
			: Promise.resolve(false);

	const handleUpdateScene = async (
		sceneId: string,
		updates: Partial<VTTScene>,
	) => {
		if (updates.isActive !== undefined) {
			showToast("error", {
				title: "Use Exibir aos jogadores para publicar a cena",
				description:
					"A edição genérica não altera a cena em jogo. A publicação acontece em uma única operação no servidor.",
			});
			throw new Error(
				"Use a publicação atômica: clique em Exibir aos jogadores.",
			);
		}
		if (!isGM || !campaignId) return false;
		const supervised = scenePatchFromDb(scenePatchToDb(updates));
		const metadata: Database["public"]["Tables"]["vtt_scenes"]["Update"] = {};
		if (updates.name !== undefined) metadata.name = updates.name;
		if (updates.ambiencePreset !== undefined)
			metadata.ambience_preset = updates.ambiencePreset;
		if (updates.combatAmbiencePreset !== undefined)
			metadata.combat_ambience_preset = updates.combatAmbiencePreset;
		if (updates.arrivalText !== undefined)
			metadata.arrival_text = updates.arrivalText;
		if (updates.mapImageUrl !== undefined)
			metadata.map_image_url = updates.mapImageUrl;
		if (updates.width !== undefined) metadata.width = updates.width;
		if (updates.height !== undefined) metadata.height = updates.height;
		if (
			Object.keys(supervised).length &&
			!(await sceneSession.update(sceneId, supervised))
		)
			return false;
		if (!Object.keys(metadata).length) return true;
		const client = getSupabase();
		if (!client) return false;
		const { data, error } = await client
			.from("vtt_scenes")
			.update(metadata)
			.eq("id", sceneId)
			.eq("campaign_id", campaignId)
			.select("id");
		if (error?.code === "PGRST204")
			throw new Error(
				"A frase de chegada depende de uma atualização do banco que ainda não foi feita. Apague a frase para salvar o resto.",
			);
		if (error || !data?.length)
			throw new Error("Não foi possível salvar a cena.");
		if (!sceneSession.isLive()) return false;
		const original = useVTTStore
			.getState()
			.scenes.find(({ id }) => id === sceneId);
		const changedMap =
			(updates.mapImageUrl !== undefined &&
				updates.mapImageUrl !== original?.mapImageUrl) ||
			(updates.width !== undefined && updates.width !== original?.width) ||
			(updates.height !== undefined && updates.height !== original?.height);
		updateScene(
			sceneId,
			changedMap
				? {
						...updates,
						studioEnvironment: null,
						studioCryptFloor: undefined,
						studioFurniture: undefined,
						studioWater: undefined,
						studioSurfaceEffects: undefined,
						publicationArrival: undefined,
						studioEntryPoint: undefined,
					}
				: updates,
		);
		return true;
	};

	// Fatia 1: map dropped in the table library. The scene keeps its old map
	// unless the database accepted the new one.
	const handleSetSceneMap = async (sceneId: string, map: VTTMapImage) => {
		const client = getSupabase();
		if (!client || !campaignId || !isGM)
			throw new Error(
				"É necessário estar conectado como mestre para trocar o mapa.",
			);
		const { data, error } = await client
			.from("vtt_scenes")
			.update({
				map_image_url: map.url,
				width: map.width,
				height: map.height,
			})
			.eq("campaign_id", campaignId)
			.eq("id", sceneId)
			.select("id");
		if (error || !data?.length)
			throw new Error(
				"Não foi possível aplicar o mapa. A cena foi mantida como estava.",
			);
		updateScene(sceneId, {
			mapImageUrl: map.url,
			studioEnvironment: null,
			studioCryptFloor: undefined,
			studioFurniture: undefined,
			studioWater: undefined,
			studioSurfaceEffects: undefined,
			publicationArrival: undefined,
			studioEntryPoint: undefined,
			width: map.width,
			height: map.height,
		});
	};

	const canEditToken = (tokenId: string) => {
		const token = useVTTStore.getState().tokens.find((t) => t.id === tokenId);
		return (
			token &&
			token.sceneId === activeSceneId &&
			canControlVTTToken(token, user?.id, canManageTokens, characterOwners)
		);
	};

	// Token Management Handlers
	const placeToken = async (
		tokenData: Partial<VTTToken>,
		landing?: readonly WallPoint[],
	): Promise<string | null> => {
		const sessionGeneration = sessionGenerationRef.current;
		// Jogador: só pela RPC da 0081 (cena publicada, ficha/NPC que ele lê;
		// nome e imagem saem do servidor).
		const playerScene = scenes.find((s) => s.id === activeSceneId);
		if (
			!canManageTokens &&
			canPlaceTokenAsPlayer(playerScene, activeCampaign?.myRole)
		) {
			const client = getSupabase();
			if (!client || !activeSceneId) throw new Error(TOKEN_PLACE_FAILED);
			const row = await placeTokenViaRpc(
				(args) => client.rpc("vtt_place_token", args),
				playerPlaceArgs(activeSceneId, tokenData, landing),
			);
			if (sessionGenerationRef.current !== sessionGeneration) return null;
			addToken(mapTokenRow(row));
			return row.id;
		}
		const { client, sceneId } = requirePlaceContext({
			client: getSupabase(),
			sceneId: activeSceneId,
			canManage: canManageTokens,
		});

		const sheetCharacter = tokenData.characterId
			? readCampaignCharacters().find(
					(character) => character.id === tokenData.characterId,
				)
			: undefined;
		const hpColumns = tokenHpInsert({
			characterId: tokenData.characterId,
			sheetOwnsHp: characterSheetOwnsHp(sheetCharacter),
			hpCurrent: tokenData.hpCurrent,
			hpMax: tokenData.hpMax,
		});
		const insertPayload = buildTokenInsertPayload(
			sceneId,
			tokenData,
			hpColumns,
		);

		const data = await insertVttToken(
			(payload) => client.from("vtt_tokens").insert(payload).select().single(),
			insertPayload,
		);

		if (sessionGenerationRef.current !== sessionGeneration) return null;
		addToken(mapTokenRow(data));
		return data.id;
	};

	const handleSpawnToken = async (
		tokenData: Partial<VTTToken>,
		landing?: readonly WallPoint[],
	) => {
		await placeToken(tokenData, landing);
	};

	const [pasteChoice, setPasteChoice] = useState<{
		sceneId: string;
		count: number;
	} | null>(null);
	const resolvePasteChoice = useRef<
		((choice: TokenPasteMode | null) => void) | null
	>(null);
	const closePasteChoice = (mode: TokenPasteMode | null) => {
		const resolve = resolvePasteChoice.current;
		resolvePasteChoice.current = null;
		setPasteChoice(null);
		resolve?.(mode);
	};

	useEffect(
		() => (activeSceneId ? subscribeSpells(activeSceneId) : undefined),
		[activeSceneId],
	);

	useEffect(() => {
		if (!activeSceneId || !canManageTokens) return;
		const closeSheets = subscribeTokenSheets(activeSceneId);
		return () => {
			closeSheets();
			const resolve = resolvePasteChoice.current;
			resolvePasteChoice.current = null;
			setPasteChoice(null);
			setDeleteSelection(null);
			resolve?.(null);
		};
	}, [activeSceneId, canManageTokens]);

	const handlePasteTokens = async (
		spawns: readonly PastedToken[],
	): Promise<boolean> => {
		if (!activeSceneId || !canManageTokens) return false;
		const sceneId = activeSceneId;
		const generation = sessionGenerationRef.current;
		const current = () =>
			sessionGenerationRef.current === generation &&
			useVTTStore.getState().activeSceneId === sceneId;
		const linked = spawns.filter((spawn) => spawn.characterId).length;
		const mode = linked
			? await new Promise<TokenPasteMode | null>((resolve) => {
					resolvePasteChoice.current = resolve;
					setPasteChoice({ sceneId, count: linked });
				})
			: "independent";
		if (!mode || !current()) return false;

		const ids: string[] = [];
		setMutationError(null);
		try {
			for (const spawn of prepareTokenPaste(spawns, mode)) {
				if (!current()) return false;
				if (!spawn.sheet) {
					const id = await placeToken(spawn);
					if (id) ids.push(id);
					continue;
				}
				const client = getSupabase();
				if (!client) throw new Error("Sem conexão para clonar o token.");
				const payload = buildTokenInsertPayload(sceneId, spawn, {
					hp_current: spawn.hpCurrent,
					hp_max: spawn.hpMax,
				});
				const { data, error } = await client
					.rpc("create_vtt_token_clone", {
						p_token: payload as unknown as Json,
						p_sheet: spawn.sheet as unknown as Json,
					})
					.single();
				if (error || !data)
					throw new Error("Não foi possível criar a ficha independente.");
				if (current()) {
					addToken(mapTokenRow(data));
					acceptTokenSheet({
						token_id: data.id,
						scene_id: sceneId,
						data: spawn.sheet as unknown as Json,
						updated_at: data.updated_at ?? "",
					});
					ids.push(data.id);
				}
			}
		} catch (error) {
			if (current())
				setMutationError(
					error instanceof Error
						? error.message
						: "Não foi possível clonar os tokens.",
				);
		} finally {
			if (current() && ids.length > 0)
				useVTTStore.getState().setSelectedTokenIds(ids);
		}
		return ids.length > 0 && current();
	};

	const writeTokenUpdates = async (
		tokenId: string,
		updates: Partial<VTTToken>,
		options?: TokenWriteOptions,
	): Promise<boolean> => {
		// A fila pode liberar o próximo movimento depois da troca de acesso.
		if (!sceneSession.isLive()) return false;
		// `quiet`: quem chamou (o painel de PV) mostra o próprio erro com
		// “Tentar de novo”; o banner da mesa não repete nem é limpo por ele.
		const quiet = options?.quiet === true;
		if (!canEditToken(tokenId)) {
			if (!quiet) setMutationError("Você não controla este token.");
			return false;
		}
		if (!quiet) setMutationError(null);
		const sessionGeneration = sessionGenerationRef.current;
		const mutationId = (tokenMutationRef.current.get(tokenId) || 0) + 1;
		tokenMutationRef.current.set(tokenId, mutationId);

		const client = getSupabase();
		if (!client || !activeSceneId) return false;

		let pendingUpdates = updates;
		const touchesHp =
			updates.hpCurrent !== undefined || updates.hpMax !== undefined;
		if (touchesHp) {
			const token = useVTTStore.getState().tokens.find((t) => t.id === tokenId);
			const character =
				token?.characterId && !token.hasIndependentSheet
					? readCampaignCharacters().find(
							(item) => item.id === token.characterId,
						)
					: undefined;
			if (token?.characterId && character && characterSheetOwnsHp(character)) {
				const current =
					updates.hpCurrent ??
					selectSheetHealth({ characters: [character] }, character.id) ??
					0;
				const saved = await saveLinkedCharacterHp({
					characterId: character.id,
					current,
					max: typeof updates.hpMax === "number" ? updates.hpMax : undefined,
					canEditMax: canManageTokens,
					quiet,
				});
				const rest = { ...updates };
				delete rest.hpCurrent;
				delete rest.hpMax;
				if (Object.keys(rest).length === 0) return saved;
				if (sessionGenerationRef.current !== sessionGeneration) return false;
				pendingUpdates = rest;
			}
		}

		const dbUpdates: Database["public"]["Tables"]["vtt_tokens"]["Update"] = {};
		if (pendingUpdates.x !== undefined) dbUpdates.x = pendingUpdates.x;
		if (pendingUpdates.y !== undefined) dbUpdates.y = pendingUpdates.y;
		if (pendingUpdates.figure !== undefined)
			dbUpdates.miniature_style = pendingUpdates.figure;
		if (pendingUpdates.sizeCells !== undefined)
			dbUpdates.size_cells = pendingUpdates.sizeCells;
		if (pendingUpdates.rotation !== undefined)
			dbUpdates.rotation = pendingUpdates.rotation;
		if (pendingUpdates.hpCurrent !== undefined)
			dbUpdates.hp_current = pendingUpdates.hpCurrent;
		if (pendingUpdates.hpMax !== undefined)
			dbUpdates.hp_max = pendingUpdates.hpMax;
		if (pendingUpdates.tempHp !== undefined)
			dbUpdates.temp_hp = pendingUpdates.tempHp;
		if (pendingUpdates.elevation !== undefined)
			dbUpdates.elevation = pendingUpdates.elevation;
		if (pendingUpdates.conditions !== undefined)
			dbUpdates.conditions = pendingUpdates.conditions as unknown as Json;
		if (pendingUpdates.auras !== undefined)
			dbUpdates.auras = pendingUpdates.auras as unknown as Json;
		if (pendingUpdates.isLocked !== undefined)
			dbUpdates.is_locked = pendingUpdates.isLocked;
		if (pendingUpdates.isHidden !== undefined)
			dbUpdates.is_hidden = pendingUpdates.isHidden;
		if (pendingUpdates.layer !== undefined)
			dbUpdates.layer = pendingUpdates.layer;

		try {
			let { data, error } = await client
				.from("vtt_tokens")
				.update(dbUpdates)
				.eq("id", tokenId)
				.eq("scene_id", activeSceneId)
				.select("id")
				.single();
			if (
				error &&
				(error.code === "42703" || error.message?.includes("temp_hp"))
			) {
				const fallbackUpdates = { ...dbUpdates };
				delete fallbackUpdates.temp_hp;
				if (Object.keys(fallbackUpdates).length > 0) {
					const retry = await client
						.from("vtt_tokens")
						.update(fallbackUpdates)
						.eq("id", tokenId)
						.eq("scene_id", activeSceneId)
						.select("id")
						.single();
					data = retry.data;
					error = retry.error;
				} else {
					error = null;
					data = { id: tokenId } as { id: string };
				}
			}
			if (error || !data) throw error || new Error("Token não atualizado");
			if (
				canManageTokens &&
				(dbUpdates.is_hidden !== undefined || dbUpdates.layer !== undefined) &&
				sessionGenerationRef.current === sessionGeneration &&
				useVTTStore.getState().activeSceneId === activeSceneId
			) {
				// Players no longer qualify for the row event when a token is hidden.
				// Send no token data: receivers re-read only what their role can see.
				roomChannelRef.current?.send(roomMessages.tokenVisibilityChanged());
			}

			if (
				sessionGenerationRef.current === sessionGeneration &&
				tokenMutationRef.current.get(tokenId) === mutationId &&
				useVTTStore.getState().activeSceneId === activeSceneId
			) {
				// A completed write must not rewind a newer pointer gesture, nor a
				// newer step still waiting in the move queue (a seta já andou mais).
				const acceptedUpdates = { ...pendingUpdates };
				if (
					isTokenDragged(useVTTStore.getState(), tokenId) ||
					tokenMoveQueueRef.current?.hasPending(tokenId)
				) {
					delete acceptedUpdates.x;
					delete acceptedUpdates.y;
					delete acceptedUpdates.rotation;
				}
				// A mesa já tem o que foi gravado (o passo é aplicado antes): só mexe
				// na store se algo realmente difere (evita um render por gravação).
				const current = useVTTStore
					.getState()
					.tokens.find((token) => token.id === tokenId);
				// Posição aceita aqui (ex.: "devolver" do histórico) também larga o alvo
				// de interpolação velho: o eco do próprio passo não o corrige mais.
				const placesToken =
					acceptedUpdates.x !== undefined || acceptedUpdates.y !== undefined;
				const staleTarget =
					placesToken &&
					(current?.targetX !== undefined || current?.targetY !== undefined);
				const differs =
					staleTarget ||
					Object.entries(acceptedUpdates).some(
						([key, value]) =>
							value !== undefined && current?.[key as keyof VTTToken] !== value,
					);
				if (differs) {
					updateToken(
						tokenId,
						placesToken
							? { ...acceptedUpdates, targetX: undefined, targetY: undefined }
							: acceptedUpdates,
					);
				}
			}
			return true;
		} catch (error) {
			if (
				sessionGenerationRef.current !== sessionGeneration ||
				tokenMutationRef.current.get(tokenId) !== mutationId ||
				useVTTStore.getState().activeSceneId !== activeSceneId
			)
				// Uma gravação mais nova já manda neste token: nada a reverter aqui.
				return true;
			// Status tem toast próprio no menu (com reversão): sem o aviso do
			// rodapé para não avisar duas vezes.
			const onlyConditions = Object.keys(pendingUpdates).every(
				(k) => k === "conditions",
			);
			if (isMoveOnlyUpdate(pendingUpdates) && isNetworkError(error))
				useTableConnection.getState().markMoveUndone();
			else if (!onlyConditions && !quiet)
				setMutationError(
					"Não foi possível salvar o token. Restaurando os dados do servidor.",
				);
			if (activeSceneId) {
				if (isMoveOnlyUpdate(pendingUpdates))
					await fetchTokens(activeSceneId, true, tokenId);
				else await fetchTokens(activeSceneId);
			}
			return false;
		}
	};

	writeTokenUpdatesRef.current = writeTokenUpdates;
	// Posição/direção passam pela fila (serializa e funde os passos rápidos); o
	// resto (HP, status, tamanho...) grava direto, como sempre.
	const handleUpdateToken = (
		tokenId: string,
		updates: Partial<VTTToken>,
		options?: TokenWriteOptions,
	): Promise<boolean> => {
		const queue = tokenMoveQueueRef.current;
		if (queue && isMoveOnlyUpdate(updates)) {
			// O estado completo que a mesa terá (posição E direção): só um eco com
			// esse estado inteiro é "meu"; mudança de outro usuário nunca bate.
			const token = useVTTStore
				.getState()
				.tokens.find((item) => item.id === tokenId);
			const expected = token
				? {
						x: updates.x ?? token.x,
						y: updates.y ?? token.y,
						rotation: updates.rotation ?? token.rotation,
					}
				: undefined;
			return queue.enqueue(tokenId, updates, expected);
		}
		return writeTokenUpdates(tokenId, updates, options);
	};

	const handleDeleteToken = async (tokenId: string): Promise<boolean> => {
		const sessionGeneration = sessionGenerationRef.current;
		if (!activeSceneId || !canEditToken(tokenId)) {
			setMutationError("Você não controla este token.");
			return false;
		}
		const client = getSupabase();
		if (!client) {
			setMutationError("Sem conexão para remover o token.");
			return false;
		}
		setMutationError(null);
		try {
			const { data, error } = await client
				.from("vtt_tokens")
				.delete()
				.eq("id", tokenId)
				.eq("scene_id", activeSceneId)
				.select("id");
			if (error || !data?.length)
				throw error || new Error("Token não removido");
			if (
				sessionGenerationRef.current === sessionGeneration &&
				useVTTStore.getState().activeSceneId === activeSceneId
			)
				removeToken(tokenId);
			return true;
		} catch {
			if (sessionGenerationRef.current !== sessionGeneration) return true;
			setMutationError(
				"Não foi possível remover o token. Ele foi mantido na mesa.",
			);
			return false;
		}
	};

	const [deleteSelection, setDeleteSelection] = useState<{
		sceneId: string;
		tokens: TokenRemovalTarget[];
	} | null>(null);
	const [deletingSelection, setDeletingSelection] = useState(false);
	const requestDeleteTokens = () => {
		const state = useVTTStore.getState();
		if (!canManageTokens || !state.activeSceneId) return;
		const ids = new Set(state.selectedTokenIds);
		const selected = state.tokens.filter(
			(token) => token.sceneId === state.activeSceneId && ids.has(token.id),
		);
		if (selected.length)
			setDeleteSelection({
				sceneId: state.activeSceneId,
				tokens: selected.map(tokenRemovalTarget),
			});
	};
	const confirmDeleteTokens = async () => {
		const client = getSupabase();
		const state = useVTTStore.getState();
		if (
			!deleteSelection ||
			!canManageTokens ||
			deletingSelection ||
			state.activeSceneId !== deleteSelection.sceneId
		)
			return;
		if (!client) {
			setMutationError("Sem conexão para excluir os tokens selecionados.");
			setDeleteSelection(null);
			return;
		}
		const { sceneId, tokens: targets } = deleteSelection;
		const selected = new Set(state.selectedTokenIds);
		const live = new Map(state.tokens.map((token) => [token.id, token]));
		if (
			selected.size !== targets.length ||
			targets.some(
				(target) =>
					!selected.has(target.id) ||
					!matchesRemovalTarget(target, live.get(target.id)),
			)
		) {
			setDeleteSelection(null);
			setMutationError("A seleção mudou. Confira os tokens antes de excluir.");
			return;
		}
		const ids = targets.map((token) => token.id);
		const generation = sessionGenerationRef.current;
		const stillHere = () =>
			sessionGenerationRef.current === generation &&
			useVTTStore.getState().activeSceneId === sceneId;
		setDeletingSelection(true);
		setMutationError(null);
		try {
			const { data, error } = await client
				.from("vtt_tokens")
				.delete()
				.eq("scene_id", sceneId)
				.in("id", ids)
				.select("id");
			if (!stillHere()) return;
			for (const row of data ?? []) removeToken(row.id);
			if (
				error ||
				ids.some((id) =>
					useVTTStore.getState().tokens.some((token) => token.id === id),
				)
			)
				setMutationError(
					"Não foi possível excluir todos os tokens selecionados.",
				);
		} catch {
			if (stillHere())
				setMutationError("Não foi possível excluir os tokens selecionados.");
		} finally {
			setDeletingSelection(false);
			setDeleteSelection((current) =>
				current === deleteSelection ? null : current,
			);
		}
	};

	// Aviso da mesa (gravação, cenas, permissões). No celular a ficha é um sheet
	// modal: o aviso vai para dentro dela (alcançável e fechável) em vez de
	// ficar por baixo/por cima do sheet. Derivado no render, sem efeito.
	// Sem rede, a faixa do topo já explica: a leitura que falhou volta sozinha.
	const connectionLost = useTableConnection((s) => s.lost);
	const shownSceneError = connectionLost ? null : sceneDataError;
	const tableAlertBody =
		mutationError || shownSceneError || ownershipError ? (
			<>
				<p className="min-w-40 flex-1 text-sm">
					{mutationError || shownSceneError || ownershipError}
				</p>
				{ownershipError && (
					<Button
						size="touch"
						disabled={ownershipLoading}
						onClick={() => void fetchCharacterOwners()}
					>
						Recarregar permissões
					</Button>
				)}
				{shownSceneError && (
					<Button
						size="touch"
						onClick={() => activeSceneId && void fetchTokens(activeSceneId)}
					>
						Tentar novamente
					</Button>
				)}
				{(mutationError || shownSceneError) && (
					<Button
						aria-label="Fechar aviso da mesa"
						variant="ghost"
						size="touch"
						onClick={() => {
							setMutationError(null);
							setSceneDataError(null);
						}}
					>
						Fechar
					</Button>
				)}
			</>
		) : null;
	const mobileSheetOpen = isMobile && Boolean(sheetOpenId);

	const currentActiveScene =
		scenes.find((s) => s.id === activeSceneId && s.campaignId === campaignId) ||
		null;
	const waitingForFog =
		!isGM && currentActiveScene?.fogEnabled && fogLoadStatus !== "ready";
	const canUse3D =
		currentActiveScene && canViewCampaign3D(currentActiveScene, isGM);
	const canEditLightsIn3D =
		isGM &&
		activeTableTool === "light" &&
		(lightDrawShape === "select" || isLightSourceMode(lightDrawShape));
	const show3D =
		canUse3D &&
		Boolean(view3D) &&
		(activeTableTool === "select" ||
			activeTableTool === "pan" ||
			activeTableTool === "template" ||
			activeTableTool === "ping" ||
			activeTableTool === "ruler" ||
			canEditLightsIn3D);
	const arrival = isGM
		? (passageArrival ?? currentActiveScene?.studioEntryPoint)
		: currentActiveScene &&
			(currentActiveScene.publicationArrival ??
				(currentActiveScene.studioEntryPoint
					? undefined
					: studioEntrance(currentActiveScene)));
	const arrivalX =
		arrival && currentActiveScene
			? arrival.x * currentActiveScene.width * currentActiveScene.mapScale
			: undefined;
	const arrivalY =
		arrival && currentActiveScene
			? arrival.y * currentActiveScene.height * currentActiveScene.mapScale
			: undefined;
	const frameId = currentActiveScene?.id;
	const frameWidth = currentActiveScene?.width;
	const frameHeight = currentActiveScene?.height;
	const frameScale = currentActiveScene?.mapScale;
	const hasMapImage = Boolean(currentActiveScene?.mapImageUrl);
	const arrivalKey = arrival ? `${arrival.x},${arrival.y}` : null;
	// Névoa pintada, sem exploração: uma peça do grupo debaixo dela não pode
	// puxar a câmera do jogador. Enquanto a névoa carrega, tudo conta como coberto.
	const openingFogPaths = useVTTStore((s) =>
		!isGM &&
		currentActiveScene?.fogEnabled &&
		!currentActiveScene.fogExploration
			? s.fogPaths
			: null,
	);
	const openingCovered = useMemo(
		() =>
			openingFogPaths ? studioPaintedFogCoverage(openingFogPaths) : undefined,
		[openingFogPaths],
	);
	const opening =
		currentActiveScene &&
		tokensLoadedFor === currentActiveScene.id &&
		!(isGM && passageArrival)
			? planOpeningFocus({
					tokens,
					sceneId: currentActiveScene.id,
					userId: user?.id,
					characterOwners,
					canManage: canManageTokens,
					covered: waitingForFog ? () => true : openingCovered,
				})
			: null;
	const openingRef = useRef(opening);
	openingRef.current = opening;
	const openingRank = opening?.rank ?? 0;
	// A vista 3D recebe um ponto só e fica nele: seguir a peça a cada passo
	// reenquadraria a câmera. Muda com a cena, a chegada ou uma peça mais próxima.
	const boardFocus = useRef<{
		key: string;
		rank: number;
		point: WallPoint | undefined;
	} | null>(null);
	const boardKey = `${frameId}|${arrivalKey}`;
	const heldFocus = boardFocus.current;
	if (
		!show3D ||
		heldFocus?.key !== boardKey ||
		(openingRank > heldFocus.rank && (!canManageTokens || heldFocus.rank < 0))
	)
		boardFocus.current = {
			key: boardKey,
			// -1: as peças ainda não chegaram, então a primeira leitura pode corrigir.
			rank: tokensLoadedFor === frameId ? openingRank : -1,
			point:
				opening?.point ??
				(arrivalX !== undefined && arrivalY !== undefined
					? { x: arrivalX, y: arrivalY }
					: undefined),
		};
	const tokensReady = tokensLoadedFor === frameId;
	const frameCell = currentActiveScene?.gridSize;
	const planFrame = useRef<{
		id: string;
		arrival: string | null;
		rank: number;
		screen: ReturnType<typeof readPullScreen>;
		insets: ReturnType<typeof readPlanInsets>;
		/** O último enquadramento automático: enquanto vale, ninguém mexeu. */
		view: { x: number; y: number; scale: number };
	} | null>(null);
	useLayoutEffect(() => {
		if (!frameId) {
			planFrame.current = null;
			return;
		}
		if (show3D) return;

		const map =
			hasMapImage && frameWidth && frameHeight && frameScale
				? { width: frameWidth, height: frameHeight, mapScale: frameScale }
				: null;
		function reframe() {
			if (!frameId) return;
			const screen = readPullScreen();
			if (!(screen.width > 0 && screen.height > 0)) return;
			const insets = readPlanInsets();
			const previous = planFrame.current;
			const focus = openingRef.current;
			const state = useVTTStore.getState();
			const sameArrival =
				previous?.id === frameId &&
				(!arrivalKey || previous.arrival === arrivalKey);
			// O jogador ainda é levado à própria peça quando ela entra depois. Quem
			// conduz só é levado na abertura, para não perder o que está olhando.
			const nearer =
				sameArrival &&
				focus !== null &&
				openingRank > previous.rank &&
				(!canManageTokens || previous.rank < 0);
			const opens = nearer || previous?.id !== frameId ? focus : null;
			const arrivalPoint =
				arrivalX !== undefined && arrivalY !== undefined
					? { x: arrivalX, y: arrivalY }
					: null;
			const frame = (view: { x: number; y: number; scale: number }) => {
				planFrame.current = {
					id: frameId,
					arrival: arrivalKey,
					screen,
					insets,
					view,
					rank: Math.max(
						sameArrival ? previous.rank : -1,
						tokensReady ? openingRank : -1,
					),
				};
			};
			const automatic = () =>
				// Uma chegada nova na mesma cena é uma passagem: as peças ainda estão
				// a caminho, e vale o ponto para onde o grupo vai.
				planOpeningViewport({
					map,
					cell: frameCell ?? 70,
					screen,
					insets,
					focus: (sameArrival ? focus : opens)?.point ?? arrivalPoint,
					pieces:
						canManageTokens && (sameArrival ? focus : opens)
							? state.tokens.filter(
									(token) => token.sceneId === frameId && token.layer !== "map",
								)
							: [],
				}) ?? { x: VTT_TOOLBAR_INSET_PX, y: 132, scale: 1 };

			if (sameArrival) {
				const untouched = sameViewport(state.viewport, previous.view);
				if (untouched) {
					// Ninguém mexeu: a abertura se refaz com a tela, as barras e as
					// peças de agora. Sem nada disso novo, o resultado é o mesmo.
					const next = automatic();
					const moved =
						nearer ||
						previous.screen.width !== screen.width ||
						previous.screen.height !== screen.height ||
						!sameInsets(previous.insets, insets);
					frame(moved ? next : previous.view);
					if (moved && !sameViewport(next, state.viewport)) {
						const sameScreen =
							previous.screen.width === screen.width &&
							previous.screen.height === screen.height;
						if (sameScreen && (!nearer || previous.rank >= 0))
							glidePlanCamera(next);
						else state.setViewport(next);
					}
					return;
				}
				frame(previous.view);
				// O zoom que a pessoa escolheu fica; a câmera só vai até a peça dela.
				if (nearer) {
					if (
						!canManageTokens &&
						viewportKeeping(
							focus.point,
							state.viewport,
							screen,
							insets ?? { top: 0, right: 0, bottom: 0, left: 0 },
							0,
						)
					)
						glidePlanCamera(
							viewportCenteredOn(
								focus.point,
								state.viewport.scale,
								screen,
								insets,
							),
						);
					return;
				}
				const resized = resizePlanViewport(state.viewport, previous, {
					screen,
					insets,
				});
				if (resized) state.setViewport(resized);
				return;
			}
			if (cameraAnimationRef.current !== null) {
				cancelAnimationFrame(cameraAnimationRef.current);
				cameraAnimationRef.current = null;
			}
			const next = automatic();
			frame(next);
			const kept =
				previous?.id === frameId
					? undefined
					: keptPlanView(frameId, arrivalKey);
			state.setViewport(
				kept
					? (resizePlanViewport(kept.view, kept, { screen, insets }) ??
							kept.view)
					: next,
			);
		}

		reframe();
		// A faixa do personagem e os botões entram depois do mapa.
		const settled = window.setTimeout(reframe, 600);
		window.addEventListener("resize", reframe);
		return () => {
			window.clearTimeout(settled);
			window.removeEventListener("resize", reframe);
			const framed = planFrame.current;
			const { viewport } = useVTTStore.getState();
			if (framed)
				keepPlanView(
					framed.id,
					sameViewport(viewport, framed.view)
						? null
						: { ...framed, view: viewport },
				);
		};
	}, [
		frameId,
		frameCell,
		frameWidth,
		frameHeight,
		frameScale,
		hasMapImage,
		arrivalKey,
		arrivalX,
		arrivalY,
		show3D,
		openingRank,
		tokensReady,
		canManageTokens,
	]);

	const previewPlayer = Boolean(
		show3D && isGM && playerPreviewSceneId === currentActiveScene?.id,
	);
	const canImmerse =
		show3D &&
		!previewPlayer &&
		currentActiveScene.isActive &&
		activeTableTool === "select" &&
		!waitingForFog &&
		!loadError;
	const immersive = Boolean(
		canImmerse && immersiveScene === currentActiveScene?.id,
	);
	// A escolha pertence à visita atual. Atalhos de edição devolvem a interface.
	if (immersiveScene && !immersive) setImmersiveScene(null);
	const activeTokenForMenu =
		(!previewPlayer &&
			tokens.find(
				(t) =>
					t.id === activeTokenIdForMenu &&
					(!show3D ||
						(activeTableTool === "select" &&
							t.sceneId === currentActiveScene.id &&
							(isGM || (!t.isHidden && t.layer !== "gm")))) &&
					canControlVTTToken(t, user?.id, canManageTokens, characterOwners),
			)) ||
		null;

	const gmTools = (
		<VTTGMTableBar
			scene={currentActiveScene}
			onClearTemplates={broadcastTemplateRemoval}
			view3D={
				show3D && !loadError && !mobileSheetOpen
					? {
							previewing: previewPlayer,
							onToggle: () => {
								useVTTStore.getState().setActiveTokenIdForMenu(null);
								setImmersiveScene(null);
								setPlayerPreviewSceneId(
									previewPlayer ? null : currentActiveScene.id,
								);
							},
						}
					: undefined
			}
		/>
	);
	const renderRoster = (canSeeToken?: (token: VTTToken) => boolean) => (
		<VTTRosterDrawer
			canSeeToken={canSeeToken}
			sizeSettings={tokenSizes}
			scene={currentActiveScene}
			onSpawnToken={handleSpawnToken}
			onFocusPoint={handleFocusPoint}
			onSetSceneMap={handleSetSceneMap}
			onRemoveToken={handleDeleteToken}
			onUpdateToken={isGM ? handleUpdateToken : undefined}
			key={roster.visit}
			initialTab={roster.tab}
			firstCharacterId={firstCharacterId}
		/>
	);
	const playerRoster = isGM || previewPlayer ? undefined : renderRoster;
	const planCommands =
		!show3D && !loadError && activeTableTool === "select" && planCommandTarget
			? { target: planCommandTarget, tools: gmTools }
			: undefined;
	return (
		<div
			ref={phoneTable}
			data-vtt-immersive={immersive || undefined}
			className="vtt-surface relative h-dvh w-full overflow-clip bg-background text-foreground select-none"
		>
			{studioImportId && activeCampaign?.id === campaignId && role.isGM && (
				<VTTStudioImport
					key={studioImportId}
					draftId={studioImportId}
					campaignId={campaignId}
					onCreate={(scene, walls, lights, play) =>
						createScene(scene, walls, lights, true, play)
					}
					onCreateLinked={(scene, walls, lights, play) =>
						createScene(scene, walls, lights, false, play)
					}
					onCreateFolder={handleCreateFolder}
					onLinkScenes={linkStudioScenes}
					onSaveGuide={(guide) => saveImportedNote(campaignId, guide)}
					onCreateHeroes={async (heroes) => {
						const { createCharacter } = useRPGStore.getState();
						for (const { id, sheet } of heroes)
							await createCharacter(id, sheet);
					}}
					onAdventureReady={keepImportedAdventure}
					onClose={closeStudioImport}
				/>
			)}
			{inviting && activeCampaign && (
				<VTTInviteDialog
					campaign={activeCampaign}
					onClose={() => {
						setInviting(false);
						setInvited((visits) => visits + 1);
					}}
				/>
			)}
			{isGM && !previewPlayer && importedAdventure && (
				<VTTAdventureReady
					adventure={importedAdventure}
					// Depois do convite a lista volta aberta, no próximo passo.
					key={`${importedAdventure.sceneId}:${invited}`}
					startMinimized={
						!invited && importedAdventure.sceneId === restoredAdventureId
					}
					onChange={keepImportedAdventure}
					onOpenGuide={openAdventureGuide}
					onInvite={() => setInviting(true)}
					onOpenCharacters={() => openRosterAt("characters")}
					onOpenCast={() => openRosterAt("scene")}
					onPublish={async (sceneId) => {
						await handleActivateScene(sceneId);
						const table = useVTTStore.getState();
						if (
							!table.scenes.some(
								({ id, isActive }) => id === sceneId && isActive,
							)
						)
							throw new Error(
								"A mesa ainda não confirmou a cena inicial. Tente novamente.",
							);
						table.setActiveSceneId(sceneId);
					}}
					onClose={() => keepImportedAdventure(null)}
				/>
			)}
			{/* Top Header / Scene Tabs & Presence */}
			<VTTSceneBar
				staffAccess={staffAccess}
				loadingScenes={isLoading}
				onMasterLayer={
					role.isGM && isGM && currentActiveScene
						? () => {
								const table = useVTTStore.getState();
								if (
									!table.isGM ||
									table.activeSceneId !== currentActiveScene.id
								)
									return;
								returnToPlan();
								table.setActiveTool("select");
								table.setActiveLayer("gm");
								table.setSelectedTokenIds([]);
								table.setShowGridSettings(false);
								table.setShowRosterDrawer(false);
							}
						: undefined
				}
				onImmerse={
					canImmerse && !mobileSheetOpen
						? () => {
								frameImmersion.current?.();
								setImmersiveScene(currentActiveScene.id);
								requestAnimationFrame(() =>
									document
										.querySelector<HTMLElement>(
											'[data-slot="vtt-immersive-tools"] button',
										)
										?.focus({ preventScroll: true }),
								);
							}
						: undefined
				}
				reconnecting={reconnectingCampaign === campaignId}
				campaignId={campaignId}
				campaignName={activeCampaign?.name || "Campanha"}
				combatEffects={Boolean(view3D)}
				onCreateScene={handleCreateScene}
				onActivateScene={handleActivateScene}
				onDeleteScene={handleDeleteScene}
				onEditScene={handleUpdateScene}
				onCreateFolder={handleCreateFolder}
				onRenameFolder={handleRenameFolder}
				onDeleteFolder={handleDeleteFolder}
				onMoveScene={handleMoveSceneToFolder}
				onFocusPoint={handleFocusPoint}
				onOpenJournal={() => {
					useVTTStore.getState().setShowRosterDrawer(false);
					setIsJournalOpen(true);
				}}
			/>
			<VTTJournal
				campaignId={campaignId}
				isGM={isGM && !previewPlayer && role.isGM}
				open={isJournalOpen}
				onOpenChange={setIsJournalOpen}
			/>

			<VTTConnectionNotice
				reconnecting={reconnectingCampaign === campaignId}
				selfId={user?.id}
				isGM={role.isGM}
			/>
			{tableAlertBody && !mobileSheetOpen && (
				<div
					role="alert"
					{...stage("alert")}
					className="absolute z-[60] flex max-w-[32rem] flex-wrap items-center gap-3 rounded-xl border border-destructive/50 bg-card p-3 shadow-lg"
				>
					{tableAlertBody}
				</div>
			)}
			{/* Left Floating Toolbar */}
			{currentActiveScene && (
				<>
					{!show3D && (
						<VTTToolbar>
							{canManageTokens && (
								<VTTPlanCommandSlot targetRef={setPlanCommandTarget} />
							)}
						</VTTToolbar>
					)}
					<VTTCombatSync />
					<VTTFeedPanel previewPlayer={previewPlayer} />
					{!previewPlayer && <VTTFeedNotice />}
					<VTTLiveDice
						in3D={Boolean(show3D)}
						key={`${campaignId}:${currentActiveScene.id}:${isGM && !previewPlayer}`}
						campaignId={campaignId}
						sceneId={currentActiveScene.id}
						isGM={isGM && !previewPlayer}
						viewerId={user?.id}
					/>
					<VTTOutcomeLive />
					<VTTMoveHistoryPanel
						onUpdateToken={handleUpdateToken}
						in3D={Boolean(show3D)}
					/>
					<VTTNotesPanel />
				</>
			)}

			{!show3D && !planCommands && gmTools}

			{!previewPlayer && (
				<>
					{/* Fog of War Contextual Controls */}
					<VTTFogControls
						session={sceneSession}
						scene={currentActiveScene}
						onUpdateScene={handleUpdateScene}
						onClearFog={handleClearFog}
					/>

					<VTTRulerControls in3D={Boolean(show3D)} />
					{!show3D && <VTTPinnedRuler />}

					<VTTPingControls in3D={Boolean(show3D)} />
					<VTTPingWheel />
					<VTTPingPicker />

					<VTTWallControls />

					<VTTLightControls
						scene={currentActiveScene}
						onUpdateScene={handleUpdateScene}
						view3D={Boolean(show3D)}
					/>

					<VTTTemplateControls
						onClearTemplates={broadcastTemplateRemoval}
						onRemoveTemplates={broadcastTemplateRemoval}
						onFocusPoint={handleFocusPoint}
						onRefreshSaveRequests={saveRequests.refresh}
					/>

					{/* Grid Settings Popover */}
					<VTTGridSettings
						session={sceneSession}
						onUpdateSceneSettings={handleUpdateSceneSettings}
						onScaleMap={handleScaleMap}
					/>
				</>
			)}

			{/* Canvas Viewport */}
			{loadError ? (
				<div
					role="alert"
					className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center"
				>
					<Compass className="size-10 text-primary" />
					<h2 className="font-display text-xl font-bold">
						Não foi possível abrir a mesa
					</h2>
					<p className="max-w-sm text-sm text-muted-foreground">{loadError}</p>
					<Button onClick={() => void fetchScenes()}>Tentar novamente</Button>
				</div>
			) : currentActiveScene && waitingForFog ? (
				<div
					role={fogLoadStatus === "error" ? "alert" : "status"}
					className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background px-6 text-center"
				>
					<p className="text-sm text-muted-foreground">
						{fogLoadStatus === "error"
							? "Não foi possível carregar a visão desta cena."
							: "Carregando a visão da cena…"}
					</p>
					{fogLoadStatus === "error" && (
						<Button
							size="touch"
							onClick={() => void fetchFog(currentActiveScene.id)}
						>
							Tentar novamente
						</Button>
					)}
				</div>
			) : currentActiveScene && show3D ? (
				<VTTScene3D
					gmTools={gmTools}
					immersive={immersive}
					frameImmersion={frameImmersion}
					renderToolbar={(commands) => (
						<VTTToolbar
							in3D
							immersion={
								immersive
									? {
											exit: leaveImmersion,
											reframe: () => camera3D.current?.reframe(),
										}
									: undefined
							}
						>
							{commands}
						</VTTToolbar>
					)}
					key={currentActiveScene.id}
					scene={currentActiveScene}
					userId={user?.id}
					authorName={user ? roomDisplayName(user) : null}
					characterOwners={characterOwners}
					avatars={tokenAvatars}
					onUpdateToken={handleUpdateToken}
					onPasteTokens={handlePasteTokens}
					renderRoster={playerRoster}
					onRequestDeleteTokens={requestDeleteTokens}
					onBroadcastMove={handleBroadcastDragBatch}
					onBroadcastTemplate={handleBroadcastTemplate}
					onBroadcastPing={handleBroadcastPing}
					onBroadcastRuler={handleBroadcastRuler}
					tokenMenuId={boardTokenMenuId}
					cameraRef={camera3D}
					onAttackViewAvailable={setAttackViewAvailable}
					previewPlayer={previewPlayer}
					onActivateScene={handleFollowPassage}
					onReturnToPlan={returnToPlan}
					arrivalFocus={boardFocus.current?.point}
					cameraMode={view3D?.mode}
					lowWalls={view3D?.lowWalls}
					discoveriesEnabled
				/>
			) : currentActiveScene ? (
				<VTTCanvas
					planCommands={planCommands}
					characterOwners={characterOwners}
					tokenAvatars={tokenAvatars}
					scene={currentActiveScene}
					onUpdateToken={handleUpdateToken}
					onPasteTokens={handlePasteTokens}
					renderRoster={playerRoster}
					onRequestDeleteTokens={requestDeleteTokens}
					onBroadcastDrag={handleBroadcastDrag}
					onBroadcastDragBatch={handleBroadcastDragBatch}
					onBroadcastCursor={handleBroadcastCursor}
					onBroadcastRuler={handleBroadcastRuler}
					onBroadcastPing={handleBroadcastPing}
					onBroadcastFog={handleBroadcastFog}
					onBroadcastTemplate={handleBroadcastTemplate}
					onRemoveTemplates={broadcastTemplateRemoval}
					onPersistFog={handlePersistFog}
					onActivateScene={handleFollowPassage}
					onSpawnToken={handleSpawnToken}
				/>
			) : !isLoading ? (
				<VTTEmptyTable
					campaignId={campaignId}
					isGM={isGM}
					onCreateScene={() => {
						void handleCreateScene({ name: "Cena Inicial 1" }).catch((error) =>
							setLoadError(error.message),
						);
					}}
				/>
			) : (
				<div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
					<output className="text-sm">Carregando a mesa…</output>
				</div>
			)}

			{currentActiveScene && !loadError && !previewPlayer && (
				<VTTArrivalNotice
					scene={currentActiveScene}
					onSpawnToken={handleSpawnToken}
				/>
			)}
			{currentActiveScene && !loadError && !waitingForFog && !previewPlayer && (
				<VTTSceneArrival scene={currentActiveScene} isGM={isGM} />
			)}

			{!previewPlayer && (
				<>
					{isGM && renderRoster()}
					<VTTSheetDrawer
						onUpdateToken={handleUpdateToken}
						tableAlert={mobileSheetOpen ? tableAlertBody : null}
					/>

					{/* Token Contextual / Health & Status Edit Popover */}
					<VTTTokenMenu
						key={activeTokenForMenu?.id || "no-token"}
						token={activeTokenForMenu}
						campaignId={campaignId}
						characterOwners={characterOwners}
						boardMenuId={show3D ? boardTokenMenuId : undefined}
						sizeSettings={tokenSizes}
						onUpdateToken={handleUpdateToken}
						onDeleteToken={handleDeleteToken}
					/>
				</>
			)}

			{pasteChoice && pasteChoice.sceneId === activeSceneId && (
				<VTTTokenPasteDialog
					count={pasteChoice.count}
					onChoose={closePasteChoice}
				/>
			)}
			{deleteSelection && deleteSelection.sceneId === activeSceneId && (
				<VTTTokenDeleteDialog
					tokens={deleteSelection.tokens}
					busy={deletingSelection}
					onClose={() => setDeleteSelection(null)}
					onConfirm={() => void confirmDeleteTokens()}
				/>
			)}

			{!previewPlayer &&
				!mobileSheetOpen &&
				saveRequests.requests.length > 0 && (
					<VTTSaveRequests
						// A vista 3D, irmã deste painel, já usa o id da cena como chave.
						// Com chaves iguais, ela remontava a cada mudança da mesa.
						key={`saves:${activeSceneId}`}
						requests={saveRequests.requests}
						onRefresh={saveRequests.refresh}
						onImpact={(sceneId, batchId, effect) => {
							void broadcastAreaImpact(sceneId, batchId, effect).catch(
								() => {},
							);
						}}
						canCancel={isGM}
					/>
				)}

			<VTTBattleOverlay
				quiet={previewPlayer || mobileSheetOpen}
				characterOwners={characterOwners}
				onUpdateToken={handleUpdateToken}
				onRefreshSaves={saveRequests.refresh}
			/>

			{/* Bottom-Center Zoom & Distance HUD */}
			{(!show3D || !mobileSheetOpen) && (!immersive || attackViewAvailable) && (
				<VTTZoomControls
					view3D={
						canUse3D && currentActiveScene && !loadError && !mobileSheetOpen
							? {
									active: Boolean(show3D),
									previewing: previewPlayer,
									mode: view3D?.mode ?? "orbit",
									lowWalls: view3D?.lowWalls ?? false,
									onToggleWalls: () => {
										if (view3D)
											chooseView3D({ ...view3D, lowWalls: !view3D.lowWalls });
									},
									onToggleAngle: () => {
										if (view3D)
											chooseView3D({
												...view3D,
												mode: view3D.mode === "tactical" ? "orbit" : "tactical",
											});
									},
									camera: camera3D,
									attackViewAvailable,
									cameraPings: previewPlayer
										? undefined
										: {
												follow: followCameraPings,
												onChange: chooseCameraPings,
											},
									onToggle: () => {
										if (show3D) {
											returnToPlan();
											return;
										}
										const state = useVTTStore.getState();
										state.setActiveTokenIdForMenu(null);
										setPlayerPreviewSceneId(null);
										chooseView3D(view3D ?? { lowWalls: false, mode: "orbit" });
										if (!canEditLightsIn3D) state.setActiveTool("select");
									},
								}
							: undefined
					}
				/>
			)}

			{/* Bottom-Right AI assistant (piloto: campanha em ia_mesa_pilot_campaigns + mestre/editor) */}
			{canUsePilot && iaMesaEnabled && (
				<VTTAiChat
					campaignId={campaignId}
					campaignName={activeCampaign?.name || "Campanha"}
					sceneName={currentActiveScene?.name}
				/>
			)}
		</div>
	);
}
