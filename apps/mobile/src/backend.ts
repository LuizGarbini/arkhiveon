import AsyncStorage from "@react-native-async-storage/async-storage";
import {
	createClient,
	type Session,
	type SupabaseClient,
} from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

const loopback = new Set(["localhost", "127.0.0.1", "10.0.2.2"]);

/** Só https; http apenas para o servidor local durante o desenvolvimento. */
export function safeUrl(raw: string | undefined): URL | null {
	try {
		const url = new URL((raw ?? "").trim());
		if (url.username || url.password) return null;
		if (url.protocol === "https:") return url;
		return __DEV__ && url.protocol === "http:" && loopback.has(url.hostname)
			? url
			: null;
	} catch {
		return null;
	}
}

const url = safeUrl(process.env.EXPO_PUBLIC_ARKHIVEON_SUPABASE_URL);
const key = process.env.EXPO_PUBLIC_ARKHIVEON_SUPABASE_KEY?.trim();

export const webOrigin =
	safeUrl(process.env.EXPO_PUBLIC_ARKHIVEON_WEB_URL)?.origin ??
	"https://www.arkhiveon.com.br";

/** Imagem que faz parte do próprio site, como os tokens de Ordem Paranormal. */
export const publicSiteFile = (path: string) =>
	`https://www.arkhiveon.com.br${encodeURI(path)}`;

const filesOrigin =
	safeUrl(process.env.EXPO_PUBLIC_ARKHIVEON_FILES_URL)?.href.replace(
		/\/$/,
		"",
	) ?? "https://pub-7550a50cda5849b48c17ab5f0ad3118e.r2.dev";

/** Endereço público de uma imagem enviada (o mesmo que o site usa). */
export const publicFileUrl = (key: string) => `${filesOrigin}/${key}`;

/** Chave em que o site guarda a mesma sessão (padrão do supabase-js). */
export const webSessionKey = url
	? `sb-${url.hostname.split(".")[0]}-auth-token`
	: null;

export const backendReady = url !== null && Boolean(key);

const listeners = new Set<() => void>();
let offline = false;
let doubt: ReturnType<typeof setTimeout> | null = null;

function setOffline(next: boolean) {
	if (doubt) clearTimeout(doubt);
	doubt = null;
	if (offline === next) return;
	offline = next;
	for (const listener of listeners) listener();
}

/** O servidor está respondendo? Quem diz são os próprios pedidos do app. */
export const connection = {
	isOffline: () => offline,
	subscribe(listener: () => void) {
		listeners.add(listener);
		return () => void listeners.delete(listener);
	},
};

const watchedFetch: typeof fetch = async (input, init) => {
	try {
		const response = await fetch(input, init);
		// 502 a 504: a internet funciona, mas o servidor está fora do ar.
		if (response.status < 502 || response.status > 504) setOffline(false);
		else doubt ??= setTimeout(() => setOffline(true), 2000);
		return response;
	} catch (error) {
		// Uma falha solta não é ficar sem conexão, e cancelar não é falhar.
		if (!init?.signal?.aborted)
			doubt ??= setTimeout(() => setOffline(true), 2000);
		throw error;
	}
};

/** Pergunta leve, só para saber se o servidor voltou. */
export function probeServer() {
	if (!url || !key) return;
	void watchedFetch(`${url.origin}/auth/v1/health`, {
		headers: { apikey: key },
	}).catch(() => {});
}

/**
 * Se o login vence e a renovação falha, o supabase-js segue como visitante: o
 * servidor responde listas vazias e a campanha parece apagada. Aqui o pedido
 * falha como falta de conexão, e a tela mantém o que já tinha.
 */
const signedInFetch: typeof fetch = async (input, init) => {
	const target = input instanceof Request ? input.url : String(input);
	const bearer = new Headers(init?.headers).get("Authorization");
	if (
		!target.startsWith(`${url?.origin}/auth/v1/`) &&
		(!bearer || bearer === `Bearer ${key}`)
	)
		throw new TypeError("Network request failed: login não renovado");
	return watchedFetch(input, init);
};

/** Sessão guardada no aparelho, mesmo vencida. */
export async function storedSession(): Promise<Session | null> {
	try {
		const raw = webSessionKey && (await AsyncStorage.getItem(webSessionKey));
		const saved = raw ? (JSON.parse(raw) as Partial<Session>) : null;
		return saved?.user?.id && saved.refresh_token ? (saved as Session) : null;
	} catch {
		return null;
	}
}

const client: SupabaseClient<Database> | null =
	url && key
		? createClient<Database>(url.origin, key, {
				auth: {
					storage: AsyncStorage,
					autoRefreshToken: true,
					persistSession: true,
					detectSessionInUrl: false,
					flowType: "pkce",
				},
				global: { fetch: signedInFetch },
			})
		: null;

export function db(): SupabaseClient<Database> {
	if (!client)
		throw new Error("O app foi gerado sem a configuração do servidor.");
	return client;
}

/**
 * Links enviados por e-mail abrem no navegador, que não tem o segredo PKCE
 * guardado aqui. Estes pedidos usam um cliente à parte, sem sessão.
 */
export function emailLinkClient() {
	if (!url || !key) throw new Error("Servidor não configurado.");
	return createClient<Database>(url.origin, key, {
		auth: {
			persistSession: false,
			autoRefreshToken: false,
			detectSessionInUrl: false,
			storageKey: "arkhiveon-email-links",
		},
	});
}

export function errorMessage(error: unknown): string {
	const e = (error ?? {}) as { code?: string; message?: string };
	const message = e.message ?? "";
	if (/network|fetch|timed? ?out/i.test(message))
		return "Sem conexão. Verifique a internet e tente de novo.";
	if (e.code === "42501" || /row-level security/i.test(message))
		return "Sua conta não tem permissão para isso nesta campanha.";
	return message || "Algo deu errado. Tente de novo.";
}
