import { afterEach, expect, it, vi } from "vitest";
import { type CampaignLetter, watchCampaignLetters } from "./campaign-letters";

const client = vi.hoisted(() => ({
	channel: vi.fn(),
	removeChannel: vi.fn(),
	rpc: vi.fn(),
}));
vi.mock("@/lib/supabase", () => ({ getSupabase: () => client }));
afterEach(() => vi.clearAllMocks());

const letter = (id: string): CampaignLetter => ({
	id,
	title: id,
	body: "A vigília.",
	entity_links: [],
	shared_at: null,
});
type Result = { data: CampaignLetter[]; error?: unknown };

function setup() {
	const requests: { signal: AbortSignal; resolve: (result: Result) => void }[] =
		[];
	const range = vi.fn().mockReturnThis();
	client.rpc.mockImplementation(() => ({
		order: vi.fn().mockReturnThis(),
		range,
		abortSignal: (signal: AbortSignal) =>
			new Promise<Result>((resolve) => requests.push({ signal, resolve })),
	}));
	const channel = {
		on: vi.fn().mockReturnThis(),
		subscribe: vi.fn().mockReturnThis(),
	};
	client.channel.mockReturnValue(channel);
	const receive = vi.fn();
	const stop = watchCampaignLetters("mesa", receive);
	const status = channel.subscribe.mock.calls[0][0] as (status: string) => void;
	const refresh = channel.on.mock.calls[0][2] as () => void;
	return { receive, requests, status, refresh, stop, range, channel };
}

it("cobre a janela de entrada, a reconexão e a corrida entre leituras e remoções", async () => {
	const { receive, requests, status, refresh, stop, channel } = setup();
	expect(channel.on).toHaveBeenCalledWith(
		"postgres_changes",
		expect.objectContaining({
			table: "vtt_campaign_letter_revisions",
			filter: "campaign_id=eq.mesa",
		}),
		expect.any(Function),
	);
	expect(client.rpc).toHaveBeenCalledWith("vtt_campaign_letters", {
		p_campaign_id: "mesa",
	});
	status("SUBSCRIBED");
	expect(requests[0].signal.aborted).toBe(true);
	requests[1].resolve({ data: [letter("atual")] });
	await vi.waitFor(() =>
		expect(receive).toHaveBeenCalledWith([letter("atual")]),
	);
	refresh();
	status("CHANNEL_ERROR");
	status("SUBSCRIBED");
	expect(requests[2].signal.aborted).toBe(true);
	requests[3].resolve({ data: [] });
	await vi.waitFor(() => expect(receive).toHaveBeenLastCalledWith([]));
	refresh();
	stop?.();
	status("SUBSCRIBED");
	expect(requests.length).toBe(5);
	for (const index of [0, 2, 4]) {
		expect(requests[index].signal.aborted).toBe(true);
		requests[index].resolve({ data: [letter("apagada")] });
	}
	await new Promise((resolve) => setTimeout(resolve, 0));
	expect(receive).toHaveBeenCalledTimes(2);
	expect(client.removeChannel).toHaveBeenCalledWith(channel);
});

it("preserva todas as páginas, sem duplicar uma carta na virada da página", async () => {
	const { receive, requests, range, stop } = setup();
	const first = Array.from({ length: 50 }, (_, i) => letter(String(i)));
	requests[0].resolve({ data: first });
	await vi.waitFor(() => expect(range).toHaveBeenCalledWith(50, 99));
	const last = letter("50");
	requests[1].resolve({ data: [first[49], last] });
	await vi.waitFor(() =>
		expect(receive).toHaveBeenCalledWith([...first, last]),
	);
	stop?.();
});

it("uma falha na leitura invalida a carta aberta e não representa uma lista vazia", async () => {
	const { receive, requests, refresh, stop } = setup();
	requests[0].resolve({ data: [letter("a")] });
	await vi.waitFor(() => expect(receive).toHaveBeenCalledWith([letter("a")]));
	refresh();
	requests[1].resolve({ data: [], error: new Error("Sem conexão") });
	await vi.waitFor(() => expect(receive).toHaveBeenLastCalledWith(null));
	stop?.();
});
