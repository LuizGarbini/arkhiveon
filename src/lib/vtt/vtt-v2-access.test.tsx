// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("@/lib/supabase", () => ({
	supabase: { rpc },
}));

import {
	fetchVttV2Access,
	resetVttV2AccessCache,
	useVttV2Access,
	vttV1TablePath,
} from "./vtt-v2-access";

const CAMP = "a1b2c3d4-0000-4000-8000-000000000001";
const OTHER = "e5f6a7b8-0000-4000-8000-000000000002";

function Probe({ campaignId }: { campaignId: string | null }) {
	const access = useVttV2Access(campaignId);
	return <output>{String(access)}</output>;
}

describe("acesso à Mesa V2", () => {
	beforeEach(() => {
		rpc.mockReset();
		resetVttV2AccessCache();
	});
	afterEach(cleanup);

	it("pergunta ao banco pela campanha e só aceita true", async () => {
		rpc.mockResolvedValueOnce({ data: true, error: null });
		await expect(fetchVttV2Access(CAMP)).resolves.toBe(true);
		expect(rpc).toHaveBeenCalledWith("can_use_vtt_v2", {
			p_campaign_id: CAMP,
		});

		rpc.mockResolvedValueOnce({ data: "true", error: null });
		await expect(fetchVttV2Access(OTHER)).resolves.toBe(false);
	});

	it("erro, permissão negada ou falha de rede contam como não", async () => {
		rpc.mockResolvedValueOnce({ data: null, error: { code: "42501" } });
		await expect(fetchVttV2Access(CAMP)).resolves.toBe(false);
		rpc.mockRejectedValueOnce(new Error("offline"));
		await expect(fetchVttV2Access(CAMP)).resolves.toBe(false);
	});

	it("guarda só o sim: o não é perguntado de novo", async () => {
		rpc.mockResolvedValueOnce({ data: false, error: null });
		await fetchVttV2Access(CAMP);
		rpc.mockResolvedValueOnce({ data: true, error: null });
		await expect(fetchVttV2Access(CAMP)).resolves.toBe(true);
		await expect(fetchVttV2Access(CAMP)).resolves.toBe(true);
		expect(rpc).toHaveBeenCalledTimes(2);
	});

	it("ID que não é UUID vale só a liberação da pessoa", async () => {
		rpc.mockResolvedValueOnce({ data: false, error: null });
		await fetchVttV2Access("camp");
		expect(rpc).toHaveBeenCalledWith("can_use_vtt_v2", {
			p_campaign_id: null,
		});
	});

	it("o hook começa escondido (null) e depois diz sim ou não", async () => {
		rpc.mockResolvedValueOnce({ data: true, error: null });
		render(<Probe campaignId={CAMP} />);
		expect(screen.getByRole("status").textContent).toBe("null");
		await waitFor(() =>
			expect(screen.getByRole("status").textContent).toBe("true"),
		);
	});

	it("sem campanha o hook é não, sem consultar o banco", () => {
		render(<Probe campaignId={null} />);
		expect(screen.getByRole("status").textContent).toBe("false");
		expect(rpc).not.toHaveBeenCalled();
	});

	it("monta o caminho da mesa V1", () => {
		expect(vttV1TablePath(CAMP)).toBe(`/campaigns/${CAMP}/vtt`);
	});
});
