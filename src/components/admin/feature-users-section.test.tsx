// @vitest-environment jsdom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import type { FeatureUserRow } from "@/lib/admin/admin-api";
import { AdminApiError } from "@/lib/admin/admin-errors";

const api = vi.hoisted(() => ({
	list: vi.fn(),
	grant: vi.fn(),
	revoke: vi.fn(),
}));

vi.mock("@/lib/admin/admin-api", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/admin/admin-api")>()),
	adminListFeatureUsers: api.list,
	adminGrantUserFeature: api.grant,
	adminRevokeUserFeature: api.revoke,
}));

import { FeatureUsersSection } from "./feature-users-section";

const rows: FeatureUserRow[] = [
	{
		userId: "u1",
		email: "b***@exemplo.com",
		feature: "vtt_v2",
		grantedByMasked: "g***@exemplo.com",
		grantedAt: "2026-12-30T12:00:00Z",
		note: null,
	},
];

function renderSection() {
	return render(
		<ToastProvider>
			<FeatureUsersSection />
		</ToastProvider>,
	);
}

function emailInput() {
	return screen.getByLabelText("E-mail da pessoa") as HTMLInputElement;
}

function submit() {
	fireEvent.submit(emailInput().closest("form") as HTMLFormElement);
}

describe("FeatureUsersSection", () => {
	beforeEach(() => {
		api.list.mockReset();
		api.grant.mockReset();
		api.revoke.mockReset();
		api.list.mockResolvedValue(rows);
	});
	afterEach(cleanup);

	it("lista quem tem a Mesa V2 e quem liberou", async () => {
		renderSection();
		expect(await screen.findByText("b***@exemplo.com")).toBeTruthy();
		expect(screen.getByText("Liberado por g***@exemplo.com")).toBeTruthy();
		expect(api.list).toHaveBeenCalledWith("vtt_v2");
	});

	it("lista vazia explica que ninguém foi liberado", async () => {
		api.list.mockResolvedValue([]);
		renderSection();
		expect(
			await screen.findByText("Ninguém com a Mesa V2 liberada individualmente"),
		).toBeTruthy();
	});

	it("libera por e-mail normalizado, limpa o campo e recarrega", async () => {
		api.grant.mockResolvedValue({
			userId: "u2",
			email: "nova@exemplo.com",
			alreadyGranted: false,
			grantedAt: "2026-12-30T12:00:00Z",
			note: null,
		});
		renderSection();
		await screen.findByText("b***@exemplo.com");
		fireEvent.change(emailInput(), {
			target: { value: "  Nova@Exemplo.com " },
		});
		submit();
		expect(await screen.findByText("Mesa V2 liberada")).toBeTruthy();
		expect(api.grant).toHaveBeenCalledWith("nova@exemplo.com", "vtt_v2");
		await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2));
		expect(emailInput().value).toBe("");
	});

	it("valida o e-mail antes de chamar o banco", async () => {
		renderSection();
		await screen.findByText("b***@exemplo.com");
		submit();
		expect(screen.getByRole("alert").textContent).toBe(
			"Informe o e-mail da conta.",
		);
		fireEvent.change(emailInput(), { target: { value: "sem-arroba" } });
		submit();
		expect(screen.getByRole("alert").textContent).toBe(
			"Informe um e-mail válido.",
		);
		expect(api.grant).not.toHaveBeenCalled();
	});

	it("avisa conta já liberada e conta não encontrada", async () => {
		renderSection();
		await screen.findByText("b***@exemplo.com");
		api.grant.mockResolvedValueOnce({
			userId: "u1",
			email: "beta@exemplo.com",
			alreadyGranted: true,
			grantedAt: null,
			note: null,
		});
		fireEvent.change(emailInput(), { target: { value: "beta@exemplo.com" } });
		submit();
		expect(
			await screen.findByText("Esta conta já tem a Mesa V2."),
		).toBeTruthy();

		api.grant.mockRejectedValueOnce(
			new AdminApiError("not_found", "não achou", "P0002"),
		);
		fireEvent.change(emailInput(), { target: { value: "x@exemplo.com" } });
		submit();
		expect(
			await screen.findByText(
				"Conta não encontrada ou com e-mail ainda não confirmado.",
			),
		).toBeTruthy();
	});

	it("tira o acesso da pessoa e recarrega", async () => {
		api.revoke.mockResolvedValue({ userId: "u1", revoked: true });
		renderSection();
		const button = await screen.findByRole("button", {
			name: "Tirar a Mesa V2 de b***@exemplo.com",
		});
		expect(button.className).toContain("min-h-[44px]");
		fireEvent.click(button);
		expect(await screen.findByText("Mesa V2 retirada")).toBeTruthy();
		expect(api.revoke).toHaveBeenCalledWith("u1", "vtt_v2");
		await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2));
	});

	it("sessão sem permissão mostra o aviso e deixa recarregar", async () => {
		api.list.mockRejectedValueOnce(
			new AdminApiError("permission", "sem permissão", "42501"),
		);
		renderSection();
		expect(
			await screen.findByText(
				"Sua sessão não tem mais permissão para gerenciar a Mesa V2.",
			),
		).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Recarregar pessoas" }));
		expect(await screen.findByText("b***@exemplo.com")).toBeTruthy();
	});
});
