// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import type {
	AdminUserRow,
	AuditLogRow,
	UserPlanRow,
} from "@/lib/admin/admin-api";

const api = vi.hoisted(() => ({
	listUsers: vi.fn(),
	lookup: vi.fn(),
	setPlan: vi.fn(),
	audit: vi.fn(),
}));

vi.mock("@/lib/admin/admin-api", async (importOriginal) => {
	const original =
		await importOriginal<typeof import("@/lib/admin/admin-api")>();
	return {
		...original,
		adminListUsers: api.listUsers,
		adminLookupUserPlan: api.lookup,
		adminSetUserPlan: api.setPlan,
		adminListAuditLog: api.audit,
	};
});

import { formatStorage, PlansSection } from "./plans-section";

function user(
	n: number,
	plan: "pro" | "free",
	confirmed = true,
	total = 42,
): AdminUserRow {
	return {
		userId: `u${n}`,
		email: `pessoa${n}@exemplo.com`,
		createdAt: "2026-12-18T22:40:00Z",
		emailConfirmedAt: confirmed ? "2026-12-18T22:41:00Z" : null,
		lastSignInAt: null,
		plan,
		isPlatformAdmin: false,
		isSuperAdmin: false,
		totalCount: total,
	};
}

const plan = (
	email: string,
	p: "pro" | "free",
	stripe: boolean,
): UserPlanRow => ({
	userId: "x",
	email,
	plan: p,
	storageUsedBytes: Math.round(128.4 * 1024 * 1024),
	stripeSubscriptionId: stripe ? "sub_1" : null,
	subscriptionStatus: stripe ? "active" : null,
	currentPeriodEnd: null,
	overLimitSince: null,
	hasActiveStripe: stripe,
});

const auditRows: AuditLogRow[] = [
	{
		id: "a1",
		actorId: "s",
		actorMasked: "g***@gmail.com",
		action: "set_user_plan",
		targetUserId: "u1",
		targetUserMasked: "p***@exemplo.com",
		targetCampaignId: null,
		targetCampaignName: null,
		metadata: { previous_plan: "free", new_plan: "pro" },
		createdAt: "2026-12-19T22:40:00Z",
	},
];

function renderPlans(isSuperAdmin: boolean) {
	return render(
		<ToastProvider>
			<PlansSection isSuperAdmin={isSuperAdmin} />
		</ToastProvider>,
	);
}

async function usersReady() {
	await waitFor(() =>
		expect(document.querySelector("[data-user-row]")).not.toBeNull(),
	);
}

describe("PlansSection — Super-Admin", () => {
	beforeEach(() => {
		cleanup();
		for (const fn of Object.values(api)) fn.mockReset();
		api.listUsers.mockResolvedValue([
			user(1, "free"),
			user(2, "pro"),
			user(3, "free", false),
		]);
		api.audit.mockResolvedValue(auditRows);
	});
	afterEach(() => cleanup());

	it("lista usuários paginados via admin_list_users com datas BRT", async () => {
		renderPlans(true);
		await usersReady();
		expect(api.listUsers).toHaveBeenCalledWith({
			search: "",
			limit: 20,
			offset: 0,
		});
		const table = document.querySelector("[data-users-table]") as HTMLElement;
		expect(within(table).getByText("pessoa2@exemplo.com")).toBeTruthy();
		expect(within(table).getAllByText("Pro").length).toBeGreaterThan(0);
		const date = table.querySelector("[data-user-date]") as HTMLElement;
		expect(date.textContent).toBe("18/12/2026 19:40");
		expect(date.className).toContain("tabular-nums");
		expect(
			document.querySelector("[data-users-pagination-label]")?.textContent,
		).toBe("Mostrando 1–3 de 42 usuários");
		expect(document.querySelectorAll("select").length).toBe(0);
		const pending = table.querySelector('[data-confirm-badge="pending"]');
		expect(pending?.textContent).toBe("Pendente");
	});

	it("busca por trecho de e-mail no submit", async () => {
		renderPlans(true);
		await usersReady();
		fireEvent.change(screen.getByLabelText("Buscar por e-mail"), {
			target: { value: " pessoa2 " },
		});
		fireEvent.submit(
			document.querySelector("[data-users-search]") as HTMLFormElement,
		);
		await waitFor(() =>
			expect(api.listUsers).toHaveBeenLastCalledWith({
				search: "pessoa2",
				limit: 20,
				offset: 0,
			}),
		);
	});

	it("pagina com Próxima usando offset do banco", async () => {
		api.listUsers.mockResolvedValue(
			Array.from({ length: 20 }, (_, i) => user(i + 1, "free")),
		);
		renderPlans(true);
		await usersReady();
		fireEvent.click(document.querySelector("[data-users-next]") as HTMLElement);
		await waitFor(() =>
			expect(api.listUsers).toHaveBeenLastCalledWith({
				search: "",
				limit: 20,
				offset: 20,
			}),
		);
	});

	it("filtra por plano com o Select do DS (varre e pagina no cliente)", async () => {
		renderPlans(true);
		await usersReady();
		api.listUsers.mockResolvedValue([
			user(1, "free", true, 3),
			user(2, "pro", true, 3),
			user(3, "free", true, 3),
		]);
		await act(async () => {
			fireEvent.click(
				document.querySelector("[data-plan-filter]") as HTMLElement,
			);
		});
		const option = await screen.findByRole("option", { name: "Pro" });
		await act(async () => {
			fireEvent.mouseMove(option);
		});
		await act(async () => {
			fireEvent.click(option);
		});
		await waitFor(() =>
			expect(api.listUsers).toHaveBeenLastCalledWith({
				search: "",
				limit: 100,
				offset: 0,
			}),
		);
		await waitFor(() => {
			const rows = document.querySelectorAll("[data-user-row]");
			expect(rows.length).toBe(1);
		});
		expect(
			document.querySelector("[data-users-pagination-label]")?.textContent,
		).toBe("Mostrando 1–1 de 1 usuários");
		expect(document.querySelectorAll("select").length).toBe(0);
	});

	it("Conceder Pro chama admin_set_user_plan, recarrega lista e auditoria, toast info sem blur", async () => {
		api.setPlan.mockResolvedValue(plan("pessoa1@exemplo.com", "pro", false));
		renderPlans(true);
		await usersReady();
		await waitFor(() => expect(api.audit).toHaveBeenCalledTimes(1));
		const listCalls = api.listUsers.mock.calls.length;
		const row = document.querySelectorAll("[data-user-row]")[0] as HTMLElement;
		fireEvent.click(within(row).getByText("Conceder Pro"));
		await waitFor(() =>
			expect(api.setPlan).toHaveBeenCalledWith("pessoa1@exemplo.com", "pro"),
		);
		await waitFor(() =>
			expect(api.listUsers.mock.calls.length).toBeGreaterThan(listCalls),
		);
		await waitFor(() => expect(api.audit).toHaveBeenCalledTimes(2));
		const toast = await screen.findByText("Plano Pro concedido");
		const closeToast = await screen.findByRole("button", {
			name: "Fechar notificação",
		});
		expect(closeToast.className).toContain("size-[44px]");
		const toastBox = closeToast.closest(".backdrop-blur-none");
		expect(toastBox).not.toBeNull();
		expect(toastBox?.className).not.toContain("backdrop-blur-md");
		const toastRoot = toast.closest("[data-no-blur], [class]") as HTMLElement;
		expect(toastRoot).not.toBeNull();
	});

	it("Voltar para Free consulta Stripe, abre diálogo sólido com aviso neutro e confirma", async () => {
		api.lookup.mockResolvedValue(plan("pessoa2@exemplo.com", "pro", true));
		api.setPlan.mockResolvedValue(plan("pessoa2@exemplo.com", "free", true));
		renderPlans(true);
		await usersReady();
		const row = document.querySelectorAll("[data-user-row]")[1] as HTMLElement;
		const button = within(row).getByText("Voltar para Free");
		expect(button.className).not.toContain("destructive");
		fireEvent.click(button);
		await waitFor(() =>
			expect(api.lookup).toHaveBeenCalledWith("pessoa2@exemplo.com"),
		);
		const dialog = await waitFor(() => {
			const d = document.querySelector("[data-plan-dialog]");
			expect(d).not.toBeNull();
			return d as HTMLElement;
		});
		expect(dialog.className).toContain("backdrop-blur-none");
		const note = dialog.querySelector('[data-stripe-note="active"]');
		expect(note?.textContent).toContain("webhook futuro do Stripe");
		expect(api.setPlan).not.toHaveBeenCalled();
		fireEvent.click(dialog.querySelector("[data-plan-confirm]") as HTMLElement);
		await waitFor(() =>
			expect(api.setPlan).toHaveBeenCalledWith("pessoa2@exemplo.com", "free"),
		);
		await waitFor(() =>
			expect(document.querySelector("[data-plan-dialog]")).toBeNull(),
		);
		await waitFor(() => expect(api.audit).toHaveBeenCalledTimes(2));
	});

	it("mostra erro com Tentar novamente", async () => {
		api.listUsers.mockRejectedValueOnce(new Error("falhou"));
		renderPlans(true);
		await waitFor(() =>
			expect(document.querySelector("[data-users-error]")).not.toBeNull(),
		);
		api.listUsers.mockResolvedValue([user(1, "free")]);
		fireEvent.click(screen.getByText("Tentar novamente"));
		await usersReady();
	});
});

describe("PlansSection — Admin delegado", () => {
	beforeEach(() => {
		cleanup();
		for (const fn of Object.values(api)) fn.mockReset();
		api.audit.mockResolvedValue(auditRows);
	});
	afterEach(() => cleanup());

	it("nunca chama admin_list_users e busca por e-mail exato", async () => {
		api.lookup.mockResolvedValue(plan("ana@exemplo.com", "pro", true));
		renderPlans(false);
		await waitFor(() => expect(api.audit).toHaveBeenCalled());
		expect(
			document.querySelector("[data-plans-mode='delegated']"),
		).not.toBeNull();
		expect(document.querySelector("[data-users-table]")).toBeNull();
		fireEvent.change(screen.getByLabelText("E-mail do usuário"), {
			target: { value: "ana@exemplo.com" },
		});
		fireEvent.submit(
			document.querySelector("[data-plan-lookup]") as HTMLFormElement,
		);
		const card = await waitFor(() => {
			const c = document.querySelector("[data-plan-user-card]");
			expect(c).not.toBeNull();
			return c as HTMLElement;
		});
		expect(api.lookup).toHaveBeenCalledWith("ana@exemplo.com");
		const storage = card.querySelector("[data-plan-storage]") as HTMLElement;
		expect(storage.textContent).toBe("128,4 MB");
		expect(storage.className).toContain("tabular-nums");
		expect(card.querySelector('[data-stripe-note="active"]')).not.toBeNull();
		expect(api.listUsers).not.toHaveBeenCalled();
	});

	it("rebaixa Pro para Free com confirmação sólida e atualiza card e auditoria", async () => {
		api.lookup.mockResolvedValue(plan("ana@exemplo.com", "pro", false));
		api.setPlan.mockResolvedValue(plan("ana@exemplo.com", "free", false));
		renderPlans(false);
		fireEvent.change(screen.getByLabelText("E-mail do usuário"), {
			target: { value: "ana@exemplo.com" },
		});
		fireEvent.submit(
			document.querySelector("[data-plan-lookup]") as HTMLFormElement,
		);
		await waitFor(() =>
			expect(document.querySelector("[data-plan-user-card]")).not.toBeNull(),
		);
		fireEvent.click(screen.getByText("Voltar para Free"));
		const dialog = await waitFor(() => {
			const d = document.querySelector("[data-plan-dialog]");
			expect(d).not.toBeNull();
			return d as HTMLElement;
		});
		expect(dialog.className).toContain("backdrop-blur-none");
		fireEvent.click(dialog.querySelector("[data-plan-confirm]") as HTMLElement);
		await waitFor(() =>
			expect(api.setPlan).toHaveBeenCalledWith("ana@exemplo.com", "free"),
		);
		await waitFor(() =>
			expect(
				document
					.querySelector("[data-plan-user-card] [data-plan-badge]")
					?.getAttribute("data-plan-badge"),
			).toBe("free"),
		);
		await waitFor(() => expect(api.audit).toHaveBeenCalledTimes(2));
		expect(api.listUsers).not.toHaveBeenCalled();
	});

	it("concede Pro direto quando não há Stripe ativo", async () => {
		api.lookup.mockResolvedValue(plan("bia@exemplo.com", "free", false));
		api.setPlan.mockResolvedValue(plan("bia@exemplo.com", "pro", false));
		renderPlans(false);
		fireEvent.change(screen.getByLabelText("E-mail do usuário"), {
			target: { value: "bia@exemplo.com" },
		});
		fireEvent.submit(
			document.querySelector("[data-plan-lookup]") as HTMLFormElement,
		);
		await waitFor(() =>
			expect(document.querySelector("[data-plan-user-card]")).not.toBeNull(),
		);
		fireEvent.click(screen.getByText("Conceder Pro"));
		await waitFor(() =>
			expect(api.setPlan).toHaveBeenCalledWith("bia@exemplo.com", "pro"),
		);
		expect(api.listUsers).not.toHaveBeenCalled();
	});

	it("mostra não encontrado", async () => {
		api.lookup.mockResolvedValue(null);
		renderPlans(false);
		fireEvent.change(screen.getByLabelText("E-mail do usuário"), {
			target: { value: "nada@exemplo.com" },
		});
		fireEvent.submit(
			document.querySelector("[data-plan-lookup]") as HTMLFormElement,
		);
		await waitFor(() =>
			expect(document.querySelector("[data-plan-not-found]")).not.toBeNull(),
		);
	});

	it("formata storage em pt-BR", () => {
		expect(formatStorage(0)).toBe("0,0 MB");
	});
});

describe("Auditoria", () => {
	beforeEach(() => {
		cleanup();
		for (const fn of Object.values(api)) fn.mockReset();
		api.lookup.mockResolvedValue(null);
	});
	afterEach(() => cleanup());

	it("renderiza registros com ação legível e data BRT tabular-nums", async () => {
		api.audit.mockResolvedValue(auditRows);
		renderPlans(false);
		await waitFor(() =>
			expect(document.querySelector("[data-audit-row]")).not.toBeNull(),
		);
		const table = document.querySelector("[data-audit-table]") as HTMLElement;
		expect(within(table).getByText("Alterou plano")).toBeTruthy();
		expect(within(table).getByText("Free → Pro")).toBeTruthy();
		const date = table.querySelector("[data-audit-date]") as HTMLElement;
		expect(date.textContent).toBe("19/12/2026 19:40");
		expect(date.className).toContain("tabular-nums");
	});

	it("estado vazio", async () => {
		api.audit.mockResolvedValue([]);
		renderPlans(false);
		await waitFor(() =>
			expect(document.querySelector("[data-audit-empty]")).not.toBeNull(),
		);
	});

	it("estado de erro com Tentar novamente", async () => {
		api.audit.mockRejectedValueOnce(new Error("falhou"));
		renderPlans(false);
		await waitFor(() =>
			expect(document.querySelector("[data-audit-error]")).not.toBeNull(),
		);
		api.audit.mockResolvedValue(auditRows);
		const audit = document.querySelector(
			"[data-admin-section='audit']",
		) as HTMLElement;
		fireEvent.click(within(audit).getByText("Tentar novamente"));
		await waitFor(() =>
			expect(document.querySelector("[data-audit-row]")).not.toBeNull(),
		);
	});
});
