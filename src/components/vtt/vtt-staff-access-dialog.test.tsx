// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import {
	type VTTStaffAccess,
	VTTStaffAccessDialog,
} from "./vtt-staff-access-dialog";

const api = vi.hoisted(() => ({
	rpc: vi.fn(),
	filter: vi.fn(),
	read: vi.fn(),
}));
vi.mock("@/lib/supabase", () => ({ getSupabase: () => ({ rpc: api.rpc }) }));
afterEach(() => {
	cleanup();
	vi.resetAllMocks();
});

const owner = { role: "owner", user_id: "m", email: "mestre@example.org" };
const colleague = { role: "editor", user_id: "a", email: "a@example.org" };

function open(
	access: VTTStaffAccess = {
		role: "owner",
		ownerId: "m",
		assignedId: null,
		refresh: vi.fn(),
	},
) {
	api.filter.mockReturnValue({ abortSignal: api.read });
	api.rpc.mockReturnValue({ in: api.filter });
	return render(
		<ToastProvider>
			<VTTStaffAccessDialog
				access={access}
				campaignId="camp"
				campaignName="Mesa"
				onClose={vi.fn()}
			/>
		</ToastProvider>,
	);
}

it.each(["delegate", "editor"] as const)(
	"não consulta a lista de e-mails para %s",
	(role) => {
		open({ role });
		expect(api.rpc).not.toHaveBeenCalled();
		expect(screen.queryByRole("combobox")).toBeNull();
	},
);
it("confere a titularidade ao abrir e permite repetir após uma falha", async () => {
	api.read
		.mockResolvedValueOnce({ data: [colleague], error: null })
		.mockResolvedValueOnce({ data: [owner, colleague], error: null });
	const refresh = vi.fn();
	open({ role: "owner", ownerId: "m", assignedId: "a", refresh });
	await screen.findByRole("alert");
	expect(screen.queryByRole("combobox")).toBeNull();
	expect(screen.queryByText(colleague.email)).toBeNull();
	fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
	const select = await screen.findByRole("combobox", {
		name: "Segundo mestre do VTT",
	});
	expect(select.textContent).toContain(colleague.email);
	expect(refresh).toHaveBeenCalledOnce();
	expect(api.rpc).toHaveBeenCalledWith("get_campaign_members", {
		p_campaign_id: "camp",
	});
	expect(api.filter).toHaveBeenCalledWith("role", ["owner", "editor"]);
});
it("evita indicar Somente eu se a lista não contém o segundo mestre atual", async () => {
	api.read.mockResolvedValue({ data: [owner, colleague], error: null });
	open({ role: "owner", ownerId: "m", assignedId: "b", refresh: vi.fn() });
	await screen.findByRole("alert");
	expect(screen.queryByText("Somente eu")).toBeNull();
});
it("explica como adicionar co-mestres quando ainda não há candidatos", async () => {
	api.read.mockResolvedValue({ data: [owner], error: null });
	open();
	expect(await screen.findByText(/Gerenciar jogadores/)).toBeTruthy();
	expect(screen.queryByRole("combobox")).toBeNull();
});
it("cancela a consulta da equipe quando o painel sai da tela", () => {
	api.read.mockReturnValue(new Promise(() => {}));
	const view = open();
	const [signal] = api.read.mock.calls[0];
	expect(signal.aborted).toBe(false);
	view.unmount();
	expect(signal.aborted).toBe(true);
});
