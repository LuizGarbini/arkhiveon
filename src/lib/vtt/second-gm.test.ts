// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setSecondGM, useSecondGM } from "./second-gm";

const api = vi.hoisted(() => ({
	read: vi.fn(),
	rpc: vi.fn(),
	removeChannel: vi.fn(),
	on: vi.fn(),
}));
vi.mock("@/lib/supabase", () => ({
	getSupabase: () => ({
		...api,
		from: () => ({
			select: () => ({
				eq: (_key: string, id: string) => ({
					abortSignal: (signal: AbortSignal) => ({
						maybeSingle: () => api.read(id, signal),
					}),
				}),
			}),
		}),
		channel: () => ({ on: api.on }),
	}),
}));
const granted = { data: { user_id: "co" }, error: null };
const revoked = { data: { user_id: null }, error: null };
let onChange: () => void;
let onSystem: (message: { extension: string; status: string }) => void;
let onStatus: (status: string) => void;
beforeEach(() => {
	vi.clearAllMocks();
	api.read.mockResolvedValue(granted);
	onSystem = () => {};
	api.on.mockImplementation((event, _filter, listener) => {
		if (event === "system") onSystem = listener;
		else onChange = listener;
		return {
			on: api.on,
			subscribe: (callback: typeof onStatus) => {
				onStatus = callback;
				return {};
			},
		};
	});
});
afterEach(cleanup);

describe("Segundo mestre na sessão do VTT", () => {
	it("revalida pelo banco ao receber um aviso e limpa o canal ao sair", async () => {
		const { result, unmount } = renderHook(() => useSecondGM("piloto"));
		await waitFor(() => expect(result.current.userId).toBe("co"));
		expect(api.on).toHaveBeenCalledWith(
			"postgres_changes",
			expect.objectContaining({
				filter: "campaign_id=eq.piloto",
				event: "UPDATE",
			}),
			expect.any(Function),
		);
		api.read.mockResolvedValue(revoked);
		await act(async () => onChange());
		expect(result.current).toMatchObject({ ready: true, userId: null });
		unmount();
		expect(api.removeChannel).toHaveBeenCalledOnce();
	});
	it("revalida uma revogação entre a reconexão e a confirmação do Postgres", async () => {
		const { result, unmount } = renderHook(() => useSecondGM("piloto"));
		await waitFor(() => expect(result.current.userId).toBe("co"));
		const confirmed = { extension: "postgres_changes", status: "ok" };
		await act(async () => onSystem(confirmed));
		await act(async () => onStatus("CHANNEL_ERROR"));
		await act(async () => onStatus("SUBSCRIBED"));
		api.read.mockResolvedValue(revoked);
		await act(async () => onSystem(confirmed));
		expect(result.current).toMatchObject({ ready: true, userId: null });
		unmount();
		const reads = api.read.mock.calls.length;
		onStatus("SUBSCRIBED");
		onSystem(confirmed);
		expect(api.read).toHaveBeenCalledTimes(reads);
	});
	it("descarta uma resposta atrasada ao mudar de campanha ou revogar", async () => {
		const { result, rerender } = renderHook((id: string) => useSecondGM(id), {
			initialProps: "a",
		});
		await waitFor(() => expect(result.current.ready).toBe(true));
		let finish!: (result: typeof granted) => void;
		api.read.mockReturnValueOnce(
			new Promise((resolve) => {
				finish = resolve;
			}),
		);
		act(() => result.current.refresh());
		api.read.mockResolvedValue({ data: null, error: null });
		rerender("b");
		expect(result.current.userId).toBeNull();
		await act(async () => finish(granted));
		expect(result.current).toMatchObject({ userId: null, ready: false });
		expect(api.read.mock.calls[1][1].aborted).toBe(true);
	});
	it("fecha o acesso quando a verificação falha e permite nova leitura", async () => {
		const { result } = renderHook(() => useSecondGM("piloto"));
		await waitFor(() => expect(result.current.ready).toBe(true));
		api.read.mockRejectedValueOnce(new Error("offline"));
		await act(async () => result.current.refresh());
		expect(result.current).toMatchObject({
			ready: false,
			error: true,
			userId: null,
		});
		await act(async () => window.dispatchEvent(new Event("online")));
		expect(result.current).toMatchObject({ ready: true, userId: "co" });
	});
	it("não assina canais fora do piloto nem consulta uma campanha ausente", async () => {
		api.read.mockResolvedValue({ data: null, error: null });
		const { rerender } = renderHook((id: string | null) => useSecondGM(id), {
			initialProps: null as string | null,
		});
		expect(api.read).not.toHaveBeenCalled();
		await act(async () => rerender("fora"));
		expect(api.on).not.toHaveBeenCalled();
	});
	it("usa a função do titular para conceder e revogar e propaga recusas", async () => {
		api.rpc
			.mockResolvedValueOnce({ error: null })
			.mockResolvedValueOnce({ error: new Error("negado") });
		await setSecondGM("piloto", "co");
		expect(api.rpc).toHaveBeenCalledWith("set_vtt_second_gm", {
			p_campaign_id: "piloto",
			p_user_id: "co",
		});
		await expect(setSecondGM("piloto", null)).rejects.toThrow("negado");
		expect(api.rpc).toHaveBeenLastCalledWith("set_vtt_second_gm", {
			p_campaign_id: "piloto",
			p_user_id: null,
		});
	});
});
