// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { NotificationsPopover } from "@/components/notifications-popover";
import { ToastProvider } from "@/components/ui/toast";
import {
	subscribeToInviteChanges,
	useInviteRealtime,
} from "@/lib/invite-realtime";
import { useRPGStore } from "@/lib/store";
import { getSupabase } from "@/lib/supabase";

const adapter = vi.hoisted(() => {
	const row = {
		id: "invite-1",
		campaign_id: "campaign-1",
		email: "player@example.test",
		role: "editor",
		status: "pending",
		invited_by: "gm",
		created_at: "2026-12-03T10:00:00Z",
		campaign: { name: "Avernus" },
	};

	return {
		row,
		current: null as typeof row | null,
		broadcast: () => {},
		connection: (_status: string, _error?: Error) => {},
		removeChannel: vi.fn(),
		channel: vi.fn(),
	};
});

vi.mock("@/lib/supabase", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/lib/supabase")>();
	const channel = {
		on: (_type: string, _filter: unknown, callback: () => void) => {
			adapter.broadcast = callback;
			return channel;
		},
		subscribe: (callback: (status: string, error?: Error) => void) => {
			adapter.connection = callback;
			callback("SUBSCRIBED");
			return channel;
		},
	};
	adapter.channel.mockReturnValue(channel);

	return {
		...actual,
		getSupabase: () => ({
			realtime: { setAuth: async () => {} },
			channel: adapter.channel,
			removeChannel: adapter.removeChannel,
			auth: {
				getUser: async () => ({
					data: { user: { id: "player", email: "player@example.test" } },
				}),
			},
			from: () => {
				const query = {
					select: () => query,
					ilike: () => query,
					eq: () => query,
					order: async () => ({
						data: adapter.current ? [adapter.current] : [],
						error: null,
					}),
				};
				return query;
			},
		}),
	};
});

function View() {
	useInviteRealtime("player");
	return <NotificationsPopover />;
}

afterEach(() => {
	cleanup();
	vi.clearAllMocks();
	vi.useRealTimers();
	adapter.current = null;
	useRPGStore.getState().resetCampaigns();
});

it("recebe convites no sino em tempo real mesmo sem campanha, e reconcilia após reconexão", async () => {
	expect(useRPGStore.getState().activeCampaignId).toBeNull();
	const { unmount } = render(
		<ToastProvider>
			<View />
		</ToastProvider>,
	);
	await waitFor(() =>
		expect(adapter.channel).toHaveBeenCalledWith("invites:user:player", {
			config: { private: true },
		}),
	);

	fireEvent.click(screen.getByRole("button", { name: "Abrir notificações" }));
	expect(
		await screen.findByText("Você não tem novas notificações"),
	).toBeTruthy();

	await act(async () => {
		adapter.current = adapter.row;
		adapter.broadcast();
	});
	expect(
		await screen.findByRole("button", { name: /1 convite pendente/ }),
	).toBeTruthy();
	expect(screen.getByRole("button", { name: "Aceitar convite" })).toBeTruthy();
	expect(screen.getByRole("button", { name: "Recusar" })).toBeTruthy();
	expect(useRPGStore.getState().notifications).toHaveLength(0);

	await act(async () => adapter.broadcast());
	expect(useRPGStore.getState().pendingInvites).toHaveLength(1);

	await act(async () => {
		adapter.current = null;
		adapter.connection("SUBSCRIBED");
	});
	expect(
		await screen.findByText("Você não tem novas notificações"),
	).toBeTruthy();
	unmount();
	expect(adapter.removeChannel).toHaveBeenCalled();
});

async function startListening() {
	const client = getSupabase();
	if (!client) throw new Error("Cliente local indisponível");
	const refresh = vi.fn();
	const stop = subscribeToInviteChanges(client, "player", refresh);
	await Promise.resolve();
	expect(refresh).toHaveBeenCalledWith(false);
	refresh.mockClear();
	return { refresh, stop };
}

it("interrompe só o canal de convites sem permissão e busca novidades na aba visível", async () => {
	vi.useFakeTimers();
	const { refresh, stop } = await startListening();
	const visibility = vi.spyOn(document, "visibilityState", "get");
	try {
		const denied = new Error(
			"Unauthorized: You do not have permissions to read from this Channel topic: invites:user:player",
		);
		adapter.connection("CHANNEL_ERROR", denied);
		expect(adapter.removeChannel).toHaveBeenCalledWith(
			adapter.channel.mock.results[0].value,
		);
		expect(refresh).toHaveBeenCalledWith(false);
		refresh.mockClear();
		adapter.broadcast();
		adapter.connection("SUBSCRIBED");
		adapter.connection("CHANNEL_ERROR", denied);
		expect(refresh).not.toHaveBeenCalled();
		visibility.mockReturnValue("hidden");
		vi.advanceTimersByTime(60_000);
		expect(refresh).not.toHaveBeenCalled();
		visibility.mockReturnValue("visible");
		fireEvent(document, new Event("visibilitychange"));
		expect(refresh).toHaveBeenCalledWith(false);
		refresh.mockClear();
		vi.advanceTimersByTime(60_000);
		expect(refresh.mock.calls).toEqual([[true]]);
	} finally {
		visibility.mockRestore();
		stop();
	}
	expect(adapter.removeChannel).toHaveBeenCalledTimes(1);
	expect(vi.getTimerCount()).toBe(0);
});

it("preserva a reconexão normal do canal após uma falha temporária", async () => {
	vi.useFakeTimers();
	const { refresh, stop } = await startListening();
	try {
		adapter.connection("CHANNEL_ERROR", new Error("socket closed"));
		adapter.connection("TIMED_OUT");
		adapter.connection("SUBSCRIBED");
		adapter.broadcast();
		vi.advanceTimersByTime(120_000);
		expect(refresh.mock.calls).toEqual([[false], [true]]);
		expect(adapter.removeChannel).not.toHaveBeenCalled();
	} finally {
		stop();
	}
	expect(adapter.removeChannel).toHaveBeenCalledTimes(1);
});
