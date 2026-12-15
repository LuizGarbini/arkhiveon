import Ionicons from "@expo/vector-icons/Ionicons";
import { StatusBar } from "expo-status-bar";
import * as Updates from "expo-updates";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import {
	ActivityIndicator,
	Alert,
	BackHandler,
	Linking,
	Pressable,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import {
	hasNativeLibraryReader,
	LibraryReaderScreen,
} from "./LibraryReaderScreen";
import { LibraryScreen } from "./LibraryScreen";
import {
	isLibraryIndex,
	type LibraryReaderRequest,
	type LibrarySnapshot,
	libraryFileIdFromPath,
	nativeLibraryRetry,
	readLibraryReaderRequest,
	readLibrarySnapshot,
} from "./library-bridge";

import {
	appEntry,
	appPath,
	navigateWeb,
	observeWebNavigation,
	showNativeTabs,
} from "./navigation";
import {
	enableOAuthBridge,
	oauthOrigin,
	oauthRedirect,
	readOAuthRequest,
	relayOAuthResult,
} from "./oauth";

import { SessionsScreen } from "./SessionsScreen";
import {
	isSessionsIndex,
	nativeSessionFormClosed,
	readSessionsSnapshot,
	type SessionsSnapshot,
} from "./sessions-bridge";
import { color } from "./theme";
import { directApkUpdates, useApkUpdate } from "./use-apk-update";
import { VttToolBar } from "./VttToolBar";
import { VttZoomBar } from "./VttZoomBar";
import {
	dispatchVttToolEvent,
	readVttToolsSnapshot,
	type VttToolsSnapshot,
	vttToolSelected,
	vttToolsReady,
} from "./vtt-tools-bridge";
import {
	dispatchVttZoomEvent,
	readVttZoomSnapshot,
	type VttZoomSnapshot,
	vttCampaignFromPath,
	vttZoomCommandEvent,
	vttZoomReadyEvent,
} from "./vtt-zoom-bridge";

const tabs = [
	{
		path: "/dashboard",
		label: "Painel",
		icon: "home-outline",
		activeIcon: "home",
	},
	{
		path: "/characters",
		label: "Personagens",
		icon: "people-outline",
		activeIcon: "people",
	},
	{
		path: "/sessions",
		label: "Sessões",
		icon: "book-outline",
		activeIcon: "book",
	},
	{
		path: "/world",
		label: "Mundo",
		icon: "globe-outline",
		activeIcon: "globe",
	},
] as const;

const entry = appEntry(
	process.env.EXPO_PUBLIC_ARKHIVEON_WEB_URL ?? "https://www.arkhiveon.com.br",
	__DEV__,
);

const supabaseOrigin = oauthOrigin(
	process.env.EXPO_PUBLIC_ARKHIVEON_SUPABASE_URL,
);
const webNavigationObserver = observeWebNavigation(hasNativeLibraryReader);

export default function App() {
	return (
		<SafeAreaProvider>
			<SafeAreaView style={styles.screen}>
				<StatusBar style="light" />
				{entry ? (
					<Arkhiveon url={entry} />
				) : (
					<ErrorState message="Configure o endereço do Arkhiveon para abrir esta prévia." />
				)}
			</SafeAreaView>
		</SafeAreaProvider>
	);
}

function Arkhiveon({ url }: { url: URL }) {
	const webView = useRef<WebView>(null);
	const canGoBack = useRef(false);
	const authenticating = useRef(false);
	const currentPath = useRef("/");
	const [path, setPath] = useState("/");
	const [unavailable, setUnavailable] = useState(false);
	const [vttZoom, setVttZoom] = useState<VttZoomSnapshot | null>(null);
	const [vttTools, setVttTools] = useState<VttToolsSnapshot | null>(null);
	const vttCampaign = vttCampaignFromPath(path);
	const acknowledgeVttTools = useCallback(() => {
		if (vttCampaign)
			webView.current?.injectJavaScript(
				dispatchVttToolEvent(vttToolsReady, vttCampaign),
			);
	}, [vttCampaign]);
	const acknowledgeVttZoom = useCallback(() => {
		if (vttCampaign) {
			webView.current?.injectJavaScript(
				dispatchVttZoomEvent(vttZoomReadyEvent, vttCampaign),
			);
		}
	}, [vttCampaign]);
	const [sessions, setSessions] = useState<SessionsSnapshot | null>(null);
	const [manageSessionsOnWeb, setManageSessionsOnWeb] = useState(false);
	const [library, setLibrary] = useState<LibrarySnapshot | null>(null);
	const [readerRequest, setReaderRequest] =
		useState<LibraryReaderRequest | null>(null);
	const [webReader, setWebReader] = useState(false);
	const libraryFileId = libraryFileIdFromPath(path);
	const activeReader =
		!unavailable && !webReader && readerRequest?.fileId === libraryFileId
			? readerRequest
			: null;
	const [manageLibraryOnWeb, setManageLibraryOnWeb] = useState(false);
	const nativeLibraryVisible =
		!unavailable &&
		isLibraryIndex(path) &&
		library !== null &&
		!manageLibraryOnWeb;
	const nativeSessionsVisible =
		!unavailable &&
		isSessionsIndex(path) &&
		sessions !== null &&
		!manageSessionsOnWeb;

	function updatePath(next: string) {
		const nextCampaign = vttCampaignFromPath(next);
		setVttTools((current) =>
			current?.campaignId === nextCampaign ? current : null,
		);
		setVttZoom((current) =>
			current?.campaignId === nextCampaign ? current : null,
		);
		if (!isSessionsIndex(next)) {
			setSessions(null);
			setManageSessionsOnWeb(false);
		}
		if (!isLibraryIndex(next)) {
			setLibrary(null);
			setManageLibraryOnWeb(false);
		}
		const nextLibraryFileId = libraryFileIdFromPath(next);
		if (nextLibraryFileId !== libraryFileIdFromPath(currentPath.current)) {
			setReaderRequest((current) =>
				current?.fileId === nextLibraryFileId ? current : null,
			);
			setWebReader(false);
		}
		currentPath.current = next;
		setPath(next);
	}

	useEffect(() => {
		const subscription = BackHandler.addEventListener(
			"hardwareBackPress",
			() => {
				if (activeReader) {
					webView.current?.injectJavaScript(navigateWeb("/library"));
					return true;
				}
				if (!canGoBack.current) return false;
				webView.current?.goBack();
				return true;
			},
		);
		return () => subscription.remove();
	}, [activeReader]);

	function navigateExternally(target: string) {
		if (!appEntry(target, false)) return;
		void Linking.openURL(target).catch(() => {
			Alert.alert("Não foi possível abrir o link");
		});
	}

	async function handleOAuth(data: string) {
		if (!supabaseOrigin) return;
		const request = readOAuthRequest(data, supabaseOrigin);
		if (!request || authenticating.current) return;

		authenticating.current = true;
		let callback: string | null = null;
		try {
			const result = await WebBrowser.openAuthSessionAsync(
				request.url,
				oauthRedirect,
			);
			if (result.type === "success") callback = result.url;
		} catch {
			// The web form displays the interrupted-login feedback.
		} finally {
			authenticating.current = false;
			webView.current?.injectJavaScript(
				relayOAuthResult(request.requestId, callback),
			);
		}
	}

	return (
		<>
			<View style={styles.content}>
				<View
					style={styles.content}
					accessibilityElementsHidden={
						nativeSessionsVisible ||
						nativeLibraryVisible ||
						activeReader !== null
					}
					importantForAccessibility={
						nativeSessionsVisible ||
						nativeLibraryVisible ||
						activeReader !== null
							? "no-hide-descendants"
							: "auto"
					}
				>
					<WebView
						ref={webView}
						source={{ uri: url.href }}
						style={styles.webView}
						setSupportMultipleWindows
						allowsBackForwardNavigationGestures
						injectedJavaScript={webNavigationObserver}
						injectedJavaScriptBeforeContentLoaded={
							supabaseOrigin ? enableOAuthBridge : undefined
						}
						originWhitelist={["http://*", "https://*", "blob:*", "about:blank"]}
						onNavigationStateChange={(event) => {
							const next = appPath(event.url, url.origin);
							if (next === null) return;
							canGoBack.current = event.canGoBack;
							updatePath(next);
						}}
						onMessage={({ nativeEvent }) => {
							const sender = appPath(nativeEvent.url, url.origin);
							if (sender === null) return;
							if (
								currentPath.current === "/auth" &&
								nativeEvent.data.startsWith("{")
							) {
								void handleOAuth(nativeEvent.data);
								return;
							}
							if (nativeEvent.data === nativeSessionFormClosed) {
								if (isSessionsIndex(path)) setManageSessionsOnWeb(false);
								return;
							}
							const snapshot = readSessionsSnapshot(nativeEvent.data);
							if (snapshot) {
								setSessions(snapshot);
								return;
							}
							const catalog = readLibrarySnapshot(nativeEvent.data);
							if (catalog) {
								setLibrary(catalog);
								return;
							}
							// Android's WebMessageListener reports the origin without the route.
							const activeFile = libraryFileIdFromPath(currentPath.current);
							if (hasNativeLibraryReader && activeFile) {
								const reader = readLibraryReaderRequest(
									nativeEvent.data,
									url.origin,
									__DEV__,
								);
								if (reader && reader.fileId === activeFile) {
									setReaderRequest((current) =>
										current?.fileId === reader.fileId ? current : reader,
									);
									return;
								}
							}
							const zoomSnapshot = readVttZoomSnapshot(nativeEvent.data);
							if (zoomSnapshot) {
								setVttZoom(zoomSnapshot);
								return;
							}
							const toolSnapshot = readVttToolsSnapshot(nativeEvent.data);
							if (toolSnapshot) {
								if (
									toolSnapshot.campaignId ===
									vttCampaignFromPath(currentPath.current)
								)
									setVttTools(toolSnapshot);
								return;
							}
							const next = appPath(nativeEvent.data, url.origin);
							if (next !== null) updatePath(next);
						}}
						onShouldStartLoadWithRequest={(event) => {
							if (
								event.isTopFrame === false ||
								appPath(event.url, url.origin) !== null
							) {
								return true;
							}
							navigateExternally(event.url);
							return false;
						}}
						onOpenWindow={({ nativeEvent }) =>
							navigateExternally(nativeEvent.targetUrl)
						}
						onLoadStart={() => {
							setVttZoom(null);
							setVttTools(null);
							setSessions(null);
							setLibrary(null);
							setReaderRequest(null);
							setWebReader(false);
						}}
						onError={() => {
							setSessions(null);
							setLibrary(null);
							setUnavailable(true);
						}}
						startInLoadingState
						renderLoading={() => (
							<View style={styles.loading}>
								<ActivityIndicator
									color={color.primary}
									accessibilityLabel="Abrindo Arkhiveon"
								/>
							</View>
						)}
					/>
				</View>
				{nativeSessionsVisible && sessions ? (
					<SessionsScreen
						key={sessions.campaignId ?? "local"}
						snapshot={sessions}
						onOpen={(id) =>
							webView.current?.injectJavaScript(
								navigateWeb(`/sessions/${encodeURIComponent(id)}`),
							)
						}
						onCreate={() => {
							setManageSessionsOnWeb(true);
							webView.current?.injectJavaScript(
								'window.dispatchEvent(new Event("arkhiveon:new-session")); true;',
							);
						}}
						onManage={() => setManageSessionsOnWeb(true)}
					/>
				) : null}
				{activeReader ? (
					<LibraryReaderScreen
						key={activeReader.fileId}
						request={activeReader}
						onBack={() =>
							webView.current?.injectJavaScript(navigateWeb("/library"))
						}
						onWebOptions={() => setWebReader(true)}
					/>
				) : null}
				{nativeLibraryVisible && library ? (
					<LibraryScreen
						key={library.campaignId}
						snapshot={library}
						onOpen={(id) =>
							webView.current?.injectJavaScript(
								navigateWeb(`/library/${encodeURIComponent(id)}`),
							)
						}
						onRetry={() =>
							webView.current?.injectJavaScript(
								`window.dispatchEvent(new Event(${JSON.stringify(nativeLibraryRetry)})); true;`,
							)
						}
						onManage={() => setManageLibraryOnWeb(true)}
					/>
				) : null}
				{unavailable ? (
					<View style={styles.loading}>
						<ErrorState
							message="Não foi possível carregar o Arkhiveon. Confira a conexão e tente de novo."
							onRetry={() => {
								setUnavailable(false);
								webView.current?.reload();
							}}
						/>
					</View>
				) : null}
			</View>
			{!unavailable &&
			vttCampaign &&
			vttTools?.campaignId === vttCampaign &&
			vttTools.visible ? (
				<VttToolBar
					snapshot={vttTools}
					onReady={acknowledgeVttTools}
					onSelect={(tool) =>
						webView.current?.injectJavaScript(
							dispatchVttToolEvent(vttToolSelected, vttCampaign, tool),
						)
					}
				/>
			) : null}
			{!unavailable &&
			vttCampaign &&
			vttZoom?.campaignId === vttCampaign &&
			vttZoom.percent !== null ? (
				<VttZoomBar
					percent={vttZoom.percent}
					onReady={acknowledgeVttZoom}
					onCommand={(command) =>
						webView.current?.injectJavaScript(
							dispatchVttZoomEvent(vttZoomCommandEvent, vttCampaign, command),
						)
					}
				/>
			) : null}
			{directApkUpdates ? (
				<AndroidApkBanner visible={!unavailable && showNativeTabs(path)} />
			) : (
				<UpdateBanner visible={!unavailable && showNativeTabs(path)} />
			)}
			{!unavailable && showNativeTabs(path) ? (
				<View style={styles.tabs}>
					{tabs.map((tab) => {
						const active =
							path === tab.path ||
							path.startsWith(`${tab.path}/`) ||
							(tab.path === "/world" && isLibraryIndex(path));
						return (
							<Pressable
								key={tab.path}
								accessibilityRole="tab"
								accessibilityState={{ selected: active }}
								onPress={() => {
									webView.current?.injectJavaScript(navigateWeb(tab.path));
								}}
								style={({ pressed }) => [
									styles.tab,
									active && styles.activeTab,
									pressed && styles.pressed,
								]}
							>
								<Ionicons
									accessible={false}
									name={active ? tab.activeIcon : tab.icon}
									size={21}
									color={active ? color.primary : color.mutedForeground}
								/>
								<Text
									numberOfLines={1}
									style={[styles.tabLabel, active && styles.activeLabel]}
								>
									{tab.label}
								</Text>
							</Pressable>
						);
					})}
				</View>
			) : null}
		</>
	);
}

function UpdateBanner({ visible }: { visible: boolean }) {
	const { isUpdateAvailable, isUpdatePending } = Updates.useUpdates();
	const [dismissed, setDismissed] = useState(false);
	const [applying, setApplying] = useState(false);
	const [error, setError] = useState(false);

	if (
		!visible ||
		!Updates.isEnabled ||
		dismissed ||
		(!isUpdateAvailable && !isUpdatePending)
	) {
		return null;
	}

	async function apply() {
		if (applying) return;
		setApplying(true);
		setError(false);
		try {
			if (!isUpdatePending) {
				const result = await Updates.fetchUpdateAsync();
				if (!result.isNew && !result.isRollBackToEmbedded) {
					setError(true);
					return;
				}
			}
			await Updates.reloadAsync();
		} catch {
			setError(true);
		} finally {
			setApplying(false);
		}
	}

	return (
		<UpdateNotice
			message={
				error
					? "Não foi possível aplicar a atualização."
					: "Atualização disponível. Salve seu trabalho antes de reiniciar."
			}
			label={applying ? "Atualizando…" : "Atualizar"}
			busy={applying}
			onApply={() => void apply()}
			onLater={() => setDismissed(true)}
		/>
	);
}

function AndroidApkBanner({ visible }: { visible: boolean }) {
	const update = useApkUpdate();
	if (!visible || !update) return null;
	return (
		<UpdateNotice
			message={update.message ?? "Não foi possível abrir a atualização."}
			label={
				update.busy
					? "Atualizando…"
					: update.retry
						? "Tentar de novo"
						: "Atualizar"
			}
			busy={update.busy}
			onApply={() => void update.apply()}
			onLater={update.later}
		/>
	);
}

function UpdateNotice({
	message,
	label,
	busy,
	onApply,
	onLater,
}: {
	message: string;
	label: string;
	busy: boolean;
	onApply: () => void;
	onLater: () => void;
}) {
	return (
		<View style={styles.updateNotice}>
			<Text accessibilityLiveRegion="polite" style={styles.updateMessage}>
				{message}
			</Text>
			<View style={styles.updateActions}>
				<Pressable
					accessibilityRole="button"
					accessibilityLabel={label}
					accessibilityState={busy ? { busy: true, disabled: true } : undefined}
					disabled={busy}
					onPress={onApply}
					style={({ pressed }) => [styles.retry, pressed && styles.pressed]}
				>
					<Text style={styles.activeLabel}>{label}</Text>
				</Pressable>
				<Pressable
					accessibilityRole="button"
					disabled={busy}
					onPress={onLater}
					style={styles.later}
				>
					<Text style={styles.tabLabel}>Depois</Text>
				</Pressable>
			</View>
		</View>
	);
}

function ErrorState({
	message,
	onRetry,
}: {
	message: string;
	onRetry?: () => void;
}) {
	return (
		<View style={styles.error}>
			<Text accessibilityRole="header" style={styles.errorTitle}>
				Arkhiveon
			</Text>
			<Text style={styles.errorMessage}>{message}</Text>
			{onRetry ? (
				<Pressable
					accessibilityRole="button"
					onPress={onRetry}
					style={({ pressed }) => [styles.retry, pressed && styles.pressed]}
				>
					<Text style={styles.activeLabel}>Tentar de novo</Text>
				</Pressable>
			) : null}
		</View>
	);
}

const styles = StyleSheet.create({
	content: { flex: 1 },
	screen: { flex: 1, backgroundColor: color.background },
	webView: { flex: 1, backgroundColor: color.background },
	loading: {
		...StyleSheet.absoluteFill,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: color.background,
	},
	tabs: {
		flexDirection: "row",
		paddingHorizontal: 8,
		paddingVertical: 4,
		gap: 4,
		backgroundColor: color.card,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: color.border,
	},
	tab: {
		flex: 1,
		minWidth: 44,
		minHeight: 52,
		alignItems: "center",
		justifyContent: "center",
		gap: 3,
		borderRadius: 12,
	},
	activeTab: { backgroundColor: color.primaryMuted },
	tabLabel: { color: color.mutedForeground, fontSize: 11, fontWeight: "600" },
	activeLabel: { color: color.primary, fontWeight: "600" },
	pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
	error: {
		flex: 1,
		width: "100%",
		maxWidth: 420,
		alignSelf: "center",
		justifyContent: "center",
		alignItems: "center",
		paddingHorizontal: 24,
		gap: 12,
	},
	errorTitle: { color: color.foreground, fontSize: 24, fontWeight: "700" },
	errorMessage: {
		color: color.mutedForeground,
		textAlign: "center",
		fontSize: 16,
	},
	updateNotice: { gap: 8, padding: 12, backgroundColor: color.card },
	updateMessage: { color: color.foreground, fontSize: 13 },
	updateActions: { flexDirection: "row", gap: 8 },
	later: { minHeight: 44, paddingHorizontal: 14, justifyContent: "center" },
	retry: {
		minHeight: 44,
		paddingHorizontal: 20,
		justifyContent: "center",
		backgroundColor: color.primaryMuted,
		borderRadius: 12,
	},
});
