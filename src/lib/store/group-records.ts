import {
	createRemoteActivity,
	createRemoteEntity,
	deleteRemoteEntity,
	isMissingGroupTable,
	updateRemoteEntity,
} from "../remote-store";
import { entityNameOf, pushLog, remoteErrorMessage } from "./helpers";
import { trackPendingSave } from "./pending-saves";
import type {
	ActivityEntry,
	GroupRecordsStatus,
	PartyLootItem,
	Quest,
	RPGState,
} from "./types";

/**
 * Missões e Mochila do Grupo. Com a tabela no servidor, cada mudança é gravada
 * e desfeita se falhar. Sem ela, fica guardada neste aparelho e sobe sozinha
 * quando o servidor for atualizado.
 */

type GroupRecord = { quest: Quest; partyLoot: PartyLootItem };
type Kind = keyof GroupRecord;
type LocalRecords = { quests: Quest[]; partyLoot: PartyLootItem[] };

const STORE_KEY = { quest: "quests", partyLoot: "partyLoot" } as const;
const localKey = (campaignId: string) => `arkhiveon:grupo:${campaignId}`;
const asList = <T>(value: unknown) =>
	(Array.isArray(value) ? value : []) as T[];

export function readLocalGroupRecords(campaignId: string): LocalRecords {
	try {
		const saved: unknown = JSON.parse(
			localStorage.getItem(localKey(campaignId)) ?? "{}",
		);
		const { quests, partyLoot } = (saved ?? {}) as Partial<LocalRecords>;
		return { quests: asList(quests), partyLoot: asList(partyLoot) };
	} catch {
		return { quests: [], partyLoot: [] };
	}
}

function keepLocal(campaignId: string, records: LocalRecords) {
	try {
		localStorage.setItem(localKey(campaignId), JSON.stringify(records));
	} catch {
		// Sem armazenamento no navegador, vale só até fechar a página.
	}
}

type Get = () => RPGState;
type Set = (
	partial: Partial<RPGState> | ((state: RPGState) => Partial<RPGState>),
) => void;

const withRecord = <K extends Kind>(
	state: RPGState,
	kind: K,
	id: string,
	next: GroupRecord[K] | null,
): Partial<RPGState> => {
	const key = STORE_KEY[kind];
	const list = state[key] as { id: string }[];
	const known = list.some((item) => item.id === id);
	return {
		[key]: !next
			? list.filter((item) => item.id !== id)
			: known
				? list.map((item) => (item.id === id ? next : item))
				: [next, ...list],
	};
};

/**
 * Troca um registro na tela e grava. `previous` e `next` nulos são criação e
 * remoção. Na falha, volta só este registro, e só se ninguém o mudou depois.
 */
export function saveGroupRecord<K extends Kind>(
	get: Get,
	set: Set,
	kind: K,
	previous: GroupRecord[K] | null,
	next: GroupRecord[K] | null,
): void {
	const campaignId = get().activeCampaignId;
	const record = next ?? previous;
	if (!campaignId || !record) return;
	const action: ActivityEntry["action"] = !previous
		? "create"
		: next
			? "update"
			: "delete";
	const log = {
		action,
		entityKind: kind,
		entityId: record.id,
		entityName: entityNameOf(record),
	};
	set((state) => ({
		...withRecord(state, kind, record.id, next),
		activityLog: pushLog(state.activityLog, log),
		syncError: null,
	}));
	const saveHere = () => {
		const { quests, partyLoot } = get();
		keepLocal(campaignId, { quests, partyLoot });
	};
	if (get().groupRecordsStatus === "local") {
		saveHere();
		return;
	}
	const sending =
		action === "create"
			? createRemoteEntity(kind, record, campaignId)
			: action === "update"
				? updateRemoteEntity(kind, record, campaignId)
				: deleteRemoteEntity(kind, record.id);
	void trackPendingSave(Promise.resolve(sending)).then(
		// O histórico é secundário: a falha dele não desfaz o registro.
		() => createRemoteActivity(log, campaignId).catch(() => {}),
		(error: unknown) => {
			if (get().activeCampaignId !== campaignId) return;
			if (isMissingGroupTable(error)) {
				set({ groupRecordsStatus: "local" });
				saveHere();
				return;
			}
			set((state) => {
				const current = (state[STORE_KEY[kind]] as GroupRecord[K][]).find(
					({ id }) => id === record.id,
				);
				const untouched = next ? current === next : !current;
				return {
					...(untouched ? withRecord(state, kind, record.id, previous) : {}),
					activityLog: state.activityLog.filter(
						(entry) => entry.entityId !== record.id || entry.action !== action,
					),
					syncError: remoteErrorMessage(error),
				};
			});
		},
	);
}

/**
 * Junta o que o servidor mandou com o que ficou neste aparelho. `null` em
 * `quests` ou `partyLoot`: o servidor ainda não tem as tabelas.
 */
export function mergeGroupRecords(
	campaignId: string,
	remote: { quests: unknown[] | null; partyLoot: unknown[] | null },
): LocalRecords & { groupRecordsStatus: GroupRecordsStatus } {
	const local = readLocalGroupRecords(campaignId);
	if (!remote.quests || !remote.partyLoot)
		return { ...local, groupRecordsStatus: "local" };
	return {
		quests: remote.quests as Quest[],
		partyLoot: remote.partyLoot as PartyLootItem[],
		groupRecordsStatus: "ready",
	};
}

/** Sobe o que foi criado antes de o servidor ter as tabelas. */
export async function uploadLocalGroupRecords(
	get: Get,
	set: Set,
	campaignId: string,
): Promise<void> {
	const local = readLocalGroupRecords(campaignId);
	const pending = [
		...local.quests.map((record) => ["quest", record] as const),
		...local.partyLoot.map((record) => ["partyLoot", record] as const),
	];
	if (!pending.length) return;
	const left: LocalRecords = { quests: [], partyLoot: [] };
	for (const [kind, record] of pending) {
		try {
			await createRemoteEntity(kind, record, campaignId);
			if (get().activeCampaignId === campaignId)
				set((state) =>
					state[STORE_KEY[kind]].some(({ id }) => id === record.id)
						? {}
						: withRecord(state, kind, record.id, record),
				);
		} catch (error) {
			// 23505: uma tentativa anterior já tinha subido este registro.
			if ((error as { code?: string } | null)?.code === "23505") continue;
			(left[STORE_KEY[kind]] as { id: string }[]).push(record);
		}
	}
	if (left.quests.length || left.partyLoot.length) keepLocal(campaignId, left);
	else localStorage.removeItem(localKey(campaignId));
}
