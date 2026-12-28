import type { RouteProp } from "@react-navigation/native";
import { useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, Linking, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { webOrigin, webSessionKey } from "../backend";
import { useCampaign } from "../campaign";
import { type StackParams, useNav } from "../navigation";
import {
	lendSessionToWeb,
	receiveSessionFromWeb,
	takeSessionBack,
} from "../session";
import { color } from "../theme";
import { Empty, IconButton, Loading, ScreenHeader } from "../ui";

/**
 * Roda antes da página. Entrega a sessão uma única vez por abertura (recarregar
 * não pode trazer de volta um token já usado), escolhe a mesma campanha e avisa
 * o app quando o site renova a sessão ou muda de página.
 */
function handoffScript(
	session: unknown,
	campaign: { id: string; worldId: string } | null,
) {
	const data = JSON.stringify({
		origin: webOrigin,
		key: webSessionKey,
		session: JSON.stringify(session),
		campaign,
		id: randomUUID(),
	}).replace(/</g, "\\u003c");
	return `(() => {
	const h = ${data};
	if (window.top !== window || location.origin !== h.origin) return;
	const send = (message) => window.ReactNativeWebView.postMessage(JSON.stringify(message));
	const set = Storage.prototype.setItem;
	if (sessionStorage.getItem("arkhiveon-handoff") !== h.id) {
		set.call(sessionStorage, "arkhiveon-handoff", h.id);
		set.call(localStorage, h.key, h.session);
		if (h.campaign) {
			let saved = {};
			try { saved = JSON.parse(localStorage.getItem("arkhiveon-storage")) || {}; } catch {}
			saved.state = { ...saved.state, activeCampaignId: h.campaign.id, activeWorldId: h.campaign.worldId };
			set.call(localStorage, "arkhiveon-storage", JSON.stringify({ version: 0, ...saved }));
		}
	}
	Storage.prototype.setItem = function (key, value) {
		set.call(this, key, value);
		if (this === localStorage && key === h.key) send({ type: "session", value: String(value) });
	};
	const path = () => send({ type: "path", value: location.pathname });
	for (const method of ["pushState", "replaceState"]) {
		const previous = history[method];
		history[method] = function (...args) { const result = previous.apply(this, args); path(); return result; };
	}
	window.addEventListener("popstate", path);
})(); true;`;
}

const sameOrigin = (url: string) => {
	try {
		return new URL(url).origin === webOrigin;
	} catch {
		return false;
	}
};

/** Mesa virtual e ferramentas que seguem no site, já com a sessão do app. */
export function WebScreen({ route }: { route: RouteProp<StackParams, "Web"> }) {
	const [attempt, setAttempt] = useState(0);
	// Tentar de novo monta a página do zero: a sessão é devolvida e emprestada outra vez.
	return (
		<WebPage
			key={attempt}
			onRetry={() => setAttempt((count) => count + 1)}
			route={route}
		/>
	);
}

function WebPage({
	route,
	onRetry,
}: {
	route: RouteProp<StackParams, "Web">;
	onRetry: () => void;
}) {
	const { path, title, fullScreen = false } = route.params;
	const nav = useNav();
	const client = useQueryClient();
	const { active } = useCampaign();
	const view = useRef<WebView>(null);
	const canGoBack = useRef(false);
	const [session, setSession] = useState<unknown>(null);
	const [loaded, setLoaded] = useState(false);
	const [failed, setFailed] = useState(false);

	useEffect(() => {
		let open = true;
		lendSessionToWeb().then(
			(next) => open && (next ? setSession(next) : setFailed(true)),
			() => open && setFailed(true),
		);
		const back = BackHandler.addEventListener("hardwareBackPress", () => {
			if (!canGoBack.current) return false;
			view.current?.goBack();
			return true;
		});
		return () => {
			open = false;
			back.remove();
			takeSessionBack();
			// O que mudou no site precisa aparecer nas telas nativas.
			void client.invalidateQueries();
		};
	}, [client]);

	const script = useMemo(
		() => (session ? handoffScript(session, active) : null),
		[active, session],
	);

	function receive(raw: string) {
		try {
			const message = JSON.parse(raw) as { type?: string; value?: string };
			if (message.type === "session" && message.value)
				void receiveSessionFromWeb(message.value);
			// Sair da mesa pelo botão dela volta para o app, não para o painel do site.
			if (
				message.type === "path" &&
				fullScreen &&
				message.value &&
				!message.value.startsWith(path) &&
				nav.isFocused()
			)
				nav.goBack();
		} catch {
			// Mensagens de outras partes da página não interessam aqui.
		}
	}

	const close = () => nav.goBack();
	const body = failed ? (
		<Empty
			icon="cloud-offline-outline"
			title="Não foi possível abrir"
			message="Verifique a conexão e tente de novo."
			action="Tentar de novo"
			onAction={onRetry}
		/>
	) : script ? (
		<WebView
			ref={view}
			source={{ uri: `${webOrigin}${path}` }}
			style={styles.web}
			allowsInlineMediaPlayback
			injectedJavaScriptBeforeContentLoaded={script}
			onError={() => setFailed(true)}
			onLoadEnd={() => setLoaded(true)}
			onMessage={({ nativeEvent }) => {
				if (sameOrigin(nativeEvent.url)) receive(nativeEvent.data);
			}}
			onNavigationStateChange={(event) => {
				canGoBack.current = event.canGoBack;
			}}
			onOpenWindow={({ nativeEvent }) => {
				if (/^https:\/\//.test(nativeEvent.targetUrl))
					void Linking.openURL(nativeEvent.targetUrl);
			}}
			onShouldStartLoadWithRequest={(request) => {
				if (request.isTopFrame === false || sameOrigin(request.url))
					return true;
				if (request.url === "about:blank") return true;
				if (/^https:\/\//.test(request.url)) void Linking.openURL(request.url);
				return false;
			}}
			overScrollMode="never"
			setSupportMultipleWindows
		/>
	) : null;

	if (!fullScreen)
		return (
			<View style={styles.screen}>
				<ScreenHeader onBack={close} title={title} />
				{body}
				{!failed && !loaded ? <Cover /> : null}
			</View>
		);
	return (
		<SafeAreaView edges={["top", "bottom"]} style={styles.screen}>
			{failed ? (
				<IconButton icon="chevron-back" label="Voltar" onPress={close} />
			) : null}
			{body}
			{!failed && !loaded ? <Cover onClose={close} /> : null}
		</SafeAreaView>
	);
}

function Cover({ onClose }: { onClose?: () => void }) {
	return (
		<SafeAreaView
			edges={onClose ? ["top"] : []}
			style={[styles.cover, onClose ? null : styles.coverBelowHeader]}
		>
			{onClose ? (
				<IconButton icon="chevron-back" label="Voltar" onPress={onClose} />
			) : null}
			<Loading label="Abrindo" />
		</SafeAreaView>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: color.background },
	web: { flex: 1, backgroundColor: color.background },
	cover: {
		...StyleSheet.absoluteFill,
		backgroundColor: color.background,
	},
	coverBelowHeader: { top: 120 },
});
