/**
 * delete-account — a ordem da exclusão da conta.
 *
 * Sem dependência de Deno: roda na Edge Function `delete-account` e nos testes
 * do Vitest. A ordem importa:
 *   1. cobrança: se não der para cancelar, nada é apagado (ninguém fica
 *      pagando por uma conta que não existe mais);
 *   2. banco, numa transação só;
 *   3. arquivos. A conta já saiu, então uma falha aqui vai para o log e não
 *      vira erro para quem pediu.
 */

import {
	type BillingUser,
	findBillingAccount,
	type StripeLookup,
} from "./stripe-customer.ts";
import { isUuid } from "./image-guard.ts";

/** Palavra que a pessoa digita na tela; conferida de novo no servidor. */
export const DELETE_ACCOUNT_WORD = "EXCLUIR";

const CLOSED_STATUSES = new Set(["canceled", "incomplete_expired"]);

interface CancellableSubscription {
	id: string;
	status: string;
	metadata?: Record<string, string> | null;
}

export interface StripeCanceller extends StripeLookup {
	subscriptions: StripeLookup["subscriptions"] & {
		cancel(id: string): Promise<unknown>;
	};
}

/** Encerra na hora todas as assinaturas do usuário. Lança se alguma falhar. */
export async function cancelAllSubscriptions(
	stripe: StripeCanceller,
	user: BillingUser,
): Promise<number> {
	const seen = new Set<string>();
	let canceled = 0;
	// Uma conta pode ter mais de um cliente; a busca devolve um de cada vez.
	while (seen.size < 10) {
		const account = await findBillingAccount(stripe, user);
		if (!account || seen.has(account.customerId)) return canceled;
		seen.add(account.customerId);
		const { data } = await stripe.subscriptions.list({
			customer: account.customerId,
			status: "all",
			limit: 100,
		});
		for (const item of data as unknown as CancellableSubscription[]) {
			const subscriber = item.metadata?.supabase_user_id;
			if (subscriber && subscriber !== user.id) continue;
			if (CLOSED_STATUSES.has(item.status)) continue;
			await stripe.subscriptions.cancel(item.id);
			canceled++;
		}
	}
	return canceled;
}

export interface FileStore {
	name: string;
	listKeys(prefix: string): Promise<string[]>;
	deleteKeys(keys: string[]): Promise<void>;
}

/** Apaga o que está nas pastas, menos o que outra campanha ainda usa. */
export async function deleteFolders(
	store: FileStore,
	prefixes: readonly string[],
	keep: ReadonlySet<string>,
): Promise<number> {
	let removed = 0;
	for (const prefix of prefixes) {
		const keys = (await store.listKeys(prefix)).filter(
			(key) => key.startsWith(prefix) && !keep.has(key),
		);
		for (let i = 0; i < keys.length; i += 1000)
			await store.deleteKeys(keys.slice(i, i + 1000));
		removed += keys.length;
	}
	return removed;
}

export interface DeletedData {
	deleted: boolean;
	campaign_ids: string[];
	keep_keys: string[];
}

export interface DeleteAccountDeps {
	/** `null` quando o Stripe não está configurado: ninguém é cobrado. */
	cancelSubscriptions: (() => Promise<number>) | null;
	deleteData: () => Promise<DeletedData>;
	/** Pastas `<usuário>/`. */
	imageStores: FileStore[];
	/** Pastas `library/<campanha>/`. */
	libraryStore: FileStore | null;
}

const reason = (error: unknown) =>
	error instanceof Error ? error.message : "erro desconhecido";

export async function deleteAccount(
	userId: string,
	body: unknown,
	deps: DeleteAccountDeps,
	log: Pick<Console, "error"> = console,
): Promise<{ status: number; body: Record<string, unknown> }> {
	const confirm =
		body && typeof body === "object"
			? (body as { confirm?: unknown }).confirm
			: null;
	if (confirm !== DELETE_ACCOUNT_WORD)
		return {
			status: 400,
			body: { error: `Digite ${DELETE_ACCOUNT_WORD} para confirmar.` },
		};
	// O id vira nome de pasta: vazio ou estranho apagaria arquivo alheio.
	if (!isUuid(userId)) return { status: 401, body: { error: "Unauthorized" } };

	if (deps.cancelSubscriptions) {
		try {
			await deps.cancelSubscriptions();
		} catch (error) {
			log.error("delete-account: cobrança:", reason(error));
			return {
				status: 502,
				body: {
					error:
						"Não foi possível cancelar a sua assinatura agora. Sua conta não foi excluída: tente de novo em alguns minutos.",
				},
			};
		}
	}

	let data: DeletedData;
	try {
		data = await deps.deleteData();
	} catch (error) {
		log.error("delete-account: banco:", reason(error));
		return {
			status: 500,
			body: {
				error:
					"Não foi possível excluir a conta agora. Seus dados continuam aqui: tente de novo em alguns minutos.",
			},
		};
	}

	const keep = new Set(data.keep_keys);
	const jobs: [FileStore, string[]][] = deps.imageStores.map((store) => [
		store,
		[`${userId}/`],
	]);
	if (deps.libraryStore)
		jobs.push([
			deps.libraryStore,
			data.campaign_ids.filter(isUuid).map((id) => `library/${id}/`),
		]);
	for (const [store, prefixes] of jobs) {
		try {
			await deleteFolders(store, prefixes, keep);
		} catch (error) {
			// As pastas ficam no log para a limpeza manual.
			log.error(
				`delete-account: arquivos em ${store.name} (${prefixes.join(", ")}):`,
				reason(error),
			);
		}
	}
	return { status: 200, body: { deleted: true } };
}
