import { describe, expect, it, vi } from "vitest";
import {
	cancelAllSubscriptions,
	type DeleteAccountDeps,
	deleteAccount,
	type FileStore,
	type StripeCanceller,
} from "../../../supabase/functions/_shared/delete-account";

const USER = "aaaaaaaa-0000-4000-8000-000000000001";
const CAMPAIGN = "dddddddd-0000-4000-8000-000000000004";
const log = { error: vi.fn() };

function store(name: string, files: string[]) {
	const deleted: string[] = [];
	const fake: FileStore = {
		name,
		listKeys: async (prefix) => files.filter((key) => key.startsWith(prefix)),
		deleteKeys: async (keys) => {
			deleted.push(...keys);
		},
	};
	return { fake, deleted };
}

function setup(overrides: Partial<DeleteAccountDeps> = {}) {
	const order: string[] = [];
	const images = store("imagens", [
		`${USER}/usada.webp`,
		`${USER}/solta.webp`,
		"outro/foto.webp",
	]);
	const library = store("biblioteca", [
		`library/${CAMPAIGN}/livro.pdf`,
		`library/${CAMPAIGN}/livro.thumb.webp`,
		"library/outra/livro.pdf",
	]);
	const deps: DeleteAccountDeps = {
		cancelSubscriptions: async () => {
			order.push("cobrança");
			return 1;
		},
		deleteData: async () => {
			order.push("banco");
			return {
				deleted: true,
				campaign_ids: [CAMPAIGN],
				keep_keys: [`${USER}/usada.webp`],
			};
		},
		imageStores: [images.fake],
		libraryStore: library.fake,
		...overrides,
	};
	return { deps, order, images, library };
}

describe("deleteAccount", () => {
	it("cancela a cobrança antes dos dados e preserva imagem usada por outros", async () => {
		const { deps, order, images, library } = setup();
		const result = await deleteAccount(USER, { confirm: "EXCLUIR" }, deps, log);
		expect(result.status).toBe(200);
		expect(order).toEqual(["cobrança", "banco"]);
		expect(images.deleted).toEqual([`${USER}/solta.webp`]);
		expect(library.deleted).toEqual([
			`library/${CAMPAIGN}/livro.pdf`,
			`library/${CAMPAIGN}/livro.thumb.webp`,
		]);
	});

	it.each([null, {}, { confirm: "excluir" }, { confirm: true }])(
		"sem a palavra certa (%j) nada acontece",
		async (body) => {
			const { deps, order } = setup();
			expect((await deleteAccount(USER, body, deps, log)).status).toBe(400);
			expect(order).toEqual([]);
		},
	);

	it("id vazio nunca vira pasta", async () => {
		const { deps, order, images } = setup();
		const result = await deleteAccount("", { confirm: "EXCLUIR" }, deps, log);
		expect(result.status).toBe(401);
		expect(order).toEqual([]);
		expect(images.deleted).toEqual([]);
	});

	it("se o Stripe falhar, não apaga nada", async () => {
		const { deps, order, images } = setup({
			cancelSubscriptions: async () => {
				throw new Error("stripe fora");
			},
		});
		const result = await deleteAccount(USER, { confirm: "EXCLUIR" }, deps, log);
		expect(result.status).toBe(502);
		expect(order).toEqual([]);
		expect(images.deleted).toEqual([]);
	});

	it("se o banco falhar, os arquivos ficam", async () => {
		const { deps, images, library } = setup({
			deleteData: async () => {
				throw new Error("banco fora");
			},
		});
		const result = await deleteAccount(USER, { confirm: "EXCLUIR" }, deps, log);
		expect(result.status).toBe(500);
		expect(images.deleted).toEqual([]);
		expect(library.deleted).toEqual([]);
	});

	it("falha num armazenamento não impede o outro nem vira erro", async () => {
		const broken: FileStore = {
			name: "quebrado",
			listKeys: async () => {
				throw new Error("R2 fora");
			},
			deleteKeys: async () => {},
		};
		const { deps, library } = setup({ imageStores: [broken] });
		const result = await deleteAccount(USER, { confirm: "EXCLUIR" }, deps, log);
		expect(result.status).toBe(200);
		expect(library.deleted).toHaveLength(2);
		expect(log.error).toHaveBeenCalledWith(
			expect.stringContaining(`${USER}/`),
			"R2 fora",
		);
	});
});

describe("cancelAllSubscriptions", () => {
	function stripe(subs: { id: string; status: string; owner?: string }[]) {
		const cancel = vi.fn(async (id: string) => {
			const item = subs.find((sub) => sub.id === id);
			if (item) item.status = "canceled";
		});
		const rows = () =>
			subs.map(({ id, status, owner }) => ({
				id,
				status,
				customer: "cus_1",
				metadata: (owner ? { supabase_user_id: owner } : {}) as Record<
					string,
					string
				>,
			}));
		const client: StripeCanceller = {
			customers: {
				list: async () => ({
					data: [{ id: "cus_1", metadata: { supabase_user_id: USER } }],
				}),
			},
			subscriptions: {
				list: async () => ({ data: rows() }),
				search: async () => ({ data: [] }),
				cancel,
			},
		};
		return { client, cancel };
	}
	const user = {
		id: USER,
		email: "ana@x.test",
		email_confirmed_at: "2026-01-01",
	};

	it("encerra todas as abertas e ignora as já encerradas", async () => {
		const { client, cancel } = stripe([
			{ id: "s1", status: "active", owner: USER },
			{ id: "s2", status: "past_due", owner: USER },
			{ id: "s3", status: "canceled", owner: USER },
		]);
		expect(await cancelAllSubscriptions(client, user)).toBe(2);
		expect(cancel.mock.calls.flat()).toEqual(["s1", "s2"]);
	});

	it("nunca cancela a assinatura de outra conta", async () => {
		const { client, cancel } = stripe([
			{ id: "s1", status: "active", owner: "outra-conta" },
		]);
		expect(await cancelAllSubscriptions(client, user)).toBe(0);
		expect(cancel).not.toHaveBeenCalled();
	});
});
