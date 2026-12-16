import { beforeEach, expect, it, vi } from "vitest";
import { createDiscoveryNotices } from "./discovery-notice";
import type {
	DiscoveryActivity,
	PlayerDiscovery,
	SceneDiscoveryRow,
} from "./discovery-sync";

const toast = vi.hoisted(() => vi.fn());
vi.mock("@/components/ui/toast", () => ({ showToast: toast }));
beforeEach(() => toast.mockClear());

const attempt = (over: Partial<DiscoveryActivity[number]> = {}) =>
	({
		discovery_id: "tessa",
		user_id: "odila",
		actor_name: "Odila",
		attempted_at: "2026-12-16T20:00:00Z",
		found: true,
		triggered_body: null,
		trap_damage: null,
		trap_damage_applied: false,
		reward_claimed: false,
		total: 1,
		...over,
	}) as DiscoveryActivity[number];
const clue = {
	id: "tessa",
	label: "Falar com Tessa",
	kind: "letter",
	difficulty: 1,
	title: "O recado",
	shared_letter: null,
} as SceneDiscoveryRow;

it("avisa o mestre só do que aconteceu depois de abrir a mesa", () => {
	const notices = createDiscoveryNotices();
	notices.attempts("cais", [attempt()], [clue]);
	expect(toast).not.toHaveBeenCalled();
	notices.attempts(
		"cais",
		[attempt({ user_id: "bento", actor_name: "Bento" }), attempt()],
		[clue],
	);
	expect(toast).toHaveBeenCalledExactlyOnceWith(
		"info",
		expect.objectContaining({
			title: "Bento · Falar com Tessa",
			description: "Conversa aberta · Sem teste",
		}),
	);
	// Outra cena começa do zero.
	notices.attempts("torre", [attempt({ discovery_id: "abel" })], []);
	expect(toast).toHaveBeenCalledOnce();
});

it("avisa a mesa da carta mostrada, menos quem a mostrou", () => {
	const card = { title: "O recado", body: "Há outra luz." };
	const shared = {
		id: "tessa",
		label: "O recado",
		skill: "",
		hint: "",
		position: null,
		total: null,
		card,
		shareStatus: "shared",
		sharedBy: "Odila",
	} satisfies PlayerDiscovery;
	const read = vi.fn();
	const author = createDiscoveryNotices();
	author.playerShares("cais", [], null, read);
	author.playerShares("cais", [shared], "tessa", read);
	expect(toast).not.toHaveBeenCalled();
	const friend = createDiscoveryNotices();
	friend.playerShares("cais", [], null, read);
	friend.playerShares("cais", [shared], null, read);
	expect(toast.mock.calls[0][1].title).toBe("Odila mostrou uma carta");
	toast.mock.calls[0][1].action.onClick();
	expect(read).toHaveBeenCalledWith(shared);
});
