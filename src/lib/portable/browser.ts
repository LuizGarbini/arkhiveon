import { imageStorage, uploadImageAsIs } from "@/lib/image-storage";
import { extractR2Key, fetchR2ImageBlob } from "@/lib/r2-image-fetch";
import { getSupabase } from "@/lib/supabase";
import type { ImportDeps } from "./import";
import { PackError } from "./zip";

/** Liga o pacote de campanha ao Supabase e ao armazenamento de imagens do app. */
export function requireClient() {
	const client = getSupabase();
	if (!client) throw new PackError("Entre na sua conta para continuar.");
	return client;
}

const isRemote = (url: string) => /^https?:/i.test(url);

export const isOwnImage = (url: string) =>
	isRemote(url) && extractR2Key(url) !== null;

export async function readOwnImage(url: string): Promise<Blob> {
	const key = isRemote(url) ? extractR2Key(url) : null;
	return key ? fetchR2ImageBlob(key) : (await fetch(url)).blob();
}

export const importDeps = (): ImportDeps => ({
	client: requireClient(),
	uploadImage: (file, options) =>
		uploadImageAsIs(file, { ...options, folder: "importacao" }),
	removeImage: (url) => imageStorage.delete(url),
});

export function saveFile(file: Blob, name: string) {
	const url = URL.createObjectURL(file);
	const anchor = document.createElement("a");
	anchor.href = url;
	anchor.download = name;
	document.body.appendChild(anchor);
	anchor.click();
	anchor.remove();
	// O Safari ainda lê o endereço depois do clique.
	setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** O motivo em português, ou um texto neutro quando a falha é interna. */
export function reasonOf(error: unknown, fallback: string) {
	if (error instanceof PackError) return error.message;
	console.error(fallback, error);
	return fallback;
}
