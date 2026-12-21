import type { StateCreator } from "zustand";
import { showToast } from "@/components/ui/toast";
import { withLevelReview } from "@/core/rules/level-up";
import { isDeepEqual } from "@/lib/deep-equal";
import {
	type CharacterCreateOutcome,
	createRemoteActivity,
	createRemoteCharacterOnce,
	createRemoteEntity,
	deleteRemoteEntity,
	updateRemoteCharacterPatch,
	updateRemoteEntity,
} from "../remote-store";
import {
	createDefaultSheetLayout,
	lockSheetLayoutTitles,
	normalizeSheetLayout,
} from "../sheet-modules";
import { stampCharacterSave } from "./character-echo";
import {
	entityNameOf,
	generateEntry,
	isNetworkError,
	pushLog,
	remoteErrorMessage,
} from "./helpers";
import { trackPendingSave } from "./pending-saves";
import { FREE_CREATION_LIMIT, isCreationLimitReached } from "./sync-slice";
import type { Character, CharacterUpdateOptions, RPGState } from "./types";

const OFFLINE_SAVE_MESSAGE =
	"A ficha não foi salva. Verifique a conexão e tente de novo.";

/** Sem resposta neste prazo, a tela libera o reenvio (o id é o mesmo). */
export const CREATE_CHARACTER_TIMEOUT_MS = 20_000;

export interface CreateCharacterResult {
	character: Character;
	outcome: CharacterCreateOutcome;
}

/** Criações em voo por id: dois toques esperam o mesmo envio. */
const creationsInFlight = new Map<string, Promise<CreateCharacterResult>>();

/** Motivo da falha em linguagem de mesa; a tela mantém o formulário. */
function createFailureMessage(error: unknown): string {
	if (isNetworkError(error)) {
		return "Sem conexão com o servidor. A ficha ainda não foi confirmada.";
	}
	const message = remoteErrorMessage(error);
	if (/row-level security/i.test(message)) {
		return "Sua conta não tem permissão para criar fichas nesta campanha. Peça ao mestre para criar ou para conferir seu papel.";
	}
	return message;
}

function withCreateTimeout<T>(pending: Promise<T>): Promise<T> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const timeout = new Promise<never>((_, reject) => {
		timer = setTimeout(
			() =>
				reject(
					new Error(
						"O servidor demorou a responder e a ficha ainda não foi confirmada.",
					),
				),
			CREATE_CHARACTER_TIMEOUT_MS,
		);
	});
	return Promise.race([pending, timeout]).finally(() => clearTimeout(timer));
}

/** A promise rejeita para quem espera, e não vira rejeição solta para quem ignora. */
function settleSave(pending: Promise<void>): Promise<void> {
	void pending.catch(() => {});
	return pending;
}

export const characterDefaults: Omit<Character, "id" | "createdAt"> = {
	system: "dnd5e",
	characterName: "",
	playerName: "",
	race: "",
	class: "",
	subclass: "",
	background: "",
	alignment: "",
	level: 1,
	xp: 0,
	age: "",
	height: "",
	weight: "",
	eyes: "",
	hair: "",
	skin: "",
	appearance: "",
	strength: 10,
	dexterity: 10,
	constitution: 10,
	intelligence: 10,
	wisdom: 10,
	charisma: 10,
	power: 10,
	size: 10,
	education: 10,
	sanity: 0,
	sanityMax: 0,
	health: 10,
	healthMax: 10,
	tempHealth: 0,
	armorClass: 10,
	initiative: 0,
	speed: 9,
	proficiencyBonus: 2,
	hitDice: "",
	deathSaves: { successes: 0, failures: 0 },
	title: "",
	nickname: "",
	savingThrows: "",
	savingThrowProficiencies: {},
	skills: "",
	skillProficiencies: {},
	languages: "",
	proficiencies: "",
	spellcastingClass: "",
	spellAbility: "",
	spellSaveDc: 0,
	spellAttackBonus: 0,
	spells: "",
	spellSlots: "",
	equipment: "",
	currency: "",
	personalityTraits: "",
	ideals: "",
	bonds: "",
	flaws: "",
	notes: "",
	imageUrl: "",
	share: "table",
	sharedWith: [],
	sheetLayout: createDefaultSheetLayout("dnd5e"),
	familyRelations: [],
	entityLinks: [],
	systemAttributes: {},
	systemFields: {},
	spellsList: [],
	featsList: [],
};

export interface CharacterSlice {
	characters: Character[];
	addCharacter: (
		character: Partial<Omit<Character, "id" | "createdAt">>,
	) => Character;
	/**
	 * Cria a ficha e só resolve depois da confirmação do servidor. `id` é do
	 * rascunho: repetir com o mesmo id nunca cria uma segunda ficha. Rejeita com
	 * mensagem pronta para a tela.
	 */
	createCharacter: (
		id: string,
		character: Partial<Omit<Character, "id" | "createdAt">>,
	) => Promise<CreateCharacterResult>;
	updateCharacter: (
		id: string,
		character: Partial<Character>,
		options?: CharacterUpdateOptions,
	) => Promise<void>;
	removeCharacter: (id: string) => void;
	transferCharacterToCampaign: (
		id: string,
		targetCampaignId: string,
	) => Promise<Character | null>;
	customTemplates: import("./types").CustomTemplate[];
	addTemplate: (template: import("./types").CustomTemplate) => void;
	updateTemplate: (
		id: string,
		template: Partial<import("./types").CustomTemplate>,
	) => void;
	removeTemplate: (id: string) => void;
}

export const createCharacterSlice: StateCreator<
	RPGState,
	[],
	[],
	CharacterSlice
> = (set, get) => ({
	characters: [],
	customTemplates: [],
	addTemplate: (template) => {
		const campaignId = get().activeCampaignId;
		if (!campaignId) {
			set({ syncError: "Nenhuma campanha ativa para adicionar template." });
			return;
		}
		const log = {
			action: "create" as const,
			entityKind: "customTemplate" as const,
			entityId: template.id,
			entityName: entityNameOf(template),
		};
		const originalTemplates = get().customTemplates;
		set((state) => ({
			customTemplates: [...state.customTemplates, template],
			activityLog: pushLog(state.activityLog, log),
			syncError: null,
		}));
		void Promise.all([
			createRemoteEntity("customTemplate", template, campaignId),
			createRemoteActivity(log, campaignId),
		]).catch((error) => {
			set((state) => ({
				customTemplates: originalTemplates,
				activityLog: state.activityLog.filter(
					(l) => l.entityId !== template.id,
				),
				syncError: remoteErrorMessage(error),
			}));
		});
	},
	updateTemplate: (id, template) => {
		const campaignId = get().activeCampaignId;
		if (!campaignId) {
			set({ syncError: "Nenhuma campanha ativa para atualizar template." });
			return;
		}
		const originalTemplates = get().customTemplates;
		const existing = originalTemplates.find((t) => t.id === id);
		if (!existing) return;
		const updated = { ...existing, ...template };
		const log = {
			action: "update" as const,
			entityKind: "customTemplate" as const,
			entityId: id,
			entityName: entityNameOf(updated),
		};
		set((state) => ({
			customTemplates: state.customTemplates.map((t) =>
				t.id === id ? updated : t,
			),
			activityLog: pushLog(state.activityLog, log),
			syncError: null,
		}));
		void Promise.all([
			updateRemoteEntity("customTemplate", updated, campaignId),
			createRemoteActivity(log, campaignId),
		]).catch((error) => {
			set((state) => ({
				customTemplates: originalTemplates,
				activityLog: state.activityLog.filter(
					(l) => !(l.entityId === id && l.action === "update"),
				),
				syncError: remoteErrorMessage(error),
			}));
		});
	},
	removeTemplate: (id) => {
		const campaignId = get().activeCampaignId;
		if (!campaignId) {
			set({ syncError: "Nenhuma campanha ativa para remover template." });
			return;
		}
		const originalTemplates = get().customTemplates;
		const existing = originalTemplates.find((t) => t.id === id);
		if (!existing) return;
		const log = {
			action: "delete" as const,
			entityKind: "customTemplate" as const,
			entityId: id,
			entityName: entityNameOf(existing),
		};
		set((state) => ({
			customTemplates: state.customTemplates.filter((t) => t.id !== id),
			activityLog: pushLog(state.activityLog, log),
			syncError: null,
		}));
		void Promise.all([
			deleteRemoteEntity("customTemplate", id),
			createRemoteActivity(log, campaignId),
		]).catch((error) => {
			set((state) => ({
				customTemplates: originalTemplates,
				activityLog: state.activityLog.filter(
					(l) => !(l.entityId === id && l.action === "delete"),
				),
				syncError: remoteErrorMessage(error),
			}));
		});
	},
	addCharacter: (character) => {
		const campaignId = get().activeCampaignId;
		if (!campaignId) {
			set({ syncError: "Nenhuma campanha ativa para criar personagem." });
			return {} as Character;
		}
		if (isCreationLimitReached(get())) {
			set({
				syncError: `Limite de registros atingido (${FREE_CREATION_LIMIT}). Faça upgrade para o plano Pro.`,
			});
			return {} as Character;
		}
		const created = generateEntry(characterDefaults, {
			...character,
			sheetLayout:
				character.sheetLayout ??
				createDefaultSheetLayout(character.system ?? characterDefaults.system),
		}) as Character;
		const log = {
			action: "create" as const,
			entityKind: "character" as const,
			entityId: created.id,
			entityName: entityNameOf(created),
		};
		const originalCharacters = get().characters;
		const originalCount = get().globalRecordsCount;
		set((state) => ({
			characters: [...state.characters, created],
			activityLog: pushLog(state.activityLog, log),
			globalRecordsCount: state.globalRecordsCount + 1,
			syncError: null,
		}));
		void Promise.all([
			createRemoteEntity("character", created, campaignId),
			createRemoteActivity(log, campaignId),
		]).catch((error) => {
			set((state) => ({
				characters: originalCharacters,
				globalRecordsCount: originalCount,
				activityLog: state.activityLog.filter((l) => l.entityId !== created.id),
				syncError: remoteErrorMessage(error),
			}));
		});
		return created;
	},
	createCharacter: (id, character) => {
		const running = creationsInFlight.get(id);
		if (running) return running;

		const campaignId = get().activeCampaignId;
		if (!campaignId) {
			return Promise.reject(
				new Error("Escolha uma campanha antes de criar a ficha."),
			);
		}
		const alreadyHere = get().characters.some((c) => c.id === id);
		if (!alreadyHere && isCreationLimitReached(get())) {
			const message = `Limite de registros atingido (${FREE_CREATION_LIMIT}). Faça upgrade para o plano Pro.`;
			set({ syncError: message });
			return Promise.reject(new Error(message));
		}

		const draft: Character = {
			...generateEntry(characterDefaults, {
				...character,
				sheetLayout:
					character.sheetLayout ??
					createDefaultSheetLayout(
						character.system ?? characterDefaults.system,
					),
			}),
			id,
		};

		const creation = trackPendingSave(
			withCreateTimeout(createRemoteCharacterOnce(draft, campaignId)),
		)
			.then(({ entity, outcome }) => {
				// Trocou de campanha ou de conta no meio: a ficha está salva, mas não
				// pertence à lista que está na tela.
				if (get().activeCampaignId === campaignId) {
					const log = {
						action: "create" as const,
						entityKind: "character" as const,
						entityId: id,
						entityName: entityNameOf(entity),
					};
					set((state) => {
						const known = state.characters.some((c) => c.id === id);
						return {
							characters: known
								? state.characters.map((c) => (c.id === id ? entity : c))
								: [...state.characters, entity],
							globalRecordsCount: state.globalRecordsCount + (known ? 0 : 1),
							activityLog: pushLog(state.activityLog, log),
						};
					});
					// O histórico é secundário: a falha dele não desfaz a ficha.
					void createRemoteActivity(log, campaignId).catch((error: unknown) => {
						console.warn(
							"Não foi possível registrar a criação da ficha.",
							error instanceof Error ? error.name : "Error",
						);
					});
				}
				return { character: entity, outcome };
			})
			.catch((error: unknown) => {
				throw new Error(createFailureMessage(error));
			})
			.finally(() => creationsInFlight.delete(id));
		creationsInFlight.set(id, creation);
		return creation;
	},
	updateCharacter: (id, character, options) => {
		const campaignId = get().activeCampaignId;
		if (!campaignId) {
			const message = "Nenhuma campanha ativa para atualizar personagem.";
			set({ syncError: message });
			return settleSave(Promise.reject(new Error(message)));
		}
		const originalCharacters = get().characters;
		const existing = originalCharacters.find((c) => c.id === id);
		if (!existing) return Promise.resolve();
		// Rede de segurança: só vai pro banco o que difere da cópia local.
		// Uma tela que mande a ficha inteira não regrava campos intocados.
		const current = existing as unknown as Record<string, unknown>;
		const changes = withLevelReview(
			existing,
			Object.fromEntries(
				Object.entries(character).filter(
					([key, value]) => !isDeepEqual(value, current[key]),
				),
			) as Partial<Character>,
		);
		if (Object.keys(changes).length === 0) return Promise.resolve();
		const updated = {
			...existing,
			...changes,
			...(changes.sheetLayout
				? { sheetLayout: lockSheetLayoutTitles(changes.sheetLayout) }
				: {}),
			updatedAt: stampCharacterSave(id),
		};
		const log = {
			action: "update" as const,
			entityKind: "character" as const,
			entityId: id,
			entityName: entityNameOf(updated),
		};
		set((state) => ({
			characters: state.characters.map((c) => (c.id === id ? updated : c)),
			activityLog: pushLog(state.activityLog, log),
			syncError: null,
		}));
		const patch: Record<string, unknown> = {
			...changes,
			...(changes.sheetLayout ? { sheetLayout: updated.sheetLayout } : {}),
			updatedAt: updated.updatedAt,
		};
		const asPlayer =
			get().campaigns.find((campaign) => campaign.id === campaignId)?.myRole ===
			"viewer";
		const pending = trackPendingSave(
			asPlayer
				? updateRemoteCharacterPatch(updated, patch, campaignId, true)
				: updateRemoteCharacterPatch(updated, patch, campaignId),
		)
			.then((saved) => {
				// Adota a versão mesclada do banco (traz o que outra pessoa salvou
				// enquanto esta cópia estava desatualizada), sem pisar numa edição
				// local mais nova que chegou nesse meio-tempo.
				set((state) => ({
					characters: state.characters.map((c) =>
						c.id === id && c.updatedAt === updated.updatedAt ? saved : c,
					),
				}));
				// A ficha já está gravada. Falha no histórico não desfaz o save:
				// rejeitar mostraria erro falso e levaria a reenviar.
				return createRemoteActivity(log, campaignId).then(
					() => undefined,
					(error: unknown) => {
						const name =
							error instanceof Error && error.name ? error.name : "Error";
						console.warn(
							"Não foi possível registrar a atividade da ficha.",
							name,
						);
					},
				);
			})
			.catch((error: unknown) => {
				const offline = isNetworkError(error);
				const message = remoteErrorMessage(error);
				// Reverte só esta ficha; não descarta mudanças de outras fichas.
				set((state) => ({
					characters: state.characters.map((c) =>
						c.id === id && c.updatedAt === updated.updatedAt ? existing : c,
					),
					activityLog: state.activityLog.filter(
						(l) => !(l.entityId === id && l.action === "update"),
					),
					// Sem rede, ou save quiet: o aviso fica no toast ou no campo.
					// Não acende o banner global "Falha ao sincronizar".
					syncError: offline || options?.quiet ? state.syncError : message,
				}));
				const friendly = offline
					? OFFLINE_SAVE_MESSAGE
					: message.trim() || "A ficha não foi salva";
				if (!options?.quiet) {
					if (offline) {
						showToast("error", {
							title: friendly,
							action: {
								label: "Tentar de novo",
								onClick: () => {
									void get().updateCharacter(id, changes);
								},
							},
						});
					} else {
						showToast("error", {
							title: "A ficha não foi salva",
							description: message,
						});
					}
				}
				throw new Error(friendly);
			});
		return settleSave(pending);
	},
	removeCharacter: (id) => {
		const campaignId = get().activeCampaignId;
		if (!campaignId) {
			set({ syncError: "Nenhuma campanha ativa para remover personagem." });
			return;
		}
		const originalCharacters = get().characters;
		const existing = originalCharacters.find((c) => c.id === id);
		if (!existing) return;
		const log = {
			action: "delete" as const,
			entityKind: "character" as const,
			entityId: id,
			entityName: entityNameOf(existing),
		};
		const originalCount = get().globalRecordsCount;
		set((state) => ({
			characters: state.characters.filter((c) => c.id !== id),
			activityLog: pushLog(state.activityLog, log),
			globalRecordsCount: Math.max(0, state.globalRecordsCount - 1),
			syncError: null,
		}));
		void Promise.all([
			deleteRemoteEntity("character", id),
			createRemoteActivity(log, campaignId),
		]).catch((error) => {
			set((state) => ({
				characters: originalCharacters,
				globalRecordsCount: originalCount,
				activityLog: state.activityLog.filter(
					(l) => !(l.entityId === id && l.action === "delete"),
				),
				syncError: remoteErrorMessage(error),
			}));
		});
	},
	transferCharacterToCampaign: async (id, targetCampaignId) => {
		const source = get().characters.find((character) => character.id === id);
		if (!source) return null;

		if (isCreationLimitReached(get())) {
			set({
				syncError: `Limite de registros atingido (${FREE_CREATION_LIMIT}). Faça upgrade para o plano Pro.`,
			});
			return null;
		}

		const now = Date.now();
		const transferred: Character = {
			...source,
			id: crypto.randomUUID(),
			createdAt: now,
			updatedAt: now,
			sheetLayout: normalizeSheetLayout(source),
			familyRelations: [],
			entityLinks: [],
		};
		const log = {
			action: "create" as const,
			entityKind: "character" as const,
			entityId: transferred.id,
			entityName: entityNameOf(transferred),
		};
		const activeCampaignId = get().activeCampaignId;
		const isActiveCampaign = activeCampaignId === targetCampaignId;
		const originalCharacters = get().characters;
		const originalCount = get().globalRecordsCount;

		if (isActiveCampaign) {
			set((state) => ({
				characters: [...state.characters, transferred],
				activityLog: pushLog(state.activityLog, log),
				globalRecordsCount: state.globalRecordsCount + 1,
				syncError: null,
			}));
		} else {
			set({ syncError: null });
		}

		try {
			await Promise.all([
				createRemoteEntity("character", transferred, targetCampaignId),
				createRemoteActivity(log, targetCampaignId),
			]);
			if (!isActiveCampaign) {
				set((state) => ({
					globalRecordsCount: state.globalRecordsCount + 1,
				}));
			}
			return transferred;
		} catch (error) {
			if (isActiveCampaign) {
				set((state) => ({
					characters: originalCharacters,
					globalRecordsCount: originalCount,
					activityLog: state.activityLog.filter(
						(l) => l.entityId !== transferred.id,
					),
					syncError: remoteErrorMessage(error),
				}));
			} else {
				set({ syncError: remoteErrorMessage(error) });
			}
			throw error;
		}
	},
});
