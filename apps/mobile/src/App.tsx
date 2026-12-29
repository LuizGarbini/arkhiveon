import Ionicons from "@expo/vector-icons/Ionicons";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { DarkTheme, NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import {
	focusManager,
	QueryClient,
	QueryClientProvider,
} from "@tanstack/react-query";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as Updates from "expo-updates";
import { type ReactNode, useSyncExternalStore } from "react";
import {
	AppState,
	Platform,
	StyleSheet,
	Text,
	useWindowDimensions,
	View,
} from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import {
	SafeAreaInsetsContext,
	SafeAreaProvider,
	useSafeAreaInsets,
} from "react-native-safe-area-context";
import { backendReady, connection } from "./backend";
import { CampaignProvider, useCampaign } from "./campaign";
import { useWholeCampaign } from "./data";
import { DiceProvider } from "./dice";
import type { IconName } from "./entities";
import { useGroupRecords } from "./group-records";
import { Icon } from "./icon";
import { navigationRef, type StackParams, type TabParams } from "./navigation";
import { startOffline } from "./offline";
import { AccountScreen, ProfileScreen } from "./screens/account";
import { AuthScreen } from "./screens/auth";
import {
	CampaignFormScreen,
	CampaignScreen,
	CampaignsScreen,
	InvitePersonScreen,
	JoinCampaignScreen,
} from "./screens/campaign";
import {
	CompendiumScreen,
	HomebrewScreen,
	SlotsScreen,
} from "./screens/compendium";
import { ConditionsScreen } from "./screens/conditions";
import { DashboardScreen } from "./screens/dashboard";
import { DetailScreen } from "./screens/detail";
import { FamilyScreen } from "./screens/family";
import {
	EditCharacterScreen,
	FormScreen,
	InventoryItemScreen,
	NewCharacterScreen,
} from "./screens/forms";
import { HpScreen } from "./screens/hp";
import { ImageEditScreen, ImagesScreen, PhotoScreen } from "./screens/images";
import {
	LibraryFileScreen,
	LibraryScreen,
	ReaderScreen,
} from "./screens/library";
import {
	CharactersScreen,
	SessionsScreen,
	WorldListScreen,
	WorldScreen,
} from "./screens/lists";
import { LootScreen, QuestFormScreen, QuestsScreen } from "./screens/quests";
import { QuickEditScreen, RelationScreen } from "./screens/quick";
import { SearchScreen } from "./screens/search";
import { SecretFilesScreen } from "./screens/secret-files";
import { ScheduleScreen, SetupScreen } from "./screens/setup";
import { SheetScreen } from "./screens/sheet";
import { TableScreen } from "./screens/table";
import {
	TableAddScreen,
	TableDiceScreen,
	TableMenuScreen,
} from "./screens/table-sheets";
import { CopyCharacterScreen, ImportCrisScreen } from "./screens/transfer";
import { TableAttackScreen } from "./screens/turn";
import { UsageScreen } from "./screens/usage";
import { WebScreen } from "./screens/web";
import { SessionProvider, useSession } from "./session";
import { color, font, gutter, radius, text } from "./theme";
import { Button, Empty, Failure, Loading, ToastProvider } from "./ui";
import { useApkUpdate } from "./use-apk-update";

void SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
	defaultOptions: {
		queries: { staleTime: 30_000, gcTime: 24 * 60 * 60_000, retry: 1 },
	},
});
startOffline(queryClient);
// Voltar para o app atualiza o que ficou velho enquanto ele estava fechado.
AppState.addEventListener("change", (state) =>
	focusManager.setFocused(state === "active"),
);

const theme = {
	...DarkTheme,
	colors: {
		...DarkTheme.colors,
		primary: color.primary,
		background: color.background,
		card: color.card,
		text: color.foreground,
		border: color.border,
	},
};

const Stack = createNativeStackNavigator<StackParams>();
const Tab = createBottomTabNavigator<TabParams>();

export default function App() {
	const [loaded, failed] = useFonts({
		Inter_400Regular,
		Inter_500Medium,
		Inter_600SemiBold,
		Inter_700Bold,
	});
	if (!loaded && !failed) return null;
	return (
		<GestureHandlerRootView style={styles.flex}>
			<SafeAreaProvider>
				<StatusBar style="light" />
				<QueryClientProvider client={queryClient}>
					<SessionProvider>
						<ToastProvider>
							<View
								onLayout={() => void SplashScreen.hideAsync()}
								style={styles.screen}
							>
								{backendReady ? (
									<DiceProvider>
										<Gate />
									</DiceProvider>
								) : (
									<Empty
										icon="construct-outline"
										title="App sem servidor"
										message="Esta versão foi gerada sem a configuração do Arkhiveon."
									/>
								)}
								<UpdateNotice />
							</View>
						</ToastProvider>
					</SessionProvider>
				</QueryClientProvider>
			</SafeAreaProvider>
		</GestureHandlerRootView>
	);
}

function Gate() {
	const { session, loading } = useSession();
	if (loading) return <Loading />;
	if (!session) return <AuthScreen />;
	return (
		<CampaignProvider key={session.user.id}>
			<Navigator />
		</CampaignProvider>
	);
}

// O iOS descarta toques enquanto a tela desliza. Com a troca curta, quem volta e
// já toca numa aba não perde o toque.
const push = {
	headerShown: false,
	...(Platform.OS === "ios"
		? ({ animation: "simple_push", animationDuration: 230 } as const)
		: {}),
};

const sheet = {
	presentation: "formSheet",
	sheetGrabberVisible: true,
	sheetCornerRadius: 24,
	contentStyle: { backgroundColor: color.card },
} as const;

function Navigator() {
	const { campaigns, status, error, reload } = useCampaign();
	const { height } = useWindowDimensions();
	if (status === "loading") return <Loading label="Abrindo suas campanhas" />;
	if (status === "error")
		return <Failure error={error} onRetry={() => void reload()} />;
	return (
		<OfflineStrip>
			<NavigationContainer ref={navigationRef} theme={theme}>
				<Stack.Navigator screenOptions={push}>
					<Stack.Screen component={Tabs} name="Tabs" />
					<Stack.Screen component={SheetScreen} name="Sheet" />
					<Stack.Screen component={WorldListScreen} name="World" />
					<Stack.Screen component={DetailScreen} name="Detail" />
					<Stack.Screen component={LibraryScreen} name="Library" />
					<Stack.Screen component={ReaderScreen} name="Reader" />
					<Stack.Screen component={AccountScreen} name="Account" />
					<Stack.Screen component={CampaignScreen} name="Campaign" />
					<Stack.Screen component={ImagesScreen} name="Images" />
					<Stack.Screen component={QuestsScreen} name="Quests" />
					<Stack.Screen component={CompendiumScreen} name="Compendium" />
					<Stack.Screen
						component={SearchScreen}
						name="Search"
						options={{ animation: "fade_from_bottom" }}
					/>
					<Stack.Screen component={FamilyScreen} name="Family" />
					<Stack.Screen component={UsageScreen} name="Usage" />
					<Stack.Screen component={SecretFilesScreen} name="SecretFiles" />
					<Stack.Screen
						component={PhotoScreen}
						name="Photo"
						options={{
							animation: "fade",
							contentStyle: styles.clear,
							presentation: "transparentModal",
						}}
					/>
					<Stack.Screen
						component={TableScreen}
						name="Table"
						options={{ animation: "fade_from_bottom", gestureEnabled: false }}
					/>
					<Stack.Screen
						component={WebScreen}
						name="Web"
						// Na mesa, arrastar da borda move o mapa e não pode fechar a tela.
						options={({ route }) => ({
							gestureEnabled: !route.params.fullScreen,
						})}
					/>
					<Stack.Group
						screenOptions={{
							animation: "slide_from_bottom",
							gestureEnabled: false,
						}}
					>
						<Stack.Screen component={FormScreen} name="Form" />
						<Stack.Screen component={SetupScreen} name="Setup" />
						<Stack.Screen component={NewCharacterScreen} name="NewCharacter" />
						<Stack.Screen
							component={EditCharacterScreen}
							name="EditCharacter"
						/>
						<Stack.Screen component={CampaignFormScreen} name="CampaignForm" />
						<Stack.Screen component={QuestFormScreen} name="QuestForm" />
						<Stack.Screen component={HomebrewScreen} name="Homebrew" />
						<Stack.Screen component={SlotsScreen} name="Slots" />
					</Stack.Group>
					<Stack.Group
						screenOptions={{ ...sheet, sheetAllowedDetents: "fitToContents" }}
					>
						<Stack.Screen component={HpScreen} name="Hp" />
						<Stack.Screen component={ConditionsScreen} name="Conditions" />
						<Stack.Screen component={TableAttackScreen} name="TableAttack" />
						<Stack.Screen component={TableMenuScreen} name="TableMenu" />
						<Stack.Screen component={ScheduleScreen} name="Schedule" />
						<Stack.Screen
							component={InventoryItemScreen}
							name="InventoryItem"
						/>
						<Stack.Screen component={QuickEditScreen} name="QuickEdit" />
						<Stack.Screen component={RelationScreen} name="Relation" />
						<Stack.Screen
							component={CopyCharacterScreen}
							name="CopyCharacter"
						/>
						<Stack.Screen component={ImportCrisScreen} name="ImportCris" />
						<Stack.Screen component={LootScreen} name="Loot" />
						<Stack.Screen component={ImageEditScreen} name="ImageEdit" />
						<Stack.Screen component={LibraryFileScreen} name="LibraryFile" />
						<Stack.Screen component={InvitePersonScreen} name="InvitePerson" />
						<Stack.Screen component={JoinCampaignScreen} name="JoinCampaign" />
						<Stack.Screen component={ProfileScreen} name="Profile" />
					</Stack.Group>
					<Stack.Group
						screenOptions={{ ...sheet, sheetAllowedDetents: [0.62, 0.94] }}
					>
						<Stack.Screen component={TableDiceScreen} name="TableDice" />
						<Stack.Screen component={TableAddScreen} name="TableAdd" />
					</Stack.Group>
					<Stack.Screen
						component={CampaignsScreen}
						name="Campaigns"
						options={{
							...sheet,
							// Abre na altura da lista: 98 por campanha, mais título e botões.
							sheetAllowedDetents: [
								Math.min(0.9, (156 + campaigns.length * 98) / height),
								0.92,
							],
						}}
					/>
				</Stack.Navigator>
			</NavigationContainer>
		</OfflineStrip>
	);
}

/** Faixa no alto, que empurra a tela em vez de cobrir algum botão. */
function OfflineStrip({ children }: { children: ReactNode }) {
	const offline = useSyncExternalStore(
		connection.subscribe,
		connection.isOffline,
	);
	const insets = useSafeAreaInsets();
	return (
		<View style={styles.flex}>
			{offline ? (
				<View
					accessibilityLiveRegion="polite"
					style={[styles.strip, { paddingTop: insets.top + 4 }]}
				>
					<Ionicons
						color={color.warning}
						name="cloud-offline-outline"
						size={16}
					/>
					<Text
						maxFontSizeMultiplier={1.2}
						numberOfLines={1}
						style={styles.stripText}
					>
						Sem conexão. Mostrando o que ficou salvo.
					</Text>
				</View>
			) : null}
			<SafeAreaInsetsContext.Provider
				value={offline ? { ...insets, top: 0 } : insets}
			>
				{children}
			</SafeAreaInsetsContext.Provider>
		</View>
	);
}

const tabs: Record<keyof TabParams, { label: string; icon: IconName }> = {
	Painel: { label: "Painel", icon: "RpgDashboard" },
	Personagens: { label: "Fichas", icon: "RpgHero" },
	Mesa: { label: "Mesa", icon: "dice" },
	Sessoes: { label: "Sessões", icon: "RpgSession" },
	Mundo: { label: "Mundo", icon: "RpgWorld" },
};

const Nothing = () => null;

function Tabs() {
	const { active } = useCampaign();
	const insets = useSafeAreaInsets();
	useWholeCampaign();
	useGroupRecords("quests");
	useGroupRecords("loot");
	return (
		<Tab.Navigator
			screenOptions={({ route }) => ({
				headerShown: false,
				sceneStyle: { backgroundColor: color.background },
				animation: "shift",
				tabBarActiveTintColor: color.foreground,
				tabBarInactiveTintColor: color.mutedForeground,
				tabBarAllowFontScaling: false,
				tabBarLabel: tabs[route.name].label,
				tabBarLabelStyle: styles.tabLabel,
				tabBarStyle: active
					? [styles.tabBar, { height: 56 + insets.bottom }]
					: styles.hidden,
				tabBarIcon: ({ color: tint }) =>
					route.name === "Mesa" ? (
						<View style={styles.table}>
							<Ionicons name="dice" size={22} color={color.onPrimary} />
						</View>
					) : (
						<Icon name={tabs[route.name].icon} size={24} color={tint} />
					),
			})}
		>
			<Tab.Screen component={DashboardScreen} name="Painel" />
			<Tab.Screen component={CharactersScreen} name="Personagens" />
			<Tab.Screen
				component={Nothing}
				listeners={({ navigation }) => ({
					// A mesa abre em tela cheia, por cima das abas.
					tabPress: (event) => {
						event.preventDefault();
						if (active) navigation.getParent()?.navigate("Table");
					},
				})}
				name="Mesa"
			/>
			<Tab.Screen component={SessionsScreen} name="Sessoes" />
			<Tab.Screen component={WorldScreen} name="Mundo" />
		</Tab.Navigator>
	);
}

function UpdateNotice() {
	const apk = useApkUpdate();
	const { isUpdatePending } = Updates.useUpdates();
	if (apk)
		return (
			<Notice message={apk.message ?? ""}>
				<Button
					busy={apk.busy}
					label={apk.retry ? "Tentar de novo" : "Atualizar"}
					onPress={() => void apk.apply()}
					style={styles.flex}
				/>
				{apk.busy ? null : (
					<Button label="Depois" onPress={apk.later} variant="ghost" />
				)}
			</Notice>
		);
	if (isUpdatePending)
		return (
			<Notice message="Uma versão nova já foi baixada.">
				<Button
					label="Reiniciar o app"
					onPress={() => void Updates.reloadAsync()}
					style={styles.flex}
				/>
			</Notice>
		);
	return null;
}

function Notice({
	message,
	children,
}: {
	message: string;
	children: ReactNode;
}) {
	return (
		<View pointerEvents="box-none" style={styles.noticeArea}>
			<View accessibilityLiveRegion="polite" style={styles.notice}>
				<Text style={text.body}>{message}</Text>
				<View style={styles.noticeActions}>{children}</View>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	flex: { flex: 1 },
	screen: { flex: 1, backgroundColor: color.background },
	clear: { backgroundColor: "transparent" },
	hidden: { display: "none" },
	strip: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		gap: 8,
		paddingHorizontal: gutter,
		paddingBottom: 8,
		backgroundColor: color.warningMuted,
	},
	stripText: {
		flexShrink: 1,
		color: color.warning,
		fontFamily: font.medium,
		fontSize: 13,
	},
	tabBar: { backgroundColor: color.background, borderTopColor: color.border },
	tabLabel: { fontFamily: font.medium, fontSize: 11 },
	table: {
		width: 50,
		height: 30,
		alignItems: "center",
		justifyContent: "center",
		borderRadius: radius.pill,
		backgroundColor: color.primaryStrong,
	},
	noticeArea: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 96,
		paddingHorizontal: gutter,
	},
	notice: {
		gap: 12,
		padding: 16,
		borderRadius: radius.lg,
		borderWidth: 1,
		borderColor: color.border,
		backgroundColor: color.elevated,
	},
	noticeActions: { flexDirection: "row", gap: 10 },
});
