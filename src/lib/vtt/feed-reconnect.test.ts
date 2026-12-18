// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { subscribeFeed } from "./feed-sync";
import { watchLiveTableDice } from "./live-table-dice";
import { useRollStore } from "./roll-store";
import { useVTTStore } from "./vtt-store";

const db = vi.hoisted(() => ({
	from: vi.fn(),
	channel: vi.fn(),
	removeChannel: vi.fn(),
	audio: vi.fn(),
}));
vi.mock("@/lib/supabase", () => ({ getSupabase: () => db }));
vi.mock("./audio", () => ({ playDiceAudio: db.audio }));
vi.mock("@/components/ui/toast", () => ({ showToast: vi.fn() }));

const roll = (id: string, secret = false) => ({
	id,
	campaign_id: "camp",
	scene_id: "scene",
	session_id: "session",
	author_id: "author",
	kind: "roll",
	formula: secret ? null : "1d20",
	created_at: new Date().toISOString(),
	is_secret: secret,
});
const applied = new Set<string>();
const faces = (id: string) => ({
	roll_id: id,
	total: 13,
	details: {
		formula: "1d20",
		rolls: [13],
		...(id.startsWith("golpe") && {
			attack_damage: { target_id: "orc", applied: applied.has(id) },
		}),
	},
});

function setup() {
	const rows = [roll("initial")];
	const campaign = vi.fn(async () => ({
		data: { current_feed_session_id: "session" },
	}));
	db.from.mockImplementation((table: string) => {
		let id = "";
		const query = {
			select: () => query,
			eq: (_key: string, value: string) => {
				id = value;
				return query;
			},
			maybeSingle: () =>
				table === "campaigns"
					? campaign()
					: Promise.resolve({ data: faces(id) }),
			order: () =>
				table === "vtt_rolls" ? query : Promise.resolve({ data: [] }),
			range: (start: number, end: number) =>
				Promise.resolve({ data: rows.slice(start, end + 1) }),
			in: (_field: string, ids: string[]) =>
				Promise.resolve({ data: ids.map(faces) }),
		};
		return query;
	});
	const receive = new Map<string, (data: unknown) => void>();
	const channel = {
		on: (type: string, _opts: unknown, fn: (data: unknown) => void) => {
			receive.set(type, fn);
			return channel;
		},
		subscribe: (fn: (data: unknown) => void) => {
			receive.set("status", fn);
			return channel;
		},
	};
	db.channel.mockReturnValue(channel);
	const stop = subscribeFeed("camp");
	const join = () => {
		receive.get("status")?.("SUBSCRIBED");
		receive.get("system")?.({ extension: "postgres_changes", status: "ok" });
	};
	return { stop, rows, campaign, join, receive };
}

afterEach(() => {
	useRollStore.getState().reset();
	vi.clearAllMocks();
	vi.useRealTimers();
});

it("recupera lacunas sem repetir dados nem som e preserva o sigilo e a próxima animação", async () => {
	useVTTStore.setState({ isGM: false });
	const observe = watchLiveTableDice({
		campaignId: "camp",
		sceneId: "scene",
		isGM: false,
	});
	const shown: string[] = [];
	const unwatch = useRollStore.subscribe((state) => {
		shown.push(...observe(state, Date.now()).map((die) => die.id));
	});
	const { stop, rows, join, receive } = setup();
	try {
		await vi.waitFor(() =>
			expect(useRollStore.getState().status).toBe("ready"),
		);
		rows.push(roll("missed"), roll("secret", true));
		join();
		await vi.waitFor(() =>
			expect(useRollStore.getState().results.missed?.details.rolls).toEqual([
				13,
			]),
		);
		expect(useRollStore.getState().results.secret).toBeUndefined();
		receive.get("status")?.("CHANNEL_ERROR");
		rows.push(roll("offline"));
		join();
		await vi.waitFor(() =>
			expect(useRollStore.getState().results.offline?.total).toBe(13),
		);
		expect(db.audio).not.toHaveBeenCalled();
		expect(shown).toEqual([]);
		const event = { eventType: "INSERT", new: roll("live") };
		receive.get("postgres_changes")?.(event);
		receive.get("postgres_changes")?.(event);
		await vi.waitFor(() => expect(shown).toEqual(["live"]));
		expect(db.audio).toHaveBeenCalledTimes(1);
		// Um histórico que ainda não inclui o evento não o apaga nem o repete.
		receive.get("status")?.("CHANNEL_ERROR");
		rows.push(roll("after"));
		join();
		await vi.waitFor(() =>
			expect(useRollStore.getState().results.after?.total).toBe(13),
		);
		expect(useRollStore.getState().results.live?.total).toBe(13);
		expect(shown).toEqual(["live"]);
		expect(db.audio).toHaveBeenCalledTimes(1);
	} finally {
		stop();
		unwatch();
	}
});

it("uma consulta da sessão anterior não reabre o histórico após sair da mesa", async () => {
	vi.useFakeTimers();
	const { stop, campaign } = setup();
	await vi.advanceTimersByTimeAsync(0);
	let finish!: (value: { data: { current_feed_session_id: string } }) => void;
	campaign.mockImplementationOnce(
		() =>
			new Promise((resolve) => {
				finish = resolve;
			}),
	);
	vi.advanceTimersByTime(1500);
	stop();
	const reads = db.from.mock.calls.length;
	finish({ data: { current_feed_session_id: "another" } });
	await vi.advanceTimersByTimeAsync(0);
	expect(db.from).toHaveBeenCalledTimes(reads);
});

it("dano aplicado aparece sobre a peça ao vivo, mas não ao ser recuperado", async () => {
	useVTTStore.setState({
		activeSceneId: "scene",
		tokenOutcomes: [],
		seenTokenOutcomes: [],
	});
	applied.clear();
	const { stop, rows, join, receive } = setup();
	const damage = (id: string) =>
		useRollStore.getState().results[id]?.attackDamage?.applied;
	try {
		await vi.waitFor(() =>
			expect(useRollStore.getState().status).toBe("ready"),
		);
		rows.push(roll("golpe-perdido"), roll("golpe-ao-vivo"));
		join();
		await vi.waitFor(() => expect(damage("golpe-ao-vivo")).toBe(false));

		receive.get("status")?.("CHANNEL_ERROR");
		applied.add("golpe-perdido");
		join();
		await vi.waitFor(() => expect(damage("golpe-perdido")).toBe(true));
		expect(useVTTStore.getState().tokenOutcomes).toEqual([]);

		applied.add("golpe-ao-vivo");
		const event = { eventType: "UPDATE", new: roll("golpe-ao-vivo") };
		receive.get("postgres_changes")?.(event);
		receive.get("postgres_changes")?.(event);
		await vi.waitFor(() =>
			expect(useVTTStore.getState().tokenOutcomes).toMatchObject([
				{ tokenId: "orc", damage: 13 },
			]),
		);
	} finally {
		stop();
	}
});
