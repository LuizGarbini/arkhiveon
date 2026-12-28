import type { Session } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import Constants from "expo-constants";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useState,
} from "react";
import { AppState, Platform } from "react-native";
import {
	backendReady,
	db,
	emailLinkClient,
	storedSession,
	webOrigin,
} from "./backend";
import { forgetCampaign, keepFor, restoreCampaign } from "./offline";

const scheme = Constants.expoConfig?.scheme;
/**
 * O endereço do app publicado já está liberado no Supabase. No iPhone o login
 * devolve o resultado direto a quem abriu, então vale também para a prévia.
 */
const oauthRedirect = `${
	Platform.OS === "ios"
		? "com.arkhiveon.app"
		: ((Array.isArray(scheme) ? scheme[0] : scheme) ?? "com.arkhiveon.app")
}://auth/callback`;

const SessionContext = createContext<{
	session: Session | null;
	loading: boolean;
}>({ session: null, loading: true });

async function finishOAuth(raw: string): Promise<string | null> {
	if (
		!raw.startsWith(`${oauthRedirect}?`) &&
		!raw.startsWith(`${oauthRedirect}#`)
	)
		return null;
	const url = new URL(raw);
	const params = new URLSearchParams(url.hash.slice(1));
	const failure =
		url.searchParams.get("error_description") ??
		params.get("error_description") ??
		url.searchParams.get("error");
	if (failure) return "O login foi recusado. Tente de novo.";
	const code = url.searchParams.get("code");
	if (!code) return "O login não foi concluído. Tente de novo.";
	const { error } = await db().auth.exchangeCodeForSession(code);
	return error ? "O login expirou. Tente de novo." : null;
}

export function SessionProvider({ children }: { children: ReactNode }) {
	const [state, setState] = useState<{
		session: Session | null;
		loading: boolean;
	}>({ session: null, loading: backendReady });

	const queries = useQueryClient();

	useEffect(() => {
		if (!backendReady) return;
		const { auth } = db();
		// O login guardado abre o app na hora. A renovação corre por trás: sem
		// internet ela insiste por meio minuto antes de desistir.
		void storedSession().then((saved) => {
			if (!saved) return;
			restoreCampaign(queries, saved.user.id);
			setState((now) =>
				now.loading ? { session: saved, loading: false } : now,
			);
		});
		const { data } = auth.onAuthStateChange((event, session) => {
			if (event === "INITIAL_SESSION" && !session) {
				// Abrir sem internet com o login vencido não é ter saído da conta.
				void storedSession().then((saved) =>
					setState((now) =>
						saved && now.session ? now : { session: saved, loading: false },
					),
				);
				return;
			}
			if (session) keepFor(session.user.id);
			else if (event === "SIGNED_OUT") forgetCampaign(queries);
			setState({ session, loading: false });
			// O que falhou enquanto o login estava vencido é buscado de novo.
			if (event === "TOKEN_REFRESHED")
				void queries.refetchQueries({
					type: "active",
					predicate: (query) => query.state.status === "error",
				});
		});
		// O Android pode encerrar o app enquanto o navegador está aberto.
		if (Platform.OS === "android")
			void Linking.getInitialURL().then((url) => {
				if (url) void finishOAuth(url);
			});
		const app = AppState.addEventListener("change", (next) => {
			if (next !== "active") void auth.stopAutoRefresh();
			else if (!webHoldsSession) void auth.startAutoRefresh();
		});
		return () => {
			data.subscription.unsubscribe();
			app.remove();
		};
	}, [queries]);

	return (
		<SessionContext.Provider value={state}>{children}</SessionContext.Provider>
	);
}

export const useSession = () => useContext(SessionContext);

export function useUserId(): string {
	return useSession().session?.user.id ?? "";
}

/**
 * O token de renovação só vale uma vez. Enquanto uma página do site está aberta
 * dentro do app, só ela renova a sessão e devolve a nova para cá.
 */
let webHoldsSession = false;

export async function lendSessionToWeb(): Promise<Session | null> {
	webHoldsSession = true;
	await db().auth.stopAutoRefresh();
	return (await db().auth.getSession()).data.session;
}

export async function receiveSessionFromWeb(raw: string): Promise<void> {
	try {
		const next = JSON.parse(raw) as Partial<Session>;
		if (!next.access_token || !next.refresh_token) return;
		const current = (await db().auth.getSession()).data.session;
		if (!current || current.access_token === next.access_token) return;
		if (next.user?.id !== current.user.id) return;
		await db().auth.setSession({
			access_token: next.access_token,
			refresh_token: next.refresh_token,
		});
	} catch {
		// Uma mensagem inválida da página não altera a sessão do app.
	}
}

export function takeSessionBack(): void {
	webHoldsSession = false;
	void db().auth.startAutoRefresh();
}

function authMessage(message: string): string {
	if (/invalid login/i.test(message)) return "E-mail ou senha incorretos.";
	if (/not confirmed/i.test(message))
		return "Confirme seu e-mail pelo link que enviamos e entre de novo.";
	if (/already registered/i.test(message))
		return "Este e-mail já tem uma conta. Entre com ele.";
	if (/rate limit|security purposes/i.test(message))
		return "Muitas tentativas seguidas. Espere um minuto.";
	if (/network|fetch/i.test(message))
		return "Sem conexão. Verifique a internet e tente de novo.";
	return "Não foi possível concluir. Tente de novo.";
}

export async function signIn(email: string, password: string) {
	const { error } = await db().auth.signInWithPassword({ email, password });
	return error ? authMessage(error.message) : null;
}

/** Nome e foto da conta, com a mesma regra do site para a foto da mesa. */
export function useProfile() {
	const user = useSession().session?.user;
	const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
	const string = (key: string) =>
		typeof meta[key] === "string" ? (meta[key] as string).trim() : "";
	const email = user?.email ?? "";
	const googlePhoto = string("avatar_url") || string("picture");
	const choice = string("table_photo");
	return {
		email,
		name: string("full_name") || string("name") || email.split("@")[0] || "",
		googlePhoto,
		photo:
			choice === "initials"
				? ""
				: choice === "custom"
					? string("table_photo_url")
					: googlePhoto,
	};
}

/** `confirm`: a conta foi criada e falta abrir o link do e-mail. */
export async function signUp(name: string, email: string, password: string) {
	const { data, error } = await emailLinkClient().auth.signUp({
		email,
		password,
		options: { data: { name } },
	});
	if (error) return { error: authMessage(error.message), confirm: false };
	if (!data.session) return { error: null, confirm: true };
	const { error: sessionError } = await db().auth.setSession(data.session);
	return {
		error: sessionError ? authMessage(sessionError.message) : null,
		confirm: false,
	};
}

export async function sendPasswordReset(email: string) {
	const { error } = await emailLinkClient().auth.resetPasswordForEmail(email, {
		redirectTo: `${webOrigin}/auth?mode=reset`,
	});
	return error ? authMessage(error.message) : null;
}

export async function signInWithGoogle() {
	const { data, error } = await db().auth.signInWithOAuth({
		provider: "google",
		options: { redirectTo: oauthRedirect, skipBrowserRedirect: true },
	});
	if (error || !data.url) return authMessage(error?.message ?? "");
	const result = await WebBrowser.openAuthSessionAsync(data.url, oauthRedirect);
	return result.type === "success" ? finishOAuth(result.url) : null;
}

export async function signOut() {
	const { error } = await db().auth.signOut({ scope: "local" });
	if (error) throw error;
}
