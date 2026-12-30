// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const access = vi.hoisted(() => ({ fetch: vi.fn() }));

vi.mock("@/lib/vtt/vtt-v2-access", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/vtt/vtt-v2-access")>()),
	fetchVttV2Access: access.fetch,
}));

import { StudioAccessGate, studioGateCampaign } from "./studio-access-gate";

beforeEach(() => access.fetch.mockReset());
afterEach(cleanup);

it("lê a campanha do endereço", () => {
	expect(studioGateCampaign("?campanha=camp&abrir=aventuras")).toBe("camp");
	expect(studioGateCampaign("?demonstracao")).toBeNull();
	expect(studioGateCampaign("?campanha=")).toBeNull();
	expect(studioGateCampaign("")).toBeNull();
});

it("a demonstração e o editor solto abrem sem consultar a liberação", () => {
	const onDenied = vi.fn();
	render(
		<StudioAccessGate search="?demonstracao" onDenied={onDenied}>
			<p>Mesa V2</p>
		</StudioAccessGate>,
	);
	expect(screen.getByText("Mesa V2")).toBeTruthy();
	expect(access.fetch).not.toHaveBeenCalled();
	expect(onDenied).not.toHaveBeenCalled();
});

it("com a liberação, abre a Mesa V2 da campanha", async () => {
	access.fetch.mockResolvedValue(true);
	const onDenied = vi.fn();
	render(
		<StudioAccessGate search="?campanha=camp" onDenied={onDenied}>
			<p>Mesa V2</p>
		</StudioAccessGate>,
	);
	// Enquanto verifica, nada da V2 aparece.
	expect(screen.queryByText("Mesa V2")).toBeNull();
	expect(await screen.findByText("Mesa V2")).toBeTruthy();
	expect(access.fetch).toHaveBeenCalledWith("camp");
	expect(onDenied).not.toHaveBeenCalled();
});

it("sem a liberação, o link direto volta para a mesa V1", async () => {
	access.fetch.mockResolvedValue(false);
	const onDenied = vi.fn();
	render(
		<StudioAccessGate
			search="?campanha=camp&abrir=aventuras"
			onDenied={onDenied}
		>
			<p>Mesa V2</p>
		</StudioAccessGate>,
	);
	await waitFor(() =>
		expect(onDenied).toHaveBeenCalledWith("/campaigns/camp/vtt"),
	);
	expect(screen.queryByText("Mesa V2")).toBeNull();
	expect(
		screen.getByRole("link", { name: "Ir para a mesa" }).getAttribute("href"),
	).toBe("/campaigns/camp/vtt");
});
