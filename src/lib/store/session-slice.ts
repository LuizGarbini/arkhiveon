import type { StateCreator } from "zustand";
import {
	createRemoteActivity,
	createRemoteEntity,
	deleteRemoteEntity,
	updateRemoteEntity,
} from "../remote-store";
import {
	entityNameOf,
	generateEntry,
	isNetworkError,
	pushLog,
	remoteErrorMessage,
} from "./helpers";
import { FREE_CREATION_LIMIT, isCreationLimitReached } from "./sync-slice";
import type { RPGState, Session } from "./types";

export const sessionDefaults: Omit<Session, "id" | "createdAt"> = {
	title: "",
	number: 1,
	date: "",
	inGameDate: "",
	duration: "",
	location: "",
	attendees: "",
	npcsPresent: "",
	locationsVisited: "",
	summary: "",
	keyEvents: "",
	combatLog: "",
	loot: "",
	xpAwarded: "",
	cliffhanger: "",
	dmNotes: "",
	mood: "",
	entityLinks: [],
};

export interface SessionSlice {
	sessions: Session[];
	/** Resolvem só depois do banco. Rejeitam com o motivo, já em português. */
	addSession: (
		session: Partial<Omit<Session, "id" | "createdAt">>,
	) => Promise<Session>;
	updateSession: (id: string, session: Partial<Session>) => Promise<void>;
	removeSession: (id: string) => void;
}

const NO_CAMPAIGN = "Escolha uma campanha antes de salvar a sessão.";

function sessionSaveMessage(error: unknown): string {
	if (isNetworkError(error))
		return "Sem conexão. Seu texto continua aqui: tente de novo quando a internet voltar.";
	if ((error as { code?: string } | null)?.code === "42501")
		return "Só o mestre e os co-mestres podem mudar as sessões desta campanha.";
	return "Não foi possível salvar agora. Seu texto continua aqui: tente de novo.";
}

/** O histórico é um extra: se ele falhar, a sessão salva continua salva. */
function logActivity(
	log: Parameters<typeof createRemoteActivity>[0],
	campaignId: string,
) {
	void createRemoteActivity(log, campaignId).catch(() => undefined);
}

export const createSessionSlice: StateCreator<
	RPGState,
	[],
	[],
	SessionSlice
> = (set, get) => ({
	sessions: [],
	addSession: async (session) => {
		const campaignId = get().activeCampaignId;
		if (!campaignId) throw new Error(NO_CAMPAIGN);
		if (isCreationLimitReached(get()))
			throw new Error(
				`Limite de registros atingido (${FREE_CREATION_LIMIT}). Faça upgrade para o plano Pro.`,
			);
		const created = generateEntry(sessionDefaults, session) as Session;
		const log = {
			action: "create" as const,
			entityKind: "session" as const,
			entityId: created.id,
			entityName: entityNameOf(created),
		};
		set((state) => ({
			sessions: [...state.sessions, created],
			activityLog: pushLog(state.activityLog, log),
			globalRecordsCount: state.globalRecordsCount + 1,
			syncError: null,
		}));
		try {
			await createRemoteEntity("session", created, campaignId);
		} catch (error) {
			set((state) => ({
				sessions: state.sessions.filter((item) => item.id !== created.id),
				globalRecordsCount: Math.max(0, state.globalRecordsCount - 1),
				activityLog: state.activityLog.filter((l) => l.entityId !== created.id),
			}));
			throw new Error(sessionSaveMessage(error));
		}
		logActivity(log, campaignId);
		return created;
	},
	updateSession: async (id, session) => {
		const campaignId = get().activeCampaignId;
		if (!campaignId) throw new Error(NO_CAMPAIGN);
		const existing = get().sessions.find((s) => s.id === id);
		if (!existing)
			throw new Error("Esta sessão foi removida. Copie o texto antes de sair.");
		const updated = { ...existing, ...session, updatedAt: Date.now() };
		const log = {
			action: "update" as const,
			entityKind: "session" as const,
			entityId: id,
			entityName: entityNameOf(updated),
		};
		const previousLog = get().activityLog;
		set((state) => ({
			sessions: state.sessions.map((s) => (s.id === id ? updated : s)),
			activityLog: pushLog(state.activityLog, log),
			syncError: null,
		}));
		try {
			await updateRemoteEntity(
				"session",
				{
					...updated,
					// O banco só troca a nota do mestre quando foi ela que mudou. Se a
					// nota ainda não chegou aqui, vai sem a marca: o banco nunca apaga.
					dmNotesChanged:
						existing.dmNotes === undefined
							? undefined
							: updated.dmNotes !== existing.dmNotes,
				},
				campaignId,
			);
		} catch (error) {
			set((state) => ({
				sessions: state.sessions.map((s) => (s === updated ? existing : s)),
				activityLog: previousLog,
			}));
			throw new Error(sessionSaveMessage(error));
		}
		logActivity(log, campaignId);
	},
	removeSession: (id) => {
		const campaignId = get().activeCampaignId;
		if (!campaignId) {
			set({ syncError: "Nenhuma campanha ativa para remover sessão." });
			return;
		}
		const originalSessions = get().sessions;
		const existing = originalSessions.find((s) => s.id === id);
		if (!existing) return;
		const log = {
			action: "delete" as const,
			entityKind: "session" as const,
			entityId: id,
			entityName: entityNameOf(existing),
		};
		const originalCount = get().globalRecordsCount;
		set((state) => ({
			sessions: state.sessions.filter((s) => s.id !== id),
			activityLog: pushLog(state.activityLog, log),
			globalRecordsCount: Math.max(0, state.globalRecordsCount - 1),
			syncError: null,
		}));
		void Promise.all([
			deleteRemoteEntity("session", id),
			createRemoteActivity(log, campaignId),
		]).catch((error) => {
			set((state) => ({
				sessions: originalSessions,
				globalRecordsCount: originalCount,
				activityLog: state.activityLog.filter(
					(l) => !(l.entityId === id && l.action === "delete"),
				),
				syncError: remoteErrorMessage(error),
			}));
		});
	},
});
