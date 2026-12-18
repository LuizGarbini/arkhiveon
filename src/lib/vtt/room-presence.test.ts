import { createClient } from "@supabase/supabase-js";
import { expect, it } from "vitest";
import { createPresenceRoster } from "./room-presence";

/** O canal de verdade do supabase-js, com as mensagens do servidor simuladas. */
function realChannel() {
	const channel = createClient("http://127.0.0.1:1", "chave").channel("sala", {
		config: { presence: { key: "bento" } },
	});
	const inner = (
		channel as unknown as {
			channelAdapter: {
				getChannel(): {
					joinPush: { ref: string };
					trigger(event: string, payload: unknown): void;
				};
			};
		}
	).channelAdapter.getChannel();
	inner.joinPush.ref = "1";
	const roster = createPresenceRoster();
	let online: string[] = [];
	channel
		.on("presence", { event: "join" }, (e) => roster.join(e.newPresences))
		.on("presence", { event: "leave" }, (e) => roster.leave(e.leftPresences))
		.on("presence", { event: "sync" }, () => {
			online = Object.keys(roster.sync(channel.presenceState()));
		});
	const metas = (onlineAt: number) => ({
		odila: { metas: [{ phx_ref: `r${onlineAt}`, userId: "odila", onlineAt }] },
	});
	return {
		online: () => online,
		raw: () => Object.keys(channel.presenceState()),
		state: (value: object) => inner.trigger("presence_state", value),
		diff: (joins: object, leaves: object) =>
			inner.trigger("presence_diff", { joins, leaves }),
		metas,
	};
}

it("quem se anunciou de novo e saiu deixa a lista", () => {
	const room = realChannel();
	room.state(room.metas(1));
	room.diff(room.metas(2), room.metas(1));
	expect(room.online()).toEqual(["odila"]);
	room.diff({}, room.metas(2));
	expect(room.online()).toEqual([]);
	// Se isto passar a falhar, a biblioteca foi corrigida e este módulo pode sair.
	expect(room.raw()).toEqual(["odila"]);
});

it("religar o canal não derruba quem continua na sala", () => {
	const room = realChannel();
	room.state(room.metas(1));
	room.diff(room.metas(2), room.metas(1));
	room.state(room.metas(2));
	expect(room.online()).toEqual(["odila"]);
	room.state({});
	expect(room.online()).toEqual([]);
});

it("quem volta aparece de novo", () => {
	const room = realChannel();
	room.state(room.metas(1));
	room.diff({}, room.metas(1));
	expect(room.online()).toEqual([]);
	room.diff(room.metas(3), {});
	expect(room.online()).toEqual(["odila"]);
});
