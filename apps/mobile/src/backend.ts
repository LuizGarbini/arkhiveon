import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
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
