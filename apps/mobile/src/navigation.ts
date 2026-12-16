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
	Sheet: { id: string };
	Hp: { id: string };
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
	Web: { path: string; title: string; fullScreen?: boolean };
};

declare global {
	namespace ReactNavigation {
		interface RootParamList extends StackParams {}
	}
}

export const navigationRef = createNavigationContainerRef<StackParams>();
export const useNav = () =>
	useNavigation<NativeStackNavigationProp<StackParams>>();
