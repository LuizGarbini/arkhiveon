// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useTableConnection } from "@/lib/vtt/table-connection";
import type { VTTPresenceUser } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { VTTConnectionNotice } from "./vtt-connection-notice";

const person = (userId: string, isGM = false) =>
	({ userId, isGM, onlineAt: 1 }) as VTTPresenceUser;
const online = (...users: VTTPresenceUser[]) =>
	act(() => useVTTStore.setState({ onlineUsers: users }));
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const table = (reconnecting = false) => (
	<VTTConnectionNotice
		reconnecting={reconnecting}
		selfId="odila"
		isGM={false}
	/>
);

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
	vi.useRealTimers();
	useVTTStore.setState({ onlineUsers: [] });
});

it("queda, movimento desfeito e volta", () => {
	const net = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
	const view = render(table());
	expect(screen.getByRole("alert").textContent).toMatch(/não vê o que você/);
	act(() => useTableConnection.getState().markMoveUndone());
	net.mockReturnValue(true);
	act(() => {
		window.dispatchEvent(new Event("online"));
	});
	view.rerender(table(true));
	wait(1000);
	expect(screen.getByRole("alert")).toBeTruthy();
	view.rerender(table(false));
	wait(1000);
	expect(screen.getByRole("status").textContent).toMatch(/foi desfeito/);
	wait(8000);
	expect(screen.queryByRole("status")).toBeNull();
});

it("avisa quando o mestre sai, não quando ele só recarrega", () => {
	render(table());
	wait(20_000);
	// Mesa que ainda espera o mestre chegar não tem o que avisar.
	expect(screen.queryByRole("status")).toBeNull();
	online(person("odila"), person("mestra", true));
	online(person("odila"));
	wait(5000);
	online(person("odila"), person("mestra", true));
	wait(20_000);
	expect(screen.queryByRole("status")).toBeNull();
	online(person("odila"));
	wait(11_000);
	expect(screen.getByRole("status").textContent).toMatch(/O mestre saiu/);
	online(person("odila"), person("mestra", true));
	expect(screen.queryByRole("status")).toBeNull();
});
