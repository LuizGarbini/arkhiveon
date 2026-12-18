// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { parseSpotifyJamLink } from "@/lib/vtt/spotify-jam";
import { VTTSpotifyJam } from "./vtt-spotify-jam";

const storage = vi.hoisted(() => ({ read: vi.fn(), save: vi.fn() }));
vi.mock("@/lib/vtt/spotify-jam", async (original) => ({
	...(await original<typeof import("@/lib/vtt/spotify-jam")>()),
	readCampaignSpotifyJam: storage.read,
	saveCampaignSpotifyJam: storage.save,
}));

beforeEach(() => vi.resetAllMocks());
afterEach(() => {
	cleanup();
	vi.useRealTimers();
	vi.restoreAllMocks();
});

it("aceita convites curtos e diretos e descarta destinos que não são do Spotify", () => {
	const short = "https://spotify.link/Abc321";
	const direct = "https://open.spotify.com/intl-pt/socialsession/invite?si=123";
	expect(parseSpotifyJamLink(`  ${short}  `)).toBe(short);
	expect(parseSpotifyJamLink(direct)).toBe(direct);
	for (const invalid of [
		"https://spotify.link.evil.example/Abc321",
		"https://spotify.link@evil.example/Abc321",
		"https://unknown-user@spotify.link/Abc321",
		"http://spotify.link/Abc321",
		"https://open.spotify.com/playlist/12345",
		"javascript:alert(1)",
	])
		expect(parseSpotifyJamLink(invalid)).toBeNull();
});

it("mostra somente o convite da campanha pedida para um jogador", async () => {
	storage.read.mockResolvedValue("https://spotify.link/vid");
	render(<VTTSpotifyJam campaignId="campanha-b" canEdit={false} />);
	const link = await screen.findByRole("link", {
		name: "Participar no Spotify",
	});
	expect(link.getAttribute("href")).toBe("https://spotify.link/vid");
	expect(link.getAttribute("rel")).toBe("noopener noreferrer");
	expect(screen.queryByRole("button", { name: /convite/i })).toBeNull();
	expect(storage.read).toHaveBeenCalledExactlyOnceWith(
		"campanha-b",
		expect.any(AbortSignal),
	);
});

it("o mestre compartilha e retira o convite na mesma campanha", async () => {
	storage.read.mockResolvedValue(null);
	storage.save
		.mockResolvedValueOnce("https://spotify.link/teste")
		.mockResolvedValueOnce(null);
	render(<VTTSpotifyJam campaignId="campanha-a" canEdit />);
	fireEvent.click(
		await screen.findByRole("button", { name: "Adicionar convite" }),
	);
	fireEvent.change(screen.getByLabelText("Link da Jam"), {
		target: { value: "https://example.com/jam" },
	});
	fireEvent.click(screen.getByRole("button", { name: "Compartilhar" }));
	expect(screen.getByRole("alert").textContent).toContain(
		"link de convite do Spotify",
	);
	expect(storage.save).not.toHaveBeenCalled();
	fireEvent.change(screen.getByLabelText("Link da Jam"), {
		target: { value: "https://spotify.link/teste" },
	});
	fireEvent.click(screen.getByRole("button", { name: "Compartilhar" }));
	expect(
		await screen.findByRole("link", { name: "Participar no Spotify" }),
	).toBeTruthy();
	expect(storage.save).toHaveBeenNthCalledWith(
		1,
		"campanha-a",
		"https://spotify.link/teste",
	);
	fireEvent.click(screen.getByRole("button", { name: "Retirar convite" }));
	expect(
		await screen.findByText("Ainda não há convite nesta campanha."),
	).toBeTruthy();
	expect(storage.save).toHaveBeenNthCalledWith(2, "campanha-a", null);
});

it("recebe e retira o convite sem recarregar, pausando as leituras quando a aba fica oculta", async () => {
	vi.useFakeTimers();
	const visibility = vi
		.spyOn(document, "visibilityState", "get")
		.mockReturnValue("visible");
	storage.read
		.mockResolvedValueOnce(null)
		.mockResolvedValueOnce("https://spotify.link/novo")
		.mockResolvedValueOnce(null);
	const view = render(<VTTSpotifyJam campaignId="mesa" canEdit={false} />);
	await act(async () => {});
	expect(screen.getByText("Ainda não há convite nesta campanha.")).toBeTruthy();

	visibility.mockReturnValue("hidden");
	await act(() => vi.advanceTimersByTimeAsync(20_000));
	expect(storage.read).toHaveBeenCalledTimes(1);
	visibility.mockReturnValue("visible");
	await act(async () => {
		fireEvent(document, new Event("visibilitychange"));
	});
	expect(
		screen
			.getByRole("link", { name: "Participar no Spotify" })
			.getAttribute("href"),
	).toBe("https://spotify.link/novo");

	await act(() => vi.advanceTimersByTimeAsync(10_000));
	expect(
		screen.queryByRole("link", { name: "Participar no Spotify" }),
	).toBeNull();
	expect(storage.read).toHaveBeenCalledTimes(3);

	view.unmount();
	await vi.advanceTimersByTimeAsync(10_000);
	expect(storage.read).toHaveBeenCalledTimes(3);
});

it("descarta uma leitura anterior que chega após a troca de convite", async () => {
	vi.useFakeTimers();
	vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
	const previous = "https://spotify.link/antigo";
	const next = "https://spotify.link/novo";
	let resolveRead: (link: string) => void = () => {};
	storage.read.mockResolvedValueOnce(previous).mockImplementationOnce(
		() =>
			new Promise<string>((resolve) => {
				resolveRead = resolve;
			}),
	);
	storage.save.mockResolvedValueOnce(next);
	render(<VTTSpotifyJam campaignId="mesa" canEdit />);
	await act(async () => {});
	await act(() => vi.advanceTimersByTimeAsync(10_000));
	const signal = storage.read.mock.calls[1][1] as AbortSignal;

	fireEvent.click(screen.getByRole("button", { name: "Trocar convite" }));
	fireEvent.change(screen.getByLabelText("Link da Jam"), {
		target: { value: next },
	});
	await act(async () => {
		fireEvent.click(screen.getByRole("button", { name: "Compartilhar" }));
	});
	expect(signal.aborted).toBe(true);
	await act(async () => resolveRead(previous));
	expect(
		screen
			.getByRole("link", { name: "Participar no Spotify" })
			.getAttribute("href"),
	).toBe(next);
});
