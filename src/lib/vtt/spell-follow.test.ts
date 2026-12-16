// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import type { TableFeedEntry } from "./roll-store";
import {
	claimSpellRoll,
	finishFollow,
	openSpellFollow,
	type SpellFollow,
	selectFollowOfBatch,
	spellRollId,
	templateOfCast,
	templatesBefore,
	useSpellFollow,
} from "./spell-follow";
import type { VTTSpellTemplate } from "./template-math";
import { useVTTStore } from "./vtt-store";

const at = (minute: number) =>
	new Date(Date.UTC(2026, 11, 16, 20, minute)).toISOString();
const cast = (id: string, minute: number, over: Partial<SpellFollow> = {}) =>
	({
		id,
		sceneId: "cripta",
		casterTokenId: "lia",
		casterName: "Lia",
		characterId: "ficha-lia",
		targetTokenIds: [],
		plan: {
			name: "Bola de Fogo",
			damage: { formula: "8d6", onSuccess: "half" },
		},
		castAt: at(minute),
		rollsAfter: at(minute),
		batchIds: [],
		olderTemplates: [],
		done: false,
		...over,
	}) satisfies SpellFollow;
const roll = (id: string, minute: number, characterId: string | null = null) =>
	({
		id,
		label: "Bola de Fogo · Dano",
		createdAt: at(minute),
		characterId,
	}) as TableFeedEntry;
const batch = (id: string, minute: number) => ({
	scene_id: "cripta",
	batch_id: id,
	label: "Bola de Fogo",
	created_at: at(minute),
});
const rollOf = (id: string, entries: TableFeedEntry[]) => {
	const { casts } = useSpellFollow.getState();
	const found = casts.find((item) => item.id === id) as SpellFollow;
	return spellRollId({ entries }, { casts }, found, "Bola de Fogo · Dano");
};

beforeEach(() => {
	sessionStorage.clear();
	useSpellFollow.setState({
		userId: "mestra",
		casts: [cast("um", 1), cast("dois", 10)],
	});
});

it("o pedido antigo fica com a magia dele, e não com a nova de mesmo nome", () => {
	const state = useSpellFollow.getState();
	expect(selectFollowOfBatch(batch("a", 2))(state)?.id).toBe("um");
	expect(selectFollowOfBatch(batch("b", 11))(state)?.id).toBe("dois");
	// O vínculo do próprio pedido vale mais que o relógio.
	finishFollow("um", "c");
	expect(
		selectFollowOfBatch(batch("c", 30))(useSpellFollow.getState())?.id,
	).toBe("um");
});

it("o dano da magia nova não entra no pedido antigo, nem o contrário", () => {
	expect(rollOf("um", [roll("novo", 12)])).toBeUndefined();
	expect(rollOf("dois", [roll("novo", 12)])).toBe("novo");
	expect(rollOf("um", [roll("velho", 3), roll("novo", 12)])).toBe("velho");
	// Dano do pedido antigo rolado tarde: continua dele.
	claimSpellRoll("um", "tarde");
	expect(rollOf("um", [roll("tarde", 15)])).toBe("tarde");
	expect(rollOf("dois", [roll("tarde", 15)])).toBeUndefined();
});

it("separa a mesma magia de duas fichas", () => {
	useSpellFollow.setState({
		casts: [
			cast("lia", 1),
			cast("rui", 2, { casterTokenId: "rui", characterId: "ficha-rui" }),
		],
	});
	const entries = [roll("da-lia", 3, "ficha-lia")];
	expect(rollOf("lia", entries)).toBe("da-lia");
	expect(rollOf("rui", entries)).toBeUndefined();
});

it("recarregar devolve a magia que esperava o mestre", () => {
	const now = new Date().toISOString();
	useSpellFollow.setState({ casts: [cast("agora", 1, { castAt: now })] });
	claimSpellRoll("agora", "dado");
	useSpellFollow.setState({ userId: null, casts: [] });
	openSpellFollow("mestra");
	expect(useSpellFollow.getState().casts).toMatchObject([
		{ id: "agora", rollId: "dado", done: false },
	]);
	openSpellFollow("outra-conta");
	expect(useSpellFollow.getState().casts).toEqual([]);
});

it("pedido sem vínculo não toma a magia que já tem o pedido dela", () => {
	finishFollow("dois", "b");
	expect(
		selectFollowOfBatch(batch("outra tela", 12))(useSpellFollow.getState())?.id,
	).toBe("um");
	finishFollow("um", "a");
	expect(
		selectFollowOfBatch(batch("outra tela", 12))(useSpellFollow.getState()),
	).toBeUndefined();
});

it("a magia que ainda espera não usa a área marcada pela seguinte", () => {
	const area = (id: string) =>
		({ id, spellName: "Bola de Fogo" }) as VTTSpellTemplate;
	const first = cast("um", 1);
	const second = cast("dois", 10, { olderTemplates: ["a"] });
	const casts = [first, second];
	const both = [area("a"), area("b")];
	expect(templateOfCast(first, casts, both)?.id).toBe("a");
	expect(templateOfCast(second, casts, both)?.id).toBe("b");
	// Sem área própria, a primeira pede a marcação em vez de ferir outro grupo.
	expect(
		templateOfCast(
			first,
			[first, cast("dois", 10, { olderTemplates: [] })],
			[area("b")],
		),
	).toBeUndefined();
});

it("a área marcada antes de o aviso da magia chegar ainda é dela", () => {
	const area = (id: string, spellName = "Bola de Fogo") =>
		({ id, spellName }) as VTTSpellTemplate;
	const list = [area("antiga"), area("teia", "Teia"), area("nova")];
	const arrive = (...templates: VTTSpellTemplate[]) =>
		useVTTStore.setState({
			remoteTemplates: Object.fromEntries(templates.map((t) => [t.id, t])),
		});
	vi.useFakeTimers();
	openSpellFollow("mestra");
	arrive(list[0], list[1]);
	vi.advanceTimersByTime(60_000);
	arrive(...list);
	vi.advanceTimersByTime(3_000);
	expect(templatesBefore("cripta", "Bola de Fogo", [], list)).toEqual([
		"antiga",
		"teia",
	]);
	// Se outra magia igual ainda esperava a área, ela é dessa outra.
	const waiting = cast("um", 1, { olderTemplates: ["antiga", "teia"] });
	expect(templatesBefore("cripta", "Bola de Fogo", [waiting], list)).toEqual([
		"antiga",
		"teia",
		"nova",
	]);
	vi.useRealTimers();
});
