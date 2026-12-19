// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { authState, getMyAdminCapabilities } = vi.hoisted(() => ({
	authState: { userId: null as string | null, loading: false },
	getMyAdminCapabilities: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
	useAuth: () => ({
		loading: authState.loading,
		session: authState.userId ? { user: { id: authState.userId } } : null,
	}),
}));

vi.mock("./admin-api", () => ({ getMyAdminCapabilities }));

import { useAdminCapabilities } from "./use-admin-capabilities";

describe("useAdminCapabilities", () => {
	beforeEach(() => {
		getMyAdminCapabilities.mockReset();
		authState.userId = null;
		authState.loading = false;
	});
	afterEach(() => cleanup());

	it("não chama a RPC quando deslogado", () => {
		const { result } = renderHook(() => useAdminCapabilities());
		expect(getMyAdminCapabilities).not.toHaveBeenCalled();
		expect(result.current.isPlatformAdmin).toBe(false);
		expect(result.current.isLoading).toBe(false);
	});

	it("carrega capabilities do usuário autenticado", async () => {
		authState.userId = "user-a";
		getMyAdminCapabilities.mockResolvedValue({
			isSuperAdmin: false,
			isPlatformAdmin: true,
		});
		const { result } = renderHook(() => useAdminCapabilities());
		expect(result.current.isLoading).toBe(true);
		await waitFor(() => expect(result.current.isLoading).toBe(false));
		expect(result.current.isPlatformAdmin).toBe(true);
		expect(result.current.isSuperAdmin).toBe(false);
	});

	it("descarta resposta antiga depois de trocar de usuário", async () => {
		let resolveA: (v: unknown) => void = () => {};
		getMyAdminCapabilities.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					resolveA = resolve;
				}),
		);
		authState.userId = "user-a";
		const { result, rerender } = renderHook(() => useAdminCapabilities());

		authState.userId = "user-b";
		getMyAdminCapabilities.mockResolvedValueOnce({
			isSuperAdmin: false,
			isPlatformAdmin: false,
		});
		rerender();
		await waitFor(() => expect(result.current.isLoading).toBe(false));

		await act(async () => {
			resolveA({ isSuperAdmin: true, isPlatformAdmin: true });
		});
		expect(result.current.isSuperAdmin).toBe(false);
		expect(result.current.isPlatformAdmin).toBe(false);
	});

	it("expõe erro traduzido e permite tentar de novo", async () => {
		authState.userId = "user-a";
		getMyAdminCapabilities.mockRejectedValueOnce(new Error("boom"));
		const { result } = renderHook(() => useAdminCapabilities());
		await waitFor(() => expect(result.current.error).not.toBeNull());
		getMyAdminCapabilities.mockResolvedValueOnce({
			isSuperAdmin: true,
			isPlatformAdmin: true,
		});
		act(() => result.current.refresh());
		await waitFor(() => expect(result.current.isSuperAdmin).toBe(true));
		expect(result.current.error).toBeNull();
	});
});
