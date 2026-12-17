import { beforeEach, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({
	result: { data: [] as unknown[] | null, error: null as unknown },
	calls: [] as string[][],
}));
vi.mock("./supabase", () => ({
	getSupabase: () => ({
		from: () => ({
			select: () => ({
				in: async (_column: string, ids: string[]) => {
					server.calls.push(ids);
					return server.result;
				},
			}),
		}),
	}),
}));

import { attachSessionDmNotes } from "./session-dm-notes";

beforeEach(() => {
	server.calls = [];
	server.result = { data: [], error: null };
});

it("junta a nota separada à sessão dela", async () => {
	server.result.data = [{ session_id: "a", notes: "Irene é a traidora" }];
	expect(await attachSessionDmNotes([{ id: "a" }, { id: "b" }])).toEqual([
		{ id: "a", dmNotes: "Irene é a traidora" },
		{ id: "b" },
	]);
});

it("antes da migração, mantém a nota que ainda está na sessão", async () => {
	server.result = { data: null, error: { code: "PGRST205" } };
	const antiga = { id: "a", dmNotes: "guardada no lugar antigo" };
	expect(await attachSessionDmNotes([antiga])).toEqual([antiga]);
});

it("falha de leitura não vira nota vazia", async () => {
	server.result = { data: null, error: { code: "57014" } };
	await expect(attachSessionDmNotes([{ id: "a" }])).rejects.toEqual({
		code: "57014",
	});
});

it("divide campanhas longas em consultas menores", async () => {
	await attachSessionDmNotes(
		Array.from({ length: 170 }, (_, n) => ({ id: `s${n}` })),
	);
	expect(server.calls.map((ids) => ids.length)).toEqual([80, 80, 10]);
});
