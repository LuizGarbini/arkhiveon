import {
	createNavigationContainerRef,
	type NavigatorScreenParams,
	useNavigation,
} from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { Kind, WorldKind } from "./entities";

export type TabParams = {
	Painel: undefined;
	Personagens: undefined;
	Mesa: undefined;
	Sessoes: undefined;
	Mundo: undefined;
};

export type StackParams = {
	Tabs: NavigatorScreenParams<TabParams> | undefined;
	/** `tab`: abre direto numa aba da ficha. */
	Sheet: { id: string; tab?: "combat" | "magic" | "bag" };
	Hp: { id: string } | { tokenId: string; sceneId: string };
	/** Mesa: `sceneId` só para o mestre espiar uma cena que não está em jogo. */
	Table: { sceneId?: string } | undefined;
	Conditions: { tokenId: string; sceneId: string };
	TableDice: { sceneId: string; characterId?: string };
	TableAttack: { sceneId: string; characterId: string };
	TableMenu: { sceneId: string };
	TableAdd: { sceneId: string; x: number; y: number };
	NewCharacter: undefined;
	EditCharacter: { id: string };
	InventoryItem: { characterId: string; entryId?: string };
	World: { kind: WorldKind };
	Detail: { kind: Exclude<Kind, "character">; id: string };
	Form: { kind: Exclude<Kind, "character">; id?: string };
	Library: undefined;
	Reader: { fileId: string; title: string };
	Campaigns: undefined;
	Account: undefined;
	Profile: undefined;
	Campaign: undefined;
	CampaignForm: { edit?: boolean } | undefined;
	InvitePerson: undefined;
	Setup: undefined;
	Schedule: undefined;
	JoinCampaign: undefined;
	Images: undefined;
	ImageEdit: { id: string };
	Photo: { url: string; title: string; imageId?: string };
	Quests: undefined;
	QuestForm: { id?: string };
	Loot: { id?: string };
	Compendium: { characterId: string; kind: "spell" | "feat" };
	Homebrew: { characterId: string; kind: "spell" | "feat" };
	Slots: { characterId: string };
	QuickEdit: { characterId: string; field: QuickField };
	Relation: { characterId: string };
	Search: undefined;
	Family: { characterId?: string } | undefined;
	Usage: undefined;
	/** O que fica melhor no site. */
	Desktop: undefined;
	SecretFiles: undefined;
	CopyCharacter: { id: string };
	ImportCris: undefined;
	LibraryFile: { id: string; title: string };
	Web: { path: string; title: string; fullScreen?: boolean };
};

/** Textos da ficha que se editam direto de onde aparecem. */
export type QuickField = "currency" | "notes" | "equipment";

declare global {
	namespace ReactNavigation {
		interface RootParamList extends StackParams {}
	}
}

export const navigationRef = createNavigationContainerRef<StackParams>();
export const useNav = () =>
	useNavigation<NativeStackNavigationProp<StackParams>>();
