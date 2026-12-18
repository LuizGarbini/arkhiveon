import { create } from "zustand";
import { readFeedSeen, writeFeedSeen } from "./feed-seen";
import { readSavedOutbox, syncSavedOutbox } from "./outbox-storage";

/**
 * Feed da mesa no cliente. A linha pública não carrega total nem details:
 * isso vem de vtt_roll_results, e só para quem a policy deixa ler.
 * Seletores devolvem o array/objeto do estado. Filtrar sessão no render
 * (useMemo); filter() dentro do seletor cria um array novo a cada vez.
 */

export interface TableFeedEntry {
	id: string;
	campaignId: string;
	sceneId: string | null;
	sessionId: string;
	authorId: string;
	characterId: string | null;
	kind: "roll" | "chat" | "whisper";
	/** Nula quando a rolagem é secreta. */
	formula: string | null;
	label: string | null;
	message: string | null;
	isSecret: boolean;
	createdAt: string;
	/** Recuperada do histórico, sem disparar os efeitos de uma nova jogada. */
	recovered?: true;
	/** Chave sorteada por quem enviou. Reconhece o próprio envio na volta. */
	clientKey?: string;
	/** Só no sussurro: quem mais lê, além do autor. */
	recipientIds?: readonly string[];
}

/** Envio desta conta que a mesa ainda não confirmou. */
export interface OutboxItem {
	clientKey: string;
	campaignId: string;
	sceneId: string;
	authorId: string;
	characterId: string | null;
	content:
		| { kind: "chat"; message: string }
		| { kind: "whisper"; message: string; recipientIds: readonly string[] }
		| { kind: "roll"; formula: string; secret: boolean };
	status: "sending" | "error";
	error?: string;
}

export interface FeedMember {
	userId: string;
	role: string;
	/** Nome do cadastro, para quem está fora da mesa agora. */
	handle: string | null;
}

export interface TableRollDetails {
	formula: string;
	count: number;
	faces: number;
	modifier: number;
	rolls: number[];
}

export type TableAttackProjectile = true | "spell";

export interface TableRollResult {
	rollId: string;
	total: number;
	details: TableRollDetails;
	/** Rótulo e ficha da rolagem secreta. A linha pública não os carrega. */
	label?: string;
	characterId?: string;
	attackDamage?: { targetId: string; applied: boolean };
	attackCheck?: {
		attackerId: string;
		targetId: string;
		projectile?: TableAttackProjectile;
	};
	/** Observação da CA no cliente do mestre, fora dos dados compartilhados. */
	localAttackOutcome?: "hit" | "miss";
}

export type FeedStatus = "idle" | "loading" | "ready" | "error" | "unavailable";

export interface FeedSnapshot {
	entries: TableFeedEntry[];
	results: Record<string, TableRollResult>;
	sessionId: string | null;
	sessionStartedAt: string | null;
	sessionNumber: number | null;
}

/** Se o banco já tem a tabela de sussurros. */
export type WhisperSupport = "unknown" | "ready" | "unavailable";

/** Ordem da mesa: pelo horário do servidor, não pela ordem de chegada. */
export function compareFeedEntries(
	a: Pick<TableFeedEntry, "createdAt">,
	b: Pick<TableFeedEntry, "createdAt">,
): number {
	if (a.createdAt === b.createdAt) return 0;
	return (
		Date.parse(a.createdAt) - Date.parse(b.createdAt) ||
		a.createdAt.localeCompare(b.createdAt)
	);
}

function withoutArrived(
	outbox: OutboxItem[],
	entries: readonly TableFeedEntry[],
): OutboxItem[] {
	if (!outbox.length) return outbox;
	const arrived = new Set(entries.map((entry) => entry.clientKey));
	const waiting = outbox.filter((item) => !arrived.has(item.clientKey));
	return waiting.length === outbox.length ? outbox : waiting;
}

function lastSeen({ entries }: { entries: readonly TableFeedEntry[] }) {
	return entries.reduce(
		(last, entry) =>
			compareFeedEntries({ createdAt: last }, entry) < 0
				? entry.createdAt
				: last,
		"1970-01-01T00:00:00Z",
	);
}

interface RollState {
	outbox: OutboxItem[];
	members: FeedMember[];
	whispers: WhisperSupport;
	entries: TableFeedEntry[];
	results: Record<string, TableRollResult>;
	status: FeedStatus;
	panelOpen: boolean;
	/** Até onde esta pessoa já viu a conversa. Nulo antes do histórico chegar. */
	seenAt: string | null;
	/**
	 * O mesmo para sussurros, que chegam numa segunda consulta. Nulo enquanto
	 * não se sabe quais já existiam ao entrar na mesa.
	 */
	seenWhisperAt: string | null;
	/** Onde a leitura desta conta fica guardada. Nulo: só na memória. */
	seenKey: string | null;
	sessionId: string | null;
	sessionStartedAt: string | null;
	sessionNumber: number | null;
	setEntries: (entries: TableFeedEntry[]) => void;
	upsertEntry: (entry: TableFeedEntry) => void;
	setResult: (result: TableRollResult) => void;
	putOutbox: (item: OutboxItem) => void;
	removeOutbox: (clientKey: string) => void;
	setMembers: (members: FeedMember[]) => void;
	setWhispers: (whispers: WhisperSupport) => void;
	/** Esquece o que é da conta anterior. Envios não confirmados ficam. */
	openFeed: (seenKey?: string | null) => void;
	setStatus: (status: FeedStatus) => void;
	setPanelOpen: (open: boolean) => void;
	togglePanel: () => void;
	applyFeed: (snapshot: FeedSnapshot) => void;
	reset: () => void;
}

const emptyResults: Record<string, TableRollResult> = {};

function preserveRollDetails(
	incoming: TableRollResult,
	current: TableRollResult | undefined,
): TableRollResult {
	const attack = incoming.attackDamage;
	const damageApplied =
		attack &&
		current?.attackDamage?.applied &&
		current.attackDamage.targetId === attack.targetId;
	const localAttackOutcome =
		incoming.localAttackOutcome ?? current?.localAttackOutcome;
	// Um banco antigo não guarda estes campos: quem rolou ainda os conhece.
	const label = incoming.label ?? current?.label;
	const characterId = incoming.characterId ?? current?.characterId;
	if (!damageApplied && !localAttackOutcome && !label && !characterId)
		return incoming;
	return {
		...incoming,
		...(label && { label }),
		...(characterId && { characterId }),
		...(localAttackOutcome && { localAttackOutcome }),
		...(damageApplied && { attackDamage: { ...attack, applied: true } }),
	};
}

export const useRollStore = create<RollState>((set) => ({
	entries: [],
	results: emptyResults,
	outbox: readSavedOutbox(),
	members: [],
	whispers: "unknown",
	status: "idle",
	panelOpen: false,
	seenAt: null,
	seenWhisperAt: null,
	seenKey: null,
	sessionId: null,
	sessionStartedAt: null,
	sessionNumber: null,
	setEntries: (entries) => set({ entries }),
	upsertEntry: (entry) =>
		set((state) => {
			const index = state.entries.findIndex((item) => item.id === entry.id);
			const entries = state.entries.slice();
			if (index === -1) entries.push(entry);
			else entries[index] = entry;
			return {
				entries: entries.sort(compareFeedEntries),
				outbox: withoutArrived(state.outbox, [entry]),
			};
		}),
	putOutbox: (item) =>
		set((state) => {
			const known = state.outbox.some((i) => i.clientKey === item.clientKey);
			return {
				outbox: known
					? state.outbox.map((i) => (i.clientKey === item.clientKey ? item : i))
					: [...state.outbox, item],
			};
		}),
	removeOutbox: (clientKey) =>
		set((state) => ({
			outbox: state.outbox.filter((item) => item.clientKey !== clientKey),
		})),
	setMembers: (members) => set({ members }),
	setWhispers: (whispers) =>
		set((state) => ({
			whispers,
			// Os que vieram na primeira leitura são passado.
			...(whispers === "ready" &&
				state.seenWhisperAt === null && {
					seenWhisperAt: lastSeen({
						entries: state.entries.filter(({ kind }) => kind === "whisper"),
					}),
				}),
		})),
	openFeed: (seenKey = null) =>
		set((state) => {
			const seen = readFeedSeen(seenKey);
			return {
				status: "loading",
				members: [],
				whispers: "unknown",
				seenKey,
				seenAt: seen.at,
				seenWhisperAt: seen.whisperAt,
				entries: state.entries.filter((entry) => entry.kind !== "whisper"),
			};
		}),
	setResult: (result) =>
		set((state) => ({
			results: {
				...state.results,
				[result.rollId]: preserveRollDetails(
					result,
					state.results[result.rollId],
				),
			},
		})),
	setStatus: (status) => set({ status }),
	setPanelOpen: (open) =>
		set((state) => ({
			panelOpen: open,
			// Abrir e fechar marcam como visto; repetir o estado atual não marca.
			...(open !== state.panelOpen &&
				state.seenAt !== null && { seenAt: lastSeen(state) }),
		})),
	togglePanel: () => {
		const { panelOpen, setPanelOpen } = useRollStore.getState();
		setPanelOpen(!panelOpen);
	},
	applyFeed: (snapshot) =>
		set((state) => ({
			entries: snapshot.entries.slice().sort(compareFeedEntries),
			outbox: withoutArrived(state.outbox, snapshot.entries),
			results: Object.fromEntries(
				Object.entries(snapshot.results).map(([id, result]) => [
					id,
					preserveRollDetails(result, state.results[id]),
				]),
			),
			sessionId: snapshot.sessionId,
			sessionStartedAt: snapshot.sessionStartedAt,
			sessionNumber: snapshot.sessionNumber,
			status: "ready",
			seenAt: state.seenAt ?? lastSeen(snapshot),
			// Entrou antes de a sessão existir: todo sussurro dela é novo.
			seenWhisperAt:
				state.seenWhisperAt ??
				(snapshot.sessionId === null ? lastSeen(snapshot) : null),
		})),
	reset: () =>
		set({
			entries: [],
			results: emptyResults,
			outbox: [],
			members: [],
			whispers: "unknown",
			status: "idle",
			panelOpen: false,
			seenAt: null,
			seenWhisperAt: null,
			seenKey: null,
			sessionId: null,
			sessionStartedAt: null,
			sessionNumber: null,
		}),
}));

useRollStore.subscribe((state, previous) =>
	syncSavedOutbox(state.outbox, previous.outbox),
);

useRollStore.subscribe((state, previous) => {
	if (!state.seenKey || state.seenAt === null) return;
	// Com a conversa aberta, o que chega já foi lido.
	const reading = state.panelOpen && state.entries !== previous.entries;
	if (
		!reading &&
		state.seenAt === previous.seenAt &&
		state.seenWhisperAt === previous.seenWhisperAt
	)
		return;
	writeFeedSeen(state.seenKey, {
		at: reading ? lastSeen(state) : state.seenAt,
		whisperAt: state.seenWhisperAt,
	});
});

export const selectRollEntries = (state: RollState) => state.entries;

export const selectOutbox = (state: RollState) => state.outbox;

export const selectFeedMembers = (state: RollState) => state.members;

/** Sem a lista carregada ninguém é barrado: ela pode não ter chegado ainda. */
export function isFeedMember(userId: string): boolean {
	const { members } = useRollStore.getState();
	return (
		!members.length ||
		members.some((member) => member.userId.toLowerCase() === userId)
	);
}

export const selectRollResults = (state: RollState) => state.results;

export const selectRollResult = (rollId: string) => (state: RollState) =>
	state.results[rollId];

/**
 * Falas que chegaram com a conversa fechada. Rolagem não entra: ela já aparece
 * na bandeja de dados. O histórico lido ao entrar na mesa não conta.
 */
export function unseenMessages(
	state: Pick<RollState, "entries" | "seenAt" | "seenWhisperAt" | "panelOpen">,
	userId: string | null | undefined,
	sceneId: string | null,
): TableFeedEntry[] {
	const { seenAt, seenWhisperAt } = state;
	if (state.panelOpen || seenAt === null || !userId) return [];
	return state.entries.filter(
		(entry) =>
			entry.kind !== "roll" &&
			entry.authorId !== userId &&
			Boolean(entry.message) &&
			compareFeedEntries({ createdAt: seenAt }, entry) < 0 &&
			(entry.kind !== "whisper" ||
				(seenWhisperAt !== null &&
					compareFeedEntries({ createdAt: seenWhisperAt }, entry) < 0 &&
					Boolean(entry.recipientIds?.includes(userId)))) &&
			(!sceneId || entry.sceneId === sceneId || entry.sceneId === null),
	);
}
