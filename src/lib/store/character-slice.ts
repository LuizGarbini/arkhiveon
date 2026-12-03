import type { StateCreator } from "zustand";
import { showToast } from "@/components/ui/toast";
import {
	inventoryCategoryFor,
	weaponStatsFromItem,
} from "@/core/rules/item-links";
import { isDeepEqual } from "@/lib/deep-equal";
import {
	createRemoteActivity,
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
		const changes = Object.fromEntries(
			Object.entries(character).filter(
				([key, value]) => !isDeepEqual(value, current[key]),
			),
		) as Partial<Character>;
		if (Object.keys(changes).length === 0) return Promise.resolve();
		const updated = {
			...existing,
			...changes,
			...(changes.sheetLayout
				? { sheetLayout: lockSheetLayoutTitles(changes.sheetLayout) }
				: {}),
			updatedAt: Date.now(),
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
		const state = get();
		const source = state.characters.find((character) => character.id === id);
		const target = state.campaigns.find(
			(campaign) => campaign.id === targetCampaignId,
		);
		const origin = state.campaigns.find(
			(campaign) => campaign.id === state.activeCampaignId,
		);
		if (!source || !origin)
			throw new Error("A ficha de origem não está disponível.");
		if (!target || (target.myRole !== "owner" && target.myRole !== "editor")) {
			throw new Error(
				"Você precisa ser mestre ou co-mestre na campanha de destino.",
			);
		}
		if (isCreationLimitReached(state)) {
			throw new Error(
				`Limite de registros atingido (${FREE_CREATION_LIMIT}). Faça upgrade para o plano Pro.`,
			);
		}

		const sameWorld = Boolean(
			origin.worldId && origin.worldId === target.worldId,
		);
		const itemsById = new Map(state.items.map((item) => [item.id, item]));
		const now = Date.now();
		const transferred: Character = {
			...source,
			id: crypto.randomUUID(),
			createdAt: now,
			updatedAt: now,
			createdBy: undefined,
			sheetLayout: normalizeSheetLayout(source),
			familyRelations: [],
			entityLinks: [],
			sharedWith: [],
			imageAssetId: sameWorld ? source.imageAssetId : undefined,
			inventoryList: source.inventoryList?.map((entry) => {
				if (!entry.campaignItemId) return entry;
				const item = itemsById.get(entry.campaignItemId);
				if (
					sameWorld &&
					item?.worldId === target.worldId &&
					(item.visibility !== "master_secret" || target.myRole === "owner") &&
					(item.publicationScope === "global" ||
						item.campaignIds?.includes(targetCampaignId))
				)
					return entry;

				const {
					campaignItemId: _itemId,
					isAttuned: _attuned,
					slot: _slot,
					...local
				} = entry;
				if (!item || item.visibility === "master_secret") return local;
				return {
					...local,
					name: item.name,
					category: inventoryCategoryFor(item),
					description:
						local.description ||
						[item.description, item.stats, item.properties]
							.filter(Boolean)
							.join("\n\n") ||
						undefined,
					weapon:
						weaponStatsFromItem(item, entry.proficient !== false) ??
						local.weapon,
				};
			}),
		};
		const log = {
			action: "create" as const,
			entityKind: "character" as const,
			entityId: transferred.id,
			entityName: entityNameOf(transferred),
		};
		set({ syncError: null });
		try {
			await createRemoteEntity("character", transferred, targetCampaignId);
		} catch (error) {
			set({ syncError: remoteErrorMessage(error) });
			throw error;
		}
		set((current) => {
			const showCopy =
				current.activeCampaignId === targetCampaignId &&
				!current.characters.some(({ id }) => id === transferred.id);
			return {
				globalRecordsCount: current.globalRecordsCount + 1,
				...(showCopy
					? {
							characters: [...current.characters, transferred],
							activityLog: pushLog(current.activityLog, log),
						}
					: {}),
			};
		});
		try {
			await createRemoteActivity(log, targetCampaignId);
		} catch (error) {
			console.warn(
				"A cópia da ficha foi salva, mas o histórico não foi atualizado.",
				error,
			);
		}
		return transferred;
	},
});
