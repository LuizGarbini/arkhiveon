// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
afterEach(cleanup);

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
