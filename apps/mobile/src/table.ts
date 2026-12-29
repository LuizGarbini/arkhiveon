import {
	type QueryClient,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import {
	useEffect,
	useEffectEvent,
	useMemo,
	useReducer,
	useRef,
	useState,
} from "react";
import type { Database } from "@/lib/database.types";
import type { Character } from "@/lib/store/types";
import { systemSpeedUnit } from "@/lib/system-attributes";
import {
	type Combatant,
	type CombatTurn,
	NO_COMBAT,
	nextTurn,
	previousTurn,
	rollAllInitiative,
	sortCombatants,
	startCombat,
} from "@/lib/vtt/combat";
import { type DragMove, readDragBatch } from "@/lib/vtt/drag-broadcast";
import {
	clearIndexes,
	createExploredGrid,
	decodeBits,
	type ExploredRect,
	exploredMeta,
	exploredRuns,
	markIndexes,
	markPolygon,
	mergeBits,
	sameExploredMeta,
} from "@/lib/vtt/explored";
import type { Point } from "@/lib/vtt/grid-math";
import {
	lightAt,
	mapLightZoneRow,
	type VTTLightZone,
} from "@/lib/vtt/light-zones";
import {
	didMove,
	distanceThisTurn,
	mapMoveRow,
	measureTokenMove,
	type TokenMove,
} from "@/lib/vtt/move-history";
import { canControlVTTToken } from "@/lib/vtt/permissions";
import {
	admitInbound,
	privateChannelOptions,
	roomTopicsFor,
} from "@/lib/vtt/private-topics";
import type { TableFeedEntry, TableRollResult } from "@/lib/vtt/roll-store";
import { mapFogRow, mapSceneRow, mapTokenRow } from "@/lib/vtt/scene-row";
import { findSquareWalkRange } from "@/lib/vtt/square-walk";
import type { VTTFogPath, VTTScene, VTTToken } from "@/lib/vtt/types";
import {
	pointInPolygon,
	resolveTokenVisionCells,
	type SheetVision,
	sheetVisionCells,
	sourcePolygons,
	type VisionPoint,
	visionKey,
	visionSources,
} from "@/lib/vtt/vision";
import {
	blockingWalls,
	distanceToSegment,
	mapWallRow,
	type VTTWall,
} from "@/lib/vtt/walls";
import { db, webOrigin } from "./backend";
import { useCampaign } from "./campaign";
import { useMembers } from "./data";
import { useProfile, useUserId } from "./session";

// ── Cenas ────────────────────────────────────────────────────────────

export interface TableScene extends VTTScene {
	turn: CombatTurn;
	/** Um combate novo zera o que cada peça já andou. */
	combatId: string | null;
}

const scenesKey = (campaignId: string | undefined) => [
	"table",
	"scenes",
	campaignId ?? "",
];
const tokensKey = (sceneId: string) => ["table", "tokens", sceneId];
const spaceKey = (sceneId: string) => ["table", "space", sceneId];
const fightersKey = (sceneId: string) => ["table", "fighters", sceneId];
const movesKey = (scene: TableScene | undefined, tokenId: string) => [
	"table",
	"moves",
	scene?.combatId ?? "",
	scene?.turn.round ?? 0,
	tokenId,
];
const feedKey = (campaignId: string) => ["table", "feed", campaignId];

/** Endereço da imagem: completo, ou relativo ao site. */
export const fileUrl = (url: string | null | undefined) =>
	!url ? null : /^https?:\/\//.test(url) ? url : `${webOrigin}${url}`;

/** Área do mapa em pixels da cena. */
export const sceneSize = (scene: VTTScene) => ({
	width: (scene.width || 4000) * (scene.mapScale || 1),
	height: (scene.height || 4000) * (scene.mapScale || 1),
});
export const sceneOrigin = (scene: VTTScene): Point => ({
	x: scene.gridOffsetX || 0,
	y: scene.gridOffsetY || 0,
});
export const cellOf = (scene: VTTScene) => scene.gridSize || 70;

/** Só o dono vê a mesa como mestre; o co-mestre mexe nas peças, mas joga com névoa. */
export function useTableRole() {
	const { active, isStaff } = useCampaign();
	const isGM = active?.myRole === "owner";
	return { isGM, canManage: isStaff };
}

/** Cenas que esta pessoa pode abrir. O jogador recebe só a publicada. */
export function useScenes() {
	const { active } = useCampaign();
	const { isGM } = useTableRole();
	return useQuery({
		queryKey: scenesKey(active?.id),
		enabled: active !== null,
		// Rede de segurança para quando um aviso ao vivo se perde.
		refetchInterval: 5000,
		queryFn: async (): Promise<TableScene[]> => {
			let query = db()
				.from("vtt_scenes")
				.select("*")
				.eq("campaign_id", active?.id ?? "");
			if (!isGM) query = query.eq("is_active", true);
			const { data, error } = await query
				.order("order_index")
				.order("created_at");
			if (error) throw error;
			return data.map((row) => ({
				...mapSceneRow(row),
				turn: { round: row.combat_round, turnId: row.combat_turn_id },
				combatId: row.combat_id ?? null,
			}));
		},
	});
}

export function usePublishScene() {
	const client = useQueryClient();
	return async (sceneId: string) => {
		const { error } = await db().rpc("publish_scene", { p_scene_id: sceneId });
		if (error) throw error;
		await client.invalidateQueries({ queryKey: ["table", "scenes"] });
	};
}

// ── Conteúdo da cena ─────────────────────────────────────────────────

/**
 * Posições ainda sendo gravadas. Uma leitura que saiu antes da gravação não pode
 * devolver a peça para trás.
 */
const unsaved = new Map<string, Partial<VTTToken>>();
const withUnsaved = (token: VTTToken) => {
	const patch = unsaved.get(token.id);
	return patch ? { ...token, ...patch } : token;
};

type TokenRow = Database["public"]["Tables"]["vtt_tokens"]["Row"];

export function useTokens(sceneId: string) {
	return useQuery({
		queryKey: tokensKey(sceneId),
		enabled: sceneId !== "",
		refetchInterval: 5000,
		queryFn: async (): Promise<VTTToken[]> => {
			const { data, error } = await db()
				.from("vtt_tokens")
				.select("*")
				.eq("scene_id", sceneId)
				.order("created_at");
			if (error) throw error;
			return data.map((row) => withUnsaved(mapTokenRow(row)));
		},
	});
}

interface Space {
	walls: VTTWall[];
	lights: VTTLightZone[];
	fog: VTTFogPath[];
}

function useSpace(sceneId: string) {
	return useQuery({
		queryKey: spaceKey(sceneId),
		enabled: sceneId !== "",
		refetchInterval: 15000,
		queryFn: async (): Promise<Space> => {
			const [walls, lights, fog] = await Promise.all([
				db()
					.from("vtt_walls")
					.select("id, scene_id, x1, y1, x2, y2, kind, is_open")
					.eq("scene_id", sceneId)
					.order("created_at"),
				db()
					.from("vtt_light_zones")
					.select("id, scene_id, shape, level, geometry")
					.eq("scene_id", sceneId)
					.order("created_at"),
				db()
					.from("vtt_fog_states")
					.select("*")
					.eq("scene_id", sceneId)
					.maybeSingle(),
			]);
			const error = walls.error ?? lights.error ?? fog.error;
			if (error) throw error;
			return {
				walls: (walls.data ?? []).map(mapWallRow),
				lights: (lights.data ?? [])
					.map(mapLightZoneRow)
					.filter((zone): zone is VTTLightZone => zone !== null),
				fog: fog.data ? mapFogRow(fog.data).revealedPaths : [],
			};
		},
	});
}

export function useFighters(sceneId: string) {
	return useQuery({
		queryKey: fightersKey(sceneId),
		enabled: sceneId !== "",
		refetchInterval: 15000,
		queryFn: async (): Promise<Combatant[]> => {
			const { data, error } = await db()
				.from("vtt_combatants")
				.select("id, token_id, initiative, dex, sort_key")
				.eq("scene_id", sceneId);
			if (error) throw error;
			return sortCombatants(
				data.map((row) => ({
					id: row.id,
					tokenId: row.token_id,
					initiative: row.initiative,
					dex: row.dex,
					sortKey: row.sort_key,
				})),
			);
		},
	});
}

/** De quem é cada ficha: é o que decide qual peça o jogador pode mover. */
export function useOwners() {
	const { active } = useCampaign();
	return useQuery({
		queryKey: ["table", "owners", active?.id ?? ""],
		enabled: active !== null,
		queryFn: async () => {
			const { data, error } = await db()
				.from("characters")
				.select("id,user_id,created_by")
				.eq("campaign_id", active?.id ?? "");
			if (error) throw error;
			return data.map((row) => ({
				id: row.id,
				userId: row.user_id,
				createdBy: row.created_by,
			}));
		},
	});
}

function watchTokens(client: QueryClient, sceneId: string) {
	return db()
		.channel(`mobile-tokens:${sceneId}`)
		.on<TokenRow>(
			"postgres_changes",
			{
				event: "*",
				schema: "public",
				table: "vtt_tokens",
				filter: `scene_id=eq.${sceneId}`,
			},
			(change) => {
				client.setQueryData<VTTToken[]>(tokensKey(sceneId), (tokens) => {
					if (!tokens) return tokens;
					if (change.eventType === "DELETE")
						return tokens.filter((token) => token.id !== change.old.id);
					const next = withUnsaved(mapTokenRow(change.new));
					return tokens.some((token) => token.id === next.id)
						? tokens.map((token) => (token.id === next.id ? next : token))
						: [...tokens, next];
				});
			},
		)
		.subscribe();
}

/** A ficha é desta pessoa? */
export function useIsMine() {
	const userId = useUserId();
	const owners = useOwners().data;
	return (characterId: string | null | undefined) =>
		(owners ?? none).some(
			(owner) =>
				owner.id === characterId &&
				(owner.userId === userId || owner.createdBy === userId),
		);
}

/** Cena aberta: peças, paredes, luz, névoa e iniciativa, sempre ao vivo. */
export function useTable(scene: TableScene | undefined) {
	const client = useQueryClient();
	const userId = useUserId();
	const { active } = useCampaign();
	const { canManage } = useTableRole();
	const sceneId = scene?.id ?? "";
	const campaignId = active?.id ?? "";
	const tokens = useTokens(sceneId);
	const space = useSpace(sceneId);
	const fighters = useFighters(sceneId);
	const owners = useOwners();

	useEffect(() => {
		if (!campaignId) return;
		const channel = db()
			.channel(`mobile-scenes:${campaignId}`)
			.on(
				"postgres_changes",
				{
					event: "*",
					schema: "public",
					table: "vtt_scenes",
					filter: `campaign_id=eq.${campaignId}`,
				},
				() =>
					void client.invalidateQueries({ queryKey: scenesKey(campaignId) }),
			)
			.subscribe();
		return () => void db().removeChannel(channel);
	}, [campaignId, client]);

	useEffect(() => {
		if (!sceneId) return;
		const tokenChannel = watchTokens(client, sceneId);
		const channel = db().channel(`mobile-space:${sceneId}`);
		for (const [table, key] of [
			["vtt_walls", spaceKey(sceneId)],
			["vtt_light_zones", spaceKey(sceneId)],
			["vtt_fog_states", spaceKey(sceneId)],
			["vtt_combatants", fightersKey(sceneId)],
		] as const)
			channel.on(
				"postgres_changes",
				{
					event: "*",
					schema: "public",
					table,
					filter: `scene_id=eq.${sceneId}`,
				},
				() => void client.invalidateQueries({ queryKey: key }),
			);
		channel.subscribe();
		return () => {
			void db().removeChannel(tokenChannel);
			void db().removeChannel(channel);
		};
	}, [client, sceneId]);

	const canControl = useMemo(() => {
		const list = owners.data ?? [];
		return (token: VTTToken) =>
			canControlVTTToken(token, userId, canManage, list);
	}, [canManage, owners.data, userId]);

	return {
		tokens: tokens.data ?? none,
		space: space.data ?? emptySpace,
		fighters: fighters.data ?? none,
		canControl,
		ready: tokens.isSuccess && space.isSuccess && owners.isSuccess,
		error: tokens.error ?? space.error ?? owners.error,
		retry: () => {
			void client.invalidateQueries({ queryKey: ["table"] });
		},
	};
}

const none: never[] = [];
const emptySpace: Space = { walls: [], lights: [], fog: [] };

// ── Visão e névoa ────────────────────────────────────────────────────

export interface Sight {
	id: string;
	polygons: VisionPoint[][];
}

/** O que cada personagem enxerga agora, com as mesmas regras do site. */
export function useSight(
	scene: TableScene,
	tokens: readonly VTTToken[],
	space: Space,
	characters: readonly Character[],
) {
	const on = scene.fogEnabled && scene.fogExploration;
	const walls = useMemo(() => blockingWalls(space.walls), [space.walls]);
	const sheets = useMemo(() => {
		const map = new Map<string, SheetVision>();
		for (const character of characters) {
			const unit = systemSpeedUnit(character.system);
			map.set(character.id, {
				bright: sheetVisionCells(character, unit, "bright"),
				dim: sheetVisionCells(character, unit, "dim") ?? 1,
				dark: sheetVisionCells(character, unit, "dark") ?? 1,
			});
		}
		return map;
	}, [characters]);
	const sources = useMemo(
		() =>
			on
				? visionSources(tokens, cellOf(scene), (token) =>
						resolveTokenVisionCells(
							token,
							sheets,
							lightAt(
								{ x: token.x, y: token.y },
								space.lights,
								scene.lightLevel ?? "bright",
								walls,
							),
						),
					)
				: none,
		[on, scene, sheets, space.lights, tokens, walls],
	);
	// Mexer num monstro não muda a visão do grupo: só refaz quando a chave muda.
	const key = visionKey(sources);
	// biome-ignore lint/correctness/useExhaustiveDependencies: a chave resume as fontes.
	const sights = useMemo<Sight[]>(
		() =>
			sources.map((source) => ({
				id: source.id,
				polygons: sourcePolygons(source, walls),
			})),
		[key, walls],
	);
	return { on, walls, sources, sights };
}

/**
 * Memória do grupo: tudo que alguém já viu continua revelado. Quem controla a
 * peça grava; os outros recebem pelo aviso ao vivo.
 */
export function useExplored(
	scene: TableScene,
	on: boolean,
	sights: readonly Sight[],
	mine: (tokenId: string) => boolean,
	send: (event: string, payload: object) => void,
) {
	const { width, height } = sceneSize(scene);
	const cell = cellOf(scene);
	const [version, refresh] = useReducer((n: number) => n + 1, 0);
	const pending = useRef(new Set<number>());
	const last = useRef<{ key: string; runs: ExploredRect[] }>({
		key: "",
		runs: [],
	});
	// biome-ignore lint/correctness/useExhaustiveDependencies: outra cena, outra memória.
	const grid = useMemo(
		() => createExploredGrid(exploredMeta(width, height, cell)),
		[scene.id, width, height, cell],
	);
	const saved = useQuery({
		queryKey: ["table", "explored", scene.id, grid.cell, grid.cols, grid.rows],
		enabled: on,
		refetchInterval: 15000,
		queryFn: async () => {
			const { data, error } = await db().rpc("get_scene_explored", {
				p_scene_id: scene.id,
			});
			if (error) throw error;
			const row = data?.[0];
			const same =
				row &&
				sameExploredMeta(
					{ cell: row.cell_px, cols: row.cols, rows: row.rows },
					grid,
				);
			return same ? row.bits : "";
		},
	});
	// biome-ignore lint/correctness/useExhaustiveDependencies: version avisa que a memória mudou por fora.
	const runs = useMemo<ExploredRect[]>(() => {
		if (!on) return none;
		const bits = saved.data ? decodeBits(saved.data, grid.bits.length) : null;
		if (bits) mergeBits(grid, bits);
		for (const sight of sights)
			for (const polygon of sight.polygons)
				for (const index of markPolygon(grid, polygon))
					if (mine(sight.id)) pending.current.add(index);
		const next = exploredRuns(grid);
		// Mesmo conteúdo, mesma lista: a névoa só redesenha quando algo mudou.
		const key = next.map((r) => `${r.x},${r.y},${r.w},${r.h}`).join(";");
		if (key === last.current.key) return last.current.runs;
		last.current = { key, runs: next };
		return next;
	}, [grid, mine, on, saved.data, sights, version]);

	const flush = useEffectEvent(async () => {
		const cells = [...pending.current];
		pending.current.clear();
		for (let at = 0; at < cells.length; at += 2000) {
			const chunk = cells.slice(at, at + 2000);
			send("explored_cells", { sceneId: scene.id, cells: chunk });
			const { error } = await db().rpc("explore_scene_cells", {
				p_scene_id: scene.id,
				p_cell_px: grid.cell,
				p_cols: grid.cols,
				p_rows: grid.rows,
				p_cells: chunk,
			});
			// Sem permissão não adianta insistir; o resto tenta no próximo passo.
			if (error && error.code !== "42501")
				for (const index of chunk) pending.current.add(index);
		}
	});
	// biome-ignore lint/correctness/useExhaustiveDependencies: flush é um evento de efeito.
	useEffect(() => {
		if (runs.length === 0 || pending.current.size === 0) return;
		const timer = setTimeout(() => void flush(), 500);
		return () => clearTimeout(timer);
	}, [runs]);

	/** Avisos dos outros aparelhos sobre a memória do mapa. */
	const receive = (event: string, payload: unknown) => {
		const body = payload as { sceneId?: string; cells?: unknown } | null;
		if (body?.sceneId !== scene.id) return;
		if (event === "explored_reset") {
			grid.bits.fill(0);
			void saved.refetch();
		} else {
			const cells = Array.isArray(body.cells)
				? body.cells
						.slice(0, 5000)
						.filter((n): n is number => Number.isInteger(n))
				: [];
			if (event === "explored_cleared") clearIndexes(grid, cells);
			else markIndexes(grid, cells);
		}
		refresh();
	};
	return { runs, grid: on ? grid : null, receive };
}

// ── Sala ao vivo ─────────────────────────────────────────────────────

const roomEvents = [
	"token_drag",
	"token_drag_batch",
	"explored_cells",
	"explored_cleared",
	"explored_reset",
] as const;

/** Peças andando na tela dos outros enquanto o dedo ainda arrasta. */
export function useRoom(
	scene: TableScene | undefined,
	onDrag: (moves: DragMove[]) => void,
	onExplored: (event: string, payload: unknown) => void,
) {
	const { active } = useCampaign();
	const userId = useUserId();
	const { canManage } = useTableRole();
	const members = useMembers().data;
	const people = (members ?? [])
		.map((member) => member.user_id)
		.sort()
		.join("|");
	const campaignId = active?.id ?? "";
	const sceneId = scene?.id ?? "";
	const [channels] = useState(
		() => new Map<string, ReturnType<ReturnType<typeof db>["channel"]>>(),
	);
	const topics = useMemo(
		() =>
			roomTopicsFor({
				campaignId,
				sceneId,
				selfUserId: userId,
				memberUserIds: people.split("|").filter(Boolean),
				isGmOrCoGm: canManage,
			}),
		[campaignId, canManage, people, sceneId, userId],
	);

	const receive = useEffectEvent(
		(topic: string, event: string, payload: unknown) => {
			const from = (payload as { userId?: unknown } | null)?.userId;
			const decision = admitInbound({
				topic,
				event,
				payloadUserId: from,
				campaignId,
				sceneId,
			});
			if (!decision.accept) return;
			if (event === "token_drag") onDrag(readDragBatch({ moves: [payload] }));
			else if (event === "token_drag_batch") onDrag(readDragBatch(payload));
			else onExplored(event, payload);
		},
	);

	// biome-ignore lint/correctness/useExhaustiveDependencies: receive é um evento de efeito.
	useEffect(() => {
		if (!sceneId || !people) return;
		let open = true;
		const joined: ReturnType<ReturnType<typeof db>["channel"]>[] = [];
		void db()
			.realtime.setAuth()
			.then(() => {
				if (!open) return;
				for (const topic of [
					topics.own,
					...topics.others,
					topics.gm,
					...(topics.gmonly ? [topics.gmonly] : []),
				]) {
					const channel = db().channel(topic, privateChannelOptions());
					for (const event of roomEvents)
						channel.on("broadcast", { event }, (message) =>
							receive(topic, event, message.payload),
						);
					channel.subscribe((status) => {
						if (status === "SUBSCRIBED" && open) channels.set(topic, channel);
						else if (channels.get(topic) === channel) channels.delete(topic);
					});
					joined.push(channel);
				}
			})
			.catch(() => {});
		return () => {
			open = false;
			channels.clear();
			for (const channel of joined) void db().removeChannel(channel);
		};
	}, [channels, people, sceneId, topics]);

	return useMemo(
		() => ({
			/** Peça oculta ou da camada do mestre só vai para quem pode vê-la. */
			send(event: string, payload: object, secret = false) {
				const channel = channels.get(
					secret ? (topics.gmonly ?? "") : topics.own,
				);
				void channel?.send({
					type: "broadcast",
					event,
					payload: { ...payload, userId },
				});
			},
		}),
		[channels, topics, userId],
	);
}

// ── Peças ────────────────────────────────────────────────────────────

type TokenPatch = Partial<
	Pick<
		VTTToken,
		"x" | "y" | "rotation" | "hpCurrent" | "tempHp" | "isHidden" | "conditions"
	>
>;

const toTokenRow = (patch: TokenPatch) => ({
	...(patch.x === undefined ? {} : { x: patch.x }),
	...(patch.y === undefined ? {} : { y: patch.y }),
	...(patch.rotation === undefined ? {} : { rotation: patch.rotation }),
	...(patch.hpCurrent === undefined ? {} : { hp_current: patch.hpCurrent }),
	...(patch.tempHp === undefined ? {} : { temp_hp: patch.tempHp ?? 0 }),
	...(patch.isHidden === undefined ? {} : { is_hidden: patch.isHidden }),
	...(patch.conditions === undefined ? {} : { conditions: patch.conditions }),
});

/** Uma gravação por vez em cada peça: a última posição é a que fica. */
const writing = new Map<string, Promise<unknown>>();

export function useTokenActions(scene: TableScene | undefined) {
	const client = useQueryClient();
	const userId = useUserId();
	const name = useProfile().name || null;
	const sceneId = scene?.id ?? "";
	const key = tokensKey(sceneId);
	const put = (id: string, patch: TokenPatch) =>
		client.setQueryData<VTTToken[]>(key, (tokens) =>
			tokens?.map((token) =>
				token.id === id ? { ...token, ...patch } : token,
			),
		);

	async function update(token: VTTToken, patch: TokenPatch) {
		const mark = { ...unsaved.get(token.id), ...patch };
		unsaved.set(token.id, mark);
		put(token.id, patch);
		const before = writing.get(token.id) ?? Promise.resolve();
		const write = before
			.catch(() => {})
			.then(async () => {
				const { error } = await db()
					.from("vtt_tokens")
					.update(toTokenRow(patch))
					.eq("id", token.id)
					.select("id")
					.single();
				if (error) throw error;
			});
		writing.set(token.id, write);
		try {
			await write;
		} catch (error) {
			if (unsaved.get(token.id) === mark) {
				unsaved.delete(token.id);
				put(
					token.id,
					Object.fromEntries(
						Object.keys(patch).map((field) => [
							field,
							token[field as keyof VTTToken],
						]),
					),
				);
			}
			throw error;
		} finally {
			// Uma leitura antiga ainda no ar devolveria a posição de antes.
			await client.cancelQueries({ queryKey: key });
			if (unsaved.get(token.id) === mark) unsaved.delete(token.id);
			if (writing.get(token.id) === write) writing.delete(token.id);
		}
	}

	return {
		update,
		/** Move, vira para onde andou e deixa no histórico do mestre. */
		async move(
			token: VTTToken,
			to: Point,
			rotation: number | null,
			/** Caminho que contorna paredes; sem ele, vale a linha reta. */
			path?: readonly Point[],
		) {
			await update(token, {
				x: to.x,
				y: to.y,
				...(rotation === null ? {} : { rotation }),
			});
			if (!scene || !didMove(token, to)) return;
			const distance = measureTokenMove(token, to, scene, diagonalRule, path);
			if (!(distance > 0)) return;
			const id = randomUUID();
			client.setQueryData<TokenMove[]>(movesKey(scene, token.id), (moves) =>
				moves && scene.combatId
					? [
							...moves,
							{
								id,
								sceneId: scene.id,
								tokenId: token.id,
								tokenName: token.name,
								from: { x: token.x, y: token.y },
								to,
								distance,
								unit: scene.gridScaleUnit,
								round: scene.turn.round,
								combatId: scene.combatId,
								kind: "move",
								authorId: userId,
								authorName: name,
								createdAt: new Date().toISOString(),
							},
						]
					: moves,
			);
			// O histórico é um extra: se falhar, a peça já está no lugar certo.
			await db()
				.from("vtt_token_moves")
				.insert({
					id,
					...(scene.combatId ? { combat_id: scene.combatId } : {}),
					scene_id: scene.id,
					token_id: token.id,
					token_name: token.name,
					from_x: token.x,
					from_y: token.y,
					to_x: to.x,
					to_y: to.y,
					distance,
					unit: scene.gridScaleUnit,
					round: scene.turn.round,
					kind: "move",
					author_id: userId,
					author_name: name,
				});
		},
		async place(
			source: { characterId: string } | { npcId: string },
			info: {
				name: string;
				avatarUrl: string | null;
				hp: { current: number; max: number } | null;
			},
			at: Point,
			canManage: boolean,
		) {
			const characterId = "characterId" in source ? source.characterId : null;
			const npcId = "npcId" in source ? source.npcId : null;
			const { error } = canManage
				? await db()
						.from("vtt_tokens")
						.insert({
							scene_id: sceneId,
							character_id: characterId,
							npc_id: npcId,
							name: info.name,
							avatar_url: info.avatarUrl,
							layer: "token",
							x: at.x,
							y: at.y,
							size_cells: 1,
							vision_range: 6,
							hp_current: info.hp?.current ?? null,
							hp_max: info.hp?.max ?? null,
							controlled_by: [],
						})
				: await db().rpc("vtt_place_token", {
						p_scene_id: sceneId,
						p_x: at.x,
						p_y: at.y,
						...(characterId ? { p_character_id: characterId } : {}),
						...(npcId ? { p_npc_id: npcId } : {}),
					});
			if (error) throw error;
			await client.invalidateQueries({ queryKey: key });
		},
		async remove(token: VTTToken) {
			const { data, error } = await db()
				.from("vtt_tokens")
				.delete()
				.eq("id", token.id)
				.select("id");
			if (error) throw error;
			if (!data.length) throw new Error("Você não pode tirar esta peça.");
			client.setQueryData<VTTToken[]>(key, (tokens) =>
				tokens?.filter((item) => item.id !== token.id),
			);
		},
		async toggleDoor(door: VTTWall) {
			const open = !door.isOpen;
			const set = (isOpen: boolean) =>
				client.setQueryData<Space>(
					spaceKey(sceneId),
					(space) =>
						space && {
							...space,
							walls: space.walls.map((wall) =>
								wall.id === door.id ? { ...wall, isOpen } : wall,
							),
						},
				);
			await client.cancelQueries({ queryKey: spaceKey(sceneId) });
			set(open);
			const { error } = await db().rpc("toggle_wall_door", {
				p_wall_id: door.id,
				p_open: open,
			});
			if (error) {
				set(!open);
				throw error;
			}
		},
	};
}

// ── Iniciativa ───────────────────────────────────────────────────────

export function useCombatActions(
	scene: TableScene | undefined,
	fighters: readonly Combatant[],
) {
	const client = useQueryClient();
	const sceneId = scene?.id ?? "";
	async function write(turn: CombatTurn) {
		const { data, error } = await db()
			.from("vtt_scenes")
			.update({ combat_round: turn.round, combat_turn_id: turn.turnId })
			.eq("id", sceneId)
			.select("id");
		if (error) throw error;
		if (!data.length) throw new Error("Só o mestre controla a iniciativa.");
		await client.invalidateQueries({ queryKey: ["table", "scenes"] });
	}
	return {
		/** O jogador só encerra a própria vez, e quem confere é o servidor. */
		async pass() {
			const { round, turnId } = scene?.turn ?? NO_COMBAT;
			if (!scene?.combatId || round === null || !turnId) return;
			const { data, error } = await db().rpc("vtt_player_end_turn", {
				p_scene_id: sceneId,
				p_combat_id: scene.combatId,
				p_round: round,
				p_turn_id: turnId,
			});
			if (error) throw error;
			await client.invalidateQueries({ queryKey: ["table", "scenes"] });
			if (!data) throw new Error("A vez já tinha passado.");
		},
		next: () => write(nextTurn(scene?.turn ?? NO_COMBAT, fighters)),
		previous: () => write(previousTurn(scene?.turn ?? NO_COMBAT, fighters)),
		end: () => write(NO_COMBAT),
		/** Põe na fila quem ainda não está, rola a iniciativa e começa a rodada 1. */
		async start(
			tokens: readonly VTTToken[],
			sheetOf: (token: VTTToken) => {
				initiative?: number | null;
				dexterity?: number | null;
			} | null,
		) {
			const inside = new Set(fighters.map((fighter) => fighter.tokenId));
			const missing = tokens.filter((token) => !inside.has(token.id));
			const last = Math.max(-1, ...fighters.map((fighter) => fighter.sortKey));
			const byId = new Map(tokens.map((token) => [token.id, token]));
			const added = rollAllInitiative(
				missing.map((token, index) => ({
					id: randomUUID(),
					tokenId: token.id,
					initiative: null,
					dex: null,
					sortKey: last + 1 + index,
				})),
				(tokenId) => {
					const token = byId.get(tokenId);
					// Monstro sem ficha também entra na fila: d20 puro.
					return token ? (sheetOf(token) ?? { dexterity: 10 }) : null;
				},
			);
			if (added.length > 0) {
				const { error } = await db()
					.from("vtt_combatants")
					.insert(
						added.map((fighter) => ({
							id: fighter.id,
							scene_id: sceneId,
							token_id: fighter.tokenId,
							initiative: fighter.initiative,
							dex: fighter.dex,
							sort_key: fighter.sortKey,
						})),
					);
				if (error) throw error;
			}
			await write(startCombat(sortCombatants([...fighters, ...added])));
			await client.invalidateQueries({ queryKey: fightersKey(sceneId) });
		},
	};
}

/** Cada diagonal custa uma casa, como no D&D 5e. */
const diagonalRule = "chebyshev";

export interface Reach {
	total: number;
	left: number;
	/** Casas ao alcance, agrupadas pela distância até a peça. */
	rings: Point[][];
	/** Caminho até a casa, contornando paredes; nada se ela está fora do alcance. */
	pathTo: (point: Point) => Point[] | undefined;
}

/** Quanto a peça da vez ainda anda nesta rodada e até onde isso chega. */
export function useReach(
	scene: TableScene,
	token: VTTToken | undefined,
	/** Deslocamento da ficha, já na unidade da cena. */
	total: number | null,
	walls: readonly VTTWall[],
	canSee: (point: Point) => boolean,
): Reach | null {
	const tokenId = token?.id ?? "";
	const moves = useQuery({
		queryKey: movesKey(scene, tokenId),
		enabled: tokenId !== "" && scene.combatId !== null && total !== null,
		refetchInterval: 15000,
		queryFn: async (): Promise<TokenMove[]> => {
			const { data, error } = await db()
				.from("vtt_token_moves")
				.select("*")
				.eq("scene_id", scene.id)
				.eq("token_id", tokenId)
				.eq("combat_id", scene.combatId ?? "")
				.eq("round", scene.turn.round ?? 0);
			if (error) throw error;
			return data
				.map(mapMoveRow)
				.filter((move): move is TokenMove => move !== null);
		},
	}).data;
	const x = token?.x;
	const y = token?.y;
	const sizeCells = token?.sizeCells ?? 1;
	return useMemo(() => {
		if (!moves || total === null || x === undefined || y === undefined)
			return null;
		const { combatId, turn } = scene;
		if (!combatId || turn.round === null) return null;
		const unit = scene.gridScaleUnit;
		const spent = distanceThisTurn(moves, combatId, turn.round, tokenId, unit);
		const left = Math.max(0, Math.round((total - spent) * 10) / 10);
		const here = { x, y };
		const cell = cellOf(scene);
		const range =
			scene.gridType === "square"
				? findSquareWalkRange({
						...sceneSize(scene),
						from: here,
						origin: here,
						cell,
						sizeCells,
						walls,
						canSee,
						rule: diagonalRule,
						withinBudget: (cells) =>
							cells * scene.gridScaleDistance <= left + 0.001,
					})
				: null;
		const rings: Point[][] = [];
		for (const center of range?.centers ?? []) {
			const at = Math.round(
				Math.max(Math.abs(center.x - x), Math.abs(center.y - y)) / cell,
			);
			if (at === 0) continue;
			rings[at - 1] = [...(rings[at - 1] ?? []), center];
		}
		return {
			total,
			left,
			rings: Array.from(rings, (ring) => ring ?? []),
			pathTo: (point) => range?.pathTo(point),
		};
	}, [canSee, moves, scene, sizeCells, tokenId, total, walls, x, y]);
}

// ── Rolagens e mensagens ─────────────────────────────────────────────

export interface FeedItem {
	entry: TableFeedEntry;
	result: TableRollResult | undefined;
}

type RollRow = Database["public"]["Tables"]["vtt_rolls"]["Row"];
const toEntry = (row: RollRow): TableFeedEntry => ({
	id: row.id,
	campaignId: row.campaign_id,
	sceneId: row.scene_id,
	sessionId: row.session_id,
	authorId: row.author_id,
	characterId: row.character_id,
	kind: row.kind === "chat" ? "chat" : "roll",
	formula: row.formula,
	label: row.label,
	message: row.message,
	isSecret: row.is_secret,
	createdAt: row.created_at,
});

async function loadResults(ids: string[]): Promise<TableRollResult[]> {
	if (ids.length === 0) return [];
	const { data, error } = await db()
		.from("vtt_roll_results")
		.select("roll_id, total, details")
		.in("roll_id", ids);
	if (error) throw error;
	return data.map((row) => ({
		rollId: row.roll_id,
		total: row.total,
		details: row.details as unknown as TableRollResult["details"],
	}));
}

/** Últimas rolagens e mensagens da sessão em curso, da mais nova para a mais velha. */
export function useFeed() {
	const { active } = useCampaign();
	const client = useQueryClient();
	const campaignId = active?.id ?? "";
	useEffect(() => {
		if (!campaignId) return;
		// Duas telas podem acompanhar o feed ao mesmo tempo: cada uma no seu canal.
		const channel = db()
			.channel(`mobile-rolls:${campaignId}:${randomUUID()}`)
			.on(
				"postgres_changes",
				{
					event: "*",
					schema: "public",
					table: "vtt_rolls",
					filter: `campaign_id=eq.${campaignId}`,
				},
				() => void client.invalidateQueries({ queryKey: feedKey(campaignId) }),
			)
			.subscribe();
		return () => void db().removeChannel(channel);
	}, [campaignId, client]);
	return useQuery({
		queryKey: feedKey(campaignId),
		enabled: campaignId !== "",
		refetchInterval: 15000,
		queryFn: async (): Promise<FeedItem[]> => {
			const campaign = await db()
				.from("campaigns")
				.select("current_feed_session_id")
				.eq("id", campaignId)
				.maybeSingle();
			if (campaign.error) throw campaign.error;
			const session = campaign.data?.current_feed_session_id;
			let query = db()
				.from("vtt_rolls")
				.select("*")
				.eq("campaign_id", campaignId);
			if (session) query = query.eq("session_id", session);
			const { data, error } = await query
				.order("created_at", { ascending: false })
				.limit(80);
			if (error) throw error;
			const entries = data.map(toEntry);
			const results = new Map(
				(
					await loadResults(
						entries.filter((e) => e.kind === "roll").map((e) => e.id),
					)
				).map((result) => [result.rollId, result]),
			);
			return entries.map((entry) => ({
				entry,
				result: results.get(entry.id),
			}));
		},
	});
}

export function useFeedActions(sceneId: string | null) {
	const { active } = useCampaign();
	const client = useQueryClient();
	const campaignId = active?.id ?? "";
	const refresh = () =>
		client.invalidateQueries({ queryKey: feedKey(campaignId) });
	return {
		/** Os dados caem no servidor: todo mundo vê o mesmo resultado. */
		async roll(input: {
			formula: string;
			label?: string | null;
			secret?: boolean;
			characterId?: string | null;
		}): Promise<TableRollResult> {
			const { data, error } = await db().rpc("roll_dice", {
				p_campaign_id: campaignId,
				p_scene_id: sceneId,
				p_formula: input.formula,
				p_secret: input.secret ?? false,
				p_label: input.label ?? null,
				p_character_id: input.characterId ?? null,
			});
			if (error) throw error;
			const rolled = data as { id: string; total: number } | null;
			if (!rolled) throw new Error("Não foi possível rolar.");
			void refresh();
			const [result] = await loadResults([rolled.id]);
			if (!result) throw new Error("Não foi possível ler o resultado.");
			return result;
		},
		async say(message: string, characterId: string | null) {
			const { error } = await db().rpc("post_table_message", {
				p_campaign_id: campaignId,
				p_scene_id: sceneId,
				p_message: message.trim(),
				p_character_id: characterId,
			});
			if (error) throw error;
			await refresh();
		},
	};
}

/** Névoa pintada à mão (sem exploração): o ponto está coberto? */
export function underFog(
	point: Point,
	scene: VTTScene,
	paths: readonly VTTFogPath[],
): boolean {
	if (!scene.fogEnabled || scene.fogExploration) return false;
	let covered = true;
	for (const path of paths) {
		const points = path.points ?? [];
		const inside =
			path.type === "rect"
				? point.x >= (path.x ?? 0) &&
					point.x <= (path.x ?? 0) + (path.width ?? 0) &&
					point.y >= (path.y ?? 0) &&
					point.y <= (path.y ?? 0) + (path.height ?? 0)
				: path.type === "circle"
					? Math.hypot(point.x - (path.x ?? 0), point.y - (path.y ?? 0)) <=
						(path.radius ?? 0)
					: path.type === "polygon"
						? pointInPolygon(point, points)
						: points.some((from, index) => {
								const to = points[index + 1] ?? from;
								return (
									distanceToSegment(point, {
										x1: from.x,
										y1: from.y,
										x2: to.x,
										y2: to.y,
									}) <= (path.brushRadius ?? 40)
								);
							});
		if (inside) covered = path.mode === "hide";
	}
	return covered;
}
