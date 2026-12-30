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
import { AdminApiError } from "@/lib/admin/admin-errors";

const api = vi.hoisted(() => ({ grant: vi.fn() }));

vi.mock("@/lib/admin/admin-api", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/admin/admin-api")>()),
	adminGrantUserFeature: api.grant,
}));

import { GrantFeatureForm } from "./feature-users-section";

const onGranted = vi.fn();
const onCancel = vi.fn();

function renderForm() {
	return render(
		<ToastProvider>
			<GrantFeatureForm onGranted={onGranted} onCancel={onCancel} />
		</ToastProvider>,
	);
}

function emailInput() {
	return screen.getByLabelText("E-mail da pessoa") as HTMLInputElement;
}

function submit() {
	fireEvent.submit(emailInput().closest("form") as HTMLFormElement);
}

describe("GrantFeatureForm", () => {
	beforeEach(() => {
		api.grant.mockReset();
		onGranted.mockReset();
		onCancel.mockReset();
	});
	afterEach(cleanup);

	it("libera por e-mail normalizado, limpa o campo e avisa a tela", async () => {
		api.grant.mockResolvedValue({
			userId: "u2",
			email: "nova@exemplo.com",
			alreadyGranted: false,
			grantedAt: "2026-12-30T12:00:00Z",
			note: null,
		});
		renderForm();
		fireEvent.change(emailInput(), {
			target: { value: "  Nova@Exemplo.com " },
		});
		submit();
		expect(await screen.findByText("Mesa V2 liberada")).toBeTruthy();
		expect(api.grant).toHaveBeenCalledWith("nova@exemplo.com", "vtt_v2");
		await waitFor(() => expect(onGranted).toHaveBeenCalledTimes(1));
		expect(emailInput().value).toBe("");
	});

	it("valida o e-mail antes de chamar o banco", () => {
		renderForm();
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

	it("avisa conta já liberada e conta não encontrada, sem recarregar", async () => {
		renderForm();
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
		expect(onGranted).not.toHaveBeenCalled();
	});

	it("Fechar tem alvo de 44px e chama onCancel", () => {
		renderForm();
		const close = screen.getByRole("button", { name: "Fechar" });
		expect(close.className).toContain("min-h-[44px]");
		fireEvent.click(close);
		expect(onCancel).toHaveBeenCalledTimes(1);
	});
});
