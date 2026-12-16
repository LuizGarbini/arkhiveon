import { afterEach, describe, expect, it } from "vitest";
import { createDungeonDraft } from "./studio-dungeon";
import {
	forgetRemovedFurnishings,
	isGeneratedFurnishing,
	removeStudioItem,
} from "./studio-furnishing-slots";
import type { StudioGeneratorOptions } from "./studio-generator-options";
import { markLegacyEdits } from "./studio-legacy-edits";
import { auditStudioMap } from "./studio-map-audit";
import {
	isStudioRoomFloor,
	resizeStudioMap,
	type StudioMap,
	tileAt,
} from "./studio-model";
import {
	detectRoomFurnishing,
	findStudioSpace,
	keepStudioFurnishing,
	nextStudioRoomVariation,
	ROOM_FURNISHINGS,
	type RoomFurnishing,
	rearrangeStudioRoom,
	studioRoomFurnishings,
	withoutStudioRoomFurnishing,
} from "./studio-room-furnishing";
import { isThemedFurnishing, themedSlots } from "./studio-themed-furnishing";

type Room = NonNullable<ReturnType<typeof findStudioSpace>>;
// Testes longos e seguidos não deixariam o Vitest responder a tempo.
afterEach(() => new Promise((resolve) => setTimeout(resolve)));

const seeds = Array.from(
	{ length: 20 },
	(_, index) => Math.imul(index + 1, 0x2545f491) >>> 0,
);
const themes = ["temple", "cavern", "volcano"] as const;
const draft = (
	theme: (typeof themes)[number],
	seed: number,
	options?: StudioGeneratorOptions,
) =>
	createDungeonDraft(
		theme,
		8,
		seed,
		undefined,
		undefined,
		undefined,
		undefined,
		undefined,
		undefined,
		undefined,
		options,
	);

/** Toda sala ou câmara do mapa, achada como a pessoa acharia: tocando nela. */
function roomsOf(map: StudioMap) {
	const rooms: Room[] = [];
	for (const key of Object.keys(map.tiles)) {
		if (!isStudioRoomFloor(map.tiles[key])) continue;
		if (rooms.some((room) => room.inside.has(key))) continue;
		const [col, row] = key.split(",").map(Number);
		const room = findStudioSpace(map, { col, row });
		if (room?.inside.has(key)) rooms.push(room);
	}
	return rooms;
}

function rearrange(map: StudioMap, room: Room, theme: RoomFurnishing) {
	const variation = nextStudioRoomVariation(map, room, { theme });
	return variation && rearrangeStudioRoom(map, room, { theme, variation });
}

const inside = (map: StudioMap, room: Room) =>
	map.props.filter(({ point }) => {
		const { col, row } = tileAt(point, map);
		return room.inside.has(`${col},${row}`);
	});
const count = (map: StudioMap, room: Room, asset: string) =>
	inside(map, room).filter((prop) => prop.asset === asset).length;

/** Quantas peças do tipo a sala normal comporta, quando o número é fixo. */
function slotCount(theme: RoomFurnishing, asset: string) {
	if (!isThemedFurnishing(theme)) return undefined;
	// A nave repete os bancos conforme o tamanho.
	if (theme === "templeNave") return undefined;
	return themedSlots(theme).filter(
		(slot) => slot.asset === asset && (slot.from ?? 0) < 2,
	).length;
}

describe.each(themes)("rearrumar: %s", (theme) => {
	it.each([
		["código antigo", undefined],
		["código novo", { density: "normal" }],
	] as const)(
		"troca só a sala tocada, %s",
		(_, options) => {
			const setting = { temple: "temple", cavern: "cave", volcano: "forge" }[
				theme
			];
			for (const seed of seeds) {
				const map = draft(theme, seed, options);
				const rooms = roomsOf(map);
				// Sem nomes, dois salões antigos muito abertos contam como um.
				expect(rooms.length, `${seed}`).toBeGreaterThanOrEqual(
					options || theme === "temple" ? 8 : 6,
				);
				for (const room of rooms) {
					const context = `semente ${seed}, sala em ${room.left},${room.top}`;
					const { theme: purpose, generated } = detectRoomFurnishing(map, room);
					expect(generated, context).toBe(true);
					if (!purpose) throw Error(`${context}: sem função`);
					expect(
						[setting, undefined].includes(ROOM_FURNISHINGS[purpose].setting),
						context,
					).toBe(true);
					const next = rearrange(map, room, purpose);
					if (!next) throw Error(`${context}: sem outra arrumação`);
					const { generated: old } = studioRoomFurnishings(map, room);
					const gone = new Set<unknown>([...old.props, ...old.effects]);
					const { props, effects, ...rest } = next;
					const { props: oldProps, effects: oldEffects, ...oldRest } = map;
					expect(rest, context).toEqual(oldRest);
					expect(props.filter((item) => oldProps.includes(item))).toEqual(
						oldProps.filter((item) => !gone.has(item)),
					);
					expect(effects.filter((item) => oldEffects.includes(item))).toEqual(
						oldEffects.filter((item) => !gone.has(item)),
					);
					const added = props.filter((item) => !oldProps.includes(item));
					expect(added.length, context).toBeGreaterThan(0);
					for (const { point } of added) {
						const { col, row } = tileAt(point, next);
						expect(room.inside.has(`${col},${row}`), context).toBe(true);
					}
					// No mapa antigo, outra sala pode estar com a porta presa.
					expect(
						auditStudioMap(next).problems.filter(
							(problem) => options || !/alcance|sobre|soleira/.test(problem),
						),
						context,
					).toEqual([]);
					expect(
						rearrange(JSON.parse(JSON.stringify(map)), room, purpose),
					).toEqual(next);
				}
			}
		},
		120_000,
	);

	it("rearrumar cada sala de um mapa antigo conserta os caminhos presos", () => {
		for (const seed of seeds) {
			const map = draft(theme, seed);
			const fixed = roomsOf(map).reduce((current, room) => {
				const { theme: purpose } = detectRoomFurnishing(current, room);
				return (
					(purpose && rearrange(current, room, purpose)) ||
					withoutStudioRoomFurnishing(current, room)
				);
			}, map);
			expect(auditStudioMap(fixed).problems, `${seed}`).toEqual([]);
		}
	}, 120_000);

	it("não repõe o que foi apagado e mantém o que foi ajustado", () => {
		let checked = 0;
		for (const seed of seeds)
			for (const options of [undefined, { density: "normal" }] as const) {
				const map = draft(theme, seed, options);
				for (const room of roomsOf(map)) {
					const { theme: purpose } = detectRoomFurnishing(map, room);
					const pieces = inside(map, room).filter(({ id }) =>
						isGeneratedFurnishing(id),
					);
					const first = pieces[checked % Math.max(1, pieces.length)];
					const second = pieces.find(({ asset }) => asset !== first.asset);
					if (!purpose || !second) continue;
					checked++;
					const turned = keepStudioFurnishing({
						...second,
						angle: second.angle + 15,
					});
					expect(turned.preserveFurnishing).toBe(true);
					const edited = removeStudioItem(
						{
							...map,
							props: map.props.map((prop) => (prop === second ? turned : prop)),
						},
						first.id,
					);
					for (let variation = 1; variation <= 2; variation++) {
						const context = `${seed} ${purpose} sem ${first.asset}, ${variation}`;
						const next = rearrangeStudioRoom(edited, room, {
							theme: purpose,
							variation,
						});
						expect(next.props, context).toContain(turned);
						expect(next.removedFurnishings).toBe(edited.removedFurnishings);
						const slots = slotCount(purpose, first.asset);
						// Câmaras grandes repetem as pedras.
						if (slots !== undefined && room.cells.length < 120)
							expect(count(next, room, first.asset), context).toBeLessThan(
								Math.max(1, slots),
							);
						expect(
							next.props.some(
								({ id, asset }) => id === first.id && asset === first.asset,
							),
							context,
						).toBe(false);
					}
				}
			}
		expect(checked).toBeGreaterThan(200);
	}, 120_000);
});

it("esquece as remoções de uma sala sem mexer nas das outras", () => {
	const map = draft("temple", 37, { density: "normal" });
	const [one, other] = roomsOf(map);
	let edited = map;
	for (const room of [one, other])
		edited = removeStudioItem(edited, inside(map, room)[0].id);
	expect(edited.removedFurnishings).toHaveLength(2);
	const restored = forgetRemovedFurnishings(edited, one);
	expect(restored.removedFurnishings).toEqual([edited.removedFurnishings?.[1]]);
	expect(
		forgetRemovedFurnishings(restored, other).removedFurnishings,
	).toBeUndefined();
});

it("lembra das remoções depois de aumentar o mapa para a esquerda e para cima", () => {
	const map = draft("cavern", 37, { density: "normal" });
	const [room] = roomsOf(map);
	const { theme } = detectRoomFurnishing(map, room);
	const prop = inside(map, room)[0];
	const grown = resizeStudioMap(
		removeStudioItem(map, prop.id),
		map.width + 5,
		map.height + 4,
		{ col: 5, row: 4 },
	);
	if (!grown || !theme) throw Error("Mapa não cresceu");
	const [cell] = room.cells;
	const moved = findStudioSpace(grown, {
		col: cell.col + 5,
		row: cell.row + 4,
	});
	if (!moved) throw Error("Câmara sumiu");
	const full = rearrange(
		{ ...grown, removedFurnishings: undefined },
		moved,
		theme,
	);
	const next = rearrange(grown, moved, theme);
	if (!full || !next) throw Error("Sem arrumação");
	expect(count(next, moved, prop.asset)).toBeLessThan(
		count(full, moved, prop.asset),
	);
});

it("não anota a peça da pessoa nem a que já tinha saído da sala de origem", () => {
	const map = draft("temple", 37, { density: "normal" });
	const [one, other] = roomsOf(map);
	const prop = inside(map, one)[0];
	const { col, row } = other.cells[0];
	const away = keepStudioFurnishing({
		...prop,
		point: { x: (col + 0.5) / map.width, y: (row + 0.5) / map.height },
	});
	const mine = { ...prop, id: crypto.randomUUID() };
	const edited = {
		...map,
		props: [...map.props.map((item) => (item === prop ? away : item)), mine],
	};
	expect(
		removeStudioItem(removeStudioItem(edited, away.id), mine.id)
			.removedFurnishings,
	).toBeUndefined();
});

it("reconhece na planta antiga a peça que a pessoa moveu antes desta versão", () => {
	for (const theme of themes) {
		const map = draft(theme, 731);
		expect(markLegacyEdits(map)).toBe(map);
		const [, moved] = map.props;
		const edited = {
			...map,
			props: map.props.map((prop) =>
				prop === moved ? { ...prop, angle: prop.angle + 90 } : prop,
			),
		};
		const marked = markLegacyEdits(edited);
		expect(
			marked.props.filter(({ preserveFurnishing }) => preserveFurnishing),
		).toHaveLength(1);
		expect(marked.props[1].preserveFurnishing).toBe(true);
	}
});

it("um túnel da gruta não é sala, e a câmara não depende de onde se toca", () => {
	for (const seed of seeds.slice(0, 5)) {
		const map = draft("cavern", seed);
		const rooms = roomsOf(map);
		const tunnel = Object.keys(map.tiles).find(
			(key) =>
				map.tiles[key] === "floor" &&
				!rooms.some(({ inside }) => inside.has(key)),
		);
		if (!tunnel) throw Error("Gruta sem túnel");
		const [col, row] = tunnel.split(",").map(Number);
		expect(findStudioSpace(map, { col, row })).toBeNull();
		for (const room of rooms)
			expect(findStudioSpace(map, room.cells.at(-1) ?? room.cells[0])).toEqual(
				room,
			);
	}
});
