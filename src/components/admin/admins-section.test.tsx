// @vitest-environment jsdom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import type { PlatformAdminRow } from "@/lib/admin/admin-api";
import { AdminApiError } from "@/lib/admin/admin-errors";

const api = vi.hoisted(() => ({
	list: vi.fn(),
	grant: vi.fn(),
	revoke: vi.fn(),
}));

vi.mock("@/lib/admin/admin-api", async (importOriginal) => {
	const original =
		await importOriginal<typeof import("@/lib/admin/admin-api")>();
	return {
		...original,
		adminListPlatformAdmins: api.list,
		adminGrantPlatformAdmin: api.grant,
		adminRevokePlatformAdmin: api.revoke,
	};
});

vi.mock("@tanstack/react-router", async (importOriginal) => {
	const original =
		await importOriginal<typeof import("@tanstack/react-router")>();
	return {
		...original,
		Link: ({
			to,
			children,
			onClick,
			...rest
		}: {
			to: string;
			children?: React.ReactNode;
			onClick?: () => void;
		} & Record<string, unknown>) => (
			<a href={to} onClick={onClick} {...rest}>
				{children}
			</a>
		),
	};
});

import type React from "react";
import { AdminShell } from "./admin-shell";
import { AdminsSection, formatAdminDateBrt } from "./admins-section";

const rows: PlatformAdminRow[] = [
	{
		userId: "u1",
		email: "carla.mestre@exemplo.com",
		grantedBy: "super",
		grantedByEmail: "luiz@exemplo.com",
		grantedAt: "2026-12-18T22:40:00Z",
		note: "Suporte de mesas",
	},
	{
		userId: "u2",
		email: "bruno.gm@exemplo.com",
		grantedBy: "super",
		grantedByEmail: null,
		grantedAt: "2026-12-19T01:05:00Z",
		note: null,
	},
];

function renderSection() {
	return render(
		<ToastProvider>
			<AdminsSection />
		</ToastProvider>,
	);
}

async function ready() {
	await waitFor(() =>
		expect(document.querySelector("[data-admin-row]")).not.toBeNull(),
	);
}

function typeEmail(value: string) {
	fireEvent.change(screen.getByLabelText("E-mail"), { target: { value } });
}

function submitGrant() {
	fireEvent.submit(
		screen
			.getByRole("button", { name: /Conceder admin/ })
			.closest("form") as HTMLFormElement,
	);
}

describe("AdminsSection", () => {
	beforeEach(() => {
		cleanup();
		api.list.mockReset();
		api.grant.mockReset();
		api.revoke.mockReset();
		api.list.mockResolvedValue(rows);
	});
	afterEach(() => cleanup());

	it("mostra skeleton sólido enquanto carrega", () => {
		api.list.mockReturnValue(new Promise(() => {}));
		renderSection();
		const loading = document.querySelector("[data-admin-list-loading]");
		expect(loading).not.toBeNull();
		expect(loading?.className).not.toContain("blur");
	});

	it("formata datas em BRT com o padrão do mock", () => {
		expect(formatAdminDateBrt("2026-12-18T22:40:00Z")).toBe("18/12/2026 19:40");
		expect(formatAdminDateBrt("2026-12-19T02:30:00Z")).toBe("18/12/2026 23:30");
		expect(formatAdminDateBrt("x")).toBe("—");
	});

	it("renderiza tabela desktop e cards mobile com tabular-nums e badges neutros", async () => {
		renderSection();
		await ready();
		const table = document.querySelector("[data-admin-table]");
		const cards = document.querySelector("[data-admin-cards]");
		expect(table?.className).toContain("md:table");
		expect(cards?.className).toContain("md:hidden");
		const dates = document.querySelectorAll("[data-admin-date]");
		expect(dates.length).toBe(4);
		for (const date of dates) {
			expect(date.className).toContain("tabular-nums");
		}
		expect(screen.getAllByText("18/12/2026 19:40").length).toBe(2);
		const badges = screen.getAllByText("Pilotos");
		expect(badges.length).toBe(4);
		for (const badge of badges) {
			expect(badge.className).toContain("text-muted-foreground");
		}
		expect(document.querySelector("[data-admin-count]")?.textContent).toContain(
			"2",
		);
		expect(
			document.querySelector("[data-admin-count] .tabular-nums"),
		).not.toBeNull();
	});

	it("mostra estado vazio", async () => {
		api.list.mockResolvedValue([]);
		renderSection();
		await screen.findByText("Nenhum administrador delegado ainda");
		expect(document.querySelector("[data-admin-count]")?.textContent).toContain(
			"0",
		);
	});

	it("erro de carregamento mostra Tentar novamente e recarrega", async () => {
		api.list.mockRejectedValueOnce(new Error("boom"));
		renderSection();
		const retry = await screen.findByRole("button", {
			name: "Tentar novamente",
		});
		expect(retry.className).toContain("min-h-[44px]");
		fireEvent.click(retry);
		await ready();
		expect(api.list).toHaveBeenCalledTimes(2);
	});

	it("sessão revogada (42501) mostra aviso de permissão", async () => {
		api.list.mockRejectedValueOnce(
			new AdminApiError(
				"permission",
				"Sua sessão não tem permissão para esta ação.",
				"42501",
			),
		);
		renderSection();
		await screen.findByText(
			"Sua sessão não tem mais permissão para gerenciar administradores.",
		);
	});

	it("valida e-mail vazio e inválido sem chamar a RPC", async () => {
		renderSection();
		await ready();
		submitGrant();
		expect((await screen.findByRole("alert")).textContent).toBe(
			"Informe o e-mail da conta.",
		);
		typeEmail("sem-arroba");
		submitGrant();
		expect((await screen.findByRole("alert")).textContent).toBe(
			"Informe um e-mail válido.",
		);
		expect(api.grant).not.toHaveBeenCalled();
	});

	it("concede admin: limpa o formulário, recarrega a lista e mostra toast info", async () => {
		api.grant.mockResolvedValue({
			userId: "u3",
			email: "nova@exemplo.com",
			alreadyAdmin: false,
			grantedAt: "2026-12-19T12:00:00Z",
			note: null,
		});
		renderSection();
		await ready();
		typeEmail("  Nova@Exemplo.com ");
		fireEvent.change(screen.getByLabelText("Nota opcional"), {
			target: { value: "apoio" },
		});
		submitGrant();
		const toast = await screen.findByText("Administrador concedido");
		expect(api.grant).toHaveBeenCalledWith("nova@exemplo.com", "apoio");
		expect((screen.getByLabelText("E-mail") as HTMLInputElement).value).toBe(
			"",
		);
		expect(
			(screen.getByLabelText("Nota opcional") as HTMLInputElement).value,
		).toBe("");
		await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2));
		const toastEl = toast.closest("[class*='backdrop-blur']");
		expect(toastEl?.className).toContain("backdrop-blur-none");
	});

	it("e-mail não encontrado (P0002) mostra erro inline", async () => {
		api.grant.mockRejectedValue(
			new AdminApiError(
				"not_found",
				"Conta não encontrada ou com e-mail ainda não confirmado.",
				"P0002",
			),
		);
		renderSection();
		await ready();
		typeEmail("ninguem@exemplo.com");
		submitGrant();
		expect((await screen.findByRole("alert")).textContent).toBe(
			"Conta não encontrada ou com e-mail ainda não confirmado.",
		);
		expect(api.list).toHaveBeenCalledTimes(1);
	});

	it("conta já admin mostra erro inline", async () => {
		api.grant.mockResolvedValue({
			userId: "u1",
			email: "carla.mestre@exemplo.com",
			alreadyAdmin: true,
			grantedAt: null,
			note: null,
		});
		renderSection();
		await ready();
		typeEmail("carla.mestre@exemplo.com");
		submitGrant();
		expect((await screen.findByRole("alert")).textContent).toBe(
			"Esta conta já é administradora.",
		);
		expect((screen.getByLabelText("E-mail") as HTMLInputElement).value).toBe(
			"carla.mestre@exemplo.com",
		);
	});

	async function openRevokeDialog() {
		await ready();
		fireEvent.click(
			screen.getAllByRole("button", {
				name: "Revogar acesso de carla.mestre@exemplo.com",
			})[0],
		);
		return screen.findByRole("dialog");
	}

	it("revogar: diálogo sólido; cancelar não chama a RPC", async () => {
		renderSection();
		const dialog = await openRevokeDialog();
		expect(dialog.className).toContain("backdrop-blur-none");
		const overlay = document.querySelector("[data-slot='dialog-overlay']");
		expect(overlay?.className).toContain("backdrop-blur-none");
		const close = within(dialog).getByRole("button", { name: "Fechar" });
		expect(close.className).toContain("size-[44px]");
		fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		expect(api.revoke).not.toHaveBeenCalled();
	});

	it("revogar: confirmar chama a RPC, fecha, recarrega e mostra toast", async () => {
		api.revoke.mockResolvedValue({ userId: "u1", revoked: true });
		renderSection();
		const dialog = await openRevokeDialog();
		fireEvent.click(
			within(dialog).getByRole("button", { name: "Revogar acesso" }),
		);
		await screen.findByText("Acesso revogado");
		expect(api.revoke).toHaveBeenCalledWith("u1");
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2));
	});

	it("polimentos SA-4: placeholder legível, botão roxo chapado e erro sem borda destructive", async () => {
		renderSection();
		await ready();
		for (const label of ["E-mail", "Nota opcional"]) {
			const input = screen.getByLabelText(label);
			expect(input.className).toContain("placeholder:text-muted-foreground!");
			expect(input.className).toContain("aria-invalid:border-primary!");
			// A classe base do Input continua no DOM; o "!" garante a borda primária (provado no measures.json).
		}
		const grant = document.querySelector("[data-admin-grant-button]");
		expect(grant?.className).toContain("bg-primary");
		expect(grant?.className).toContain("bg-none");
		expect(grant?.className).toContain("text-primary-foreground");
		expect(grant?.className).not.toContain("linear-gradient");
	});

	it("polimentos SA-5: Conceder admin usa Button do DS chapado com spinner ao salvar", async () => {
		renderSection();
		await ready();
		const grant = document.querySelector(
			"[data-admin-grant-button]",
		) as HTMLButtonElement;
		expect(grant.getAttribute("data-slot")).toBe("button");
		expect(grant.style.backgroundImage).toBe("none");
		let release: () => void = () => {};
		api.grant.mockReturnValue(
			new Promise<void>((resolve) => {
				release = resolve;
			}),
		);
		fireEvent.change(screen.getByLabelText("E-mail"), {
			target: { value: "novo@exemplo.com" },
		});
		fireEvent.submit(grant.closest("form") as HTMLFormElement);
		await waitFor(() =>
			expect(
				document.querySelector("[data-admin-grant-spinner]"),
			).not.toBeNull(),
		);
		expect(
			document
				.querySelector("[data-admin-grant-spinner]")
				?.getAttribute("class"),
		).toContain("animate-spin");
		release();
		await waitFor(() =>
			expect(document.querySelector("[data-admin-grant-spinner]")).toBeNull(),
		);
	});
});

describe("AdminShell gaveta mobile (R1 e R2)", () => {
	beforeEach(() => cleanup());
	afterEach(() => cleanup());

	function renderShell() {
		render(
			<AdminShell
				section="admins"
				onSectionChange={() => {}}
				isSuperAdmin
				email="super@exemplo.com"
			>
				<p>conteúdo</p>
			</AdminShell>,
		);
		return screen.getByRole("button", { name: "Abrir menu do console" });
	}

	function drawer() {
		return document.querySelector<HTMLElement>("[data-admin-drawer]");
	}

	it("R1: com a gaveta aberta, o botão do topo mantém o ícone de menu e só existe um X", () => {
		const trigger = renderShell();
		fireEvent.click(trigger);
		expect(drawer()).not.toBeNull();
		expect(trigger.querySelector("svg.lucide-x")).toBeNull();
		expect(trigger.querySelector("svg.lucide-menu")).not.toBeNull();
		expect(document.querySelectorAll("svg.lucide-x").length).toBe(1);
		const closes = screen.getAllByRole("button", {
			name: "Fechar menu do console",
		});
		const withX = closes.filter((b) => b.querySelector("svg.lucide-x"));
		expect(withX.length).toBe(1);
	});

	it("R2: abrir move o foco para dentro; Tab e Shift+Tab ficam presos; Escape fecha e devolve o foco", async () => {
		const trigger = renderShell();
		trigger.focus();
		fireEvent.click(trigger);
		const root = drawer() as HTMLElement;
		const closeButton = root.querySelector<HTMLElement>(
			"[data-admin-drawer-close]",
		) as HTMLElement;
		await waitFor(() => expect(document.activeElement).toBe(closeButton));

		const focusable = [
			...root.querySelectorAll<HTMLElement>(
				'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
			),
		];
		const first = focusable[0];
		const last = focusable[focusable.length - 1];
		expect(focusable.length).toBeGreaterThan(1);

		last.focus();
		fireEvent.keyDown(last, { key: "Tab" });
		expect(document.activeElement).toBe(first);

		first.focus();
		fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
		expect(document.activeElement).toBe(last);

		fireEvent.keyDown(document.activeElement as HTMLElement, {
			key: "Escape",
		});
		await waitFor(() => expect(drawer()).toBeNull());
		expect(document.activeElement).toBe(trigger);
	});

	it("R2: fechar pelo botão X da gaveta devolve o foco ao seletor que abriu", async () => {
		renderShell();
		const selector = document.querySelector<HTMLButtonElement>(
			"[data-admin-section-selector]",
		) as HTMLButtonElement;
		selector.focus();
		fireEvent.click(selector);
		const root = drawer() as HTMLElement;
		fireEvent.click(
			root.querySelector("[data-admin-drawer-close]") as HTMLElement,
		);
		await waitFor(() => expect(drawer()).toBeNull());
		expect(document.activeElement).toBe(selector);
	});
});
