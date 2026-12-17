import { create } from "zustand";
import { clearDraft, readDraft, writeDraft } from "@/lib/form-draft";
import { nextSessionNumber } from "@/lib/sessions";
import { useRPGStore } from "@/lib/store";
import { sessionDefaults } from "@/lib/store/session-slice";
import {
	FREE_CREATION_LIMIT,
	isCreationLimitReached,
} from "@/lib/store/sync-slice";
import type { LootDelivery } from "@/lib/store/types";
import { closeSession, loadSessionFindings } from "./close-session";
import { useCombatStore } from "./combat-store";
import { useRollStore } from "./roll-store";
import {
	describeRewards,
	draftSession,
	planDeliveries,
	seatedCharacters,
	tonight,
	type XpAward,
} from "./session-draft";
import { useVTTStore } from "./vtt-store";

const FORM_ID = "encerrar-sessao";
/** As pistas enriquecem o rascunho, mas não seguram a abertura da tela. */
const FINDINGS_TIMEOUT_MS = 2500;

/** O que o mestre confere antes de gravar. Vive no rascunho deste navegador. */
export interface CloseSessionForm {
	/** Id da crônica: repetir o envio com ele nunca entrega duas vezes. */
	sessionId: string;
	/** Chat a que o rascunho pertence. Chat novo, rascunho novo. */
	feedSessionId: string | null;
	title: string;
	number: string;
	date: string;
	duration: string;
	attendees: string[];
	summary: string;
	cliffhanger: string;
	events: string;
	/** Só mestre e co-mestre leem. Rascunho antigo não tem o campo. */
	dmNotes?: string;
	xp: string;
	/** XP próprio de uma ficha; sem entrada, vale o `xp` de todos. */
	xpBy: Record<string, string>;
	/** Saque -> "" (fica na mochila), "dividir" ou a ficha. */
	loot: Record<string, string>;
}

interface CloseSessionState {
	campaignId: string | null;
	form: CloseSessionForm | null;
	resumed: boolean;
	saving: boolean;
	error: string | null;
	/** Crônica que já encerrou esta sessão, se o servidor recusou por isso. */
	closedId: string | null;
	savedNumber: number | null;
	/** A última gravação levou XP ou tesouro para alguma ficha. */
	rewarded: boolean;
	open: (campaignId: string) => Promise<void>;
	restart: () => Promise<void>;
	close: () => void;
	patch: (changes: Partial<CloseSessionForm>) => void;
	submit: () => Promise<void>;
}

const wholeNumber = (text: string) => {
	const value = Math.floor(Number(text.trim().replaceAll(".", "")));
	return Number.isFinite(value) && value > 0 ? value : 0;
};

export function rewardsOf(form: CloseSessionForm): {
	awards: XpAward[];
	deliveries: LootDelivery[];
} {
	const { partyLoot, characters } = useRPGStore.getState();
	const present = form.attendees.filter((id) =>
		characters.some((character) => character.id === id),
	);
	return {
		awards: present.flatMap((characterId) => {
			const xp = wholeNumber(form.xpBy[characterId] ?? form.xp);
			return xp ? [{ characterId, xp }] : [];
		}),
		deliveries: planDeliveries(
			partyLoot.filter(({ isClaimed }) => !isClaimed),
			form.loot,
			present,
		),
	};
}

async function newForm(): Promise<CloseSessionForm> {
	const { characters, quests, sessions } = useRPGStore.getState();
	const { entries, results, members, sessionId } = useRollStore.getState();
	const { tokens, scenes, onlineUsers } = useVTTStore.getState();
	const staffIds = new Set(
		members.filter(({ role }) => role !== "viewer").map(({ userId }) => userId),
	);
	const since = tonight(entries)[0]?.createdAt;
	const findings = since
		? await Promise.race([
				loadSessionFindings(
					since,
					scenes.map(({ id }) => id),
				).catch(() => []),
				new Promise<[]>((resolve) =>
					setTimeout(() => resolve([]), FINDINGS_TIMEOUT_MS),
				),
			])
		: [];
	return {
		sessionId: crypto.randomUUID(),
		feedSessionId: sessionId,
		title: "",
		number: String(nextSessionNumber(sessions)),
		summary: "",
		cliffhanger: "",
		xp: "",
		xpBy: {},
		loot: {},
		...draftSession({
			entries,
			results,
			characters,
			tokens,
			quests,
			findings,
			staffIds,
			seated: seatedCharacters({
				characters,
				tokens,
				staffIds,
				onlineIds: new Set(onlineUsers.map(({ userId }) => userId)),
				fightingTokenIds: new Set(
					useCombatStore.getState().combatants.map(({ tokenId }) => tokenId),
				),
			}),
			now: new Date(),
		}),
	};
}

const idle = {
	form: null,
	resumed: false,
	saving: false,
	error: null,
	closedId: null,
	savedNumber: null,
	rewarded: false,
};

export const useCloseSession = create<CloseSessionState>((set, get) => ({
	...idle,
	campaignId: null,
	open: async (campaignId) => {
		set({ ...idle, campaignId });
		const draft = readDraft<CloseSessionForm>(FORM_ID, campaignId);
		const usable =
			draft &&
			draft.feedSessionId === useRollStore.getState().sessionId &&
			!useRPGStore.getState().sessions.some(({ id }) => id === draft.sessionId);
		if (usable) {
			set({ form: draft, resumed: true });
			return;
		}
		const form = await newForm();
		if (get().campaignId === campaignId && !get().form) set({ form });
	},
	restart: async () => {
		const { campaignId, saving } = get();
		if (!campaignId || saving) return;
		clearDraft(FORM_ID, campaignId);
		await get().open(campaignId);
	},
	close: () => {
		if (!get().saving) set({ ...idle, campaignId: null });
	},
	patch: (changes) => {
		const { form, campaignId, saving } = get();
		if (!form || saving) return;
		const next = { ...form, ...changes };
		writeDraft(FORM_ID, campaignId, next);
		set({ form: next, error: null });
	},
	submit: async () => {
		const { campaignId, form, saving } = get();
		if (!campaignId || !form || saving) return;
		const store = useRPGStore.getState();
		const title = form.title.trim();
		if (!title) {
			set({ error: "Dê um título à sessão." });
			return;
		}
		if (isCreationLimitReached(store)) {
			set({
				error: `Limite de registros atingido (${FREE_CREATION_LIMIT}). Nada foi gravado.`,
			});
			return;
		}
		set({ saving: true, error: null, closedId: null });
		const nameOf = (id: string) =>
			store.characters.find((character) => character.id === id)
				?.characterName || "Personagem";
		const { awards, deliveries } =
			store.groupRecordsStatus === "ready"
				? rewardsOf(form)
				: { awards: [], deliveries: [] };
		const { xpAwarded, loot } = describeRewards(
			awards,
			deliveries,
			store.partyLoot,
			nameOf,
		);
		// Guardado antes de enviar: se a aba fechar, a repetição usa o mesmo id.
		writeDraft(FORM_ID, campaignId, form);
		const result = await closeSession(
			campaignId,
			{
				...sessionDefaults,
				id: form.sessionId,
				createdAt: Date.now(),
				title,
				number: wholeNumber(form.number) || nextSessionNumber(store.sessions),
				date: form.date.trim(),
				duration: form.duration.trim(),
				attendees: form.attendees.map(nameOf).join(", "),
				summary: form.summary.trim(),
				cliffhanger: form.cliffhanger.trim(),
				keyEvents: form.events.trim(),
				dmNotes: form.dmNotes?.trim() ?? "",
				feedSessionId: form.feedSessionId,
				xpAwarded,
				loot,
			},
			awards,
			deliveries,
		).catch(() => ({
			ok: false as const,
			message: "Não foi possível encerrar agora. Tente de novo.",
		}));
		if (!result.ok) {
			const { closedId = null, feedSessionId } =
				"closedId" in result || "feedSessionId" in result ? result : {};
			const next =
				feedSessionId === undefined ? form : { ...form, feedSessionId };
			writeDraft(FORM_ID, campaignId, next);
			set({ saving: false, error: result.message, closedId, form: next });
			return;
		}
		clearDraft(FORM_ID, campaignId);
		useRPGStore.setState((state) => ({
			globalRecordsCount: state.globalRecordsCount + 1,
		}));
		set({
			saving: false,
			savedNumber: result.number,
			rewarded: awards.length + deliveries.length > 0,
		});
	},
}));
