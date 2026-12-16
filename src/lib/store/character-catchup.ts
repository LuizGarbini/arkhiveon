import { loadRemoteCharacters } from "../remote-store";
import { postgresCatchup } from "../vtt/postgres-catchup";
import { characterDefaults } from "./character-slice";
import { pendingSaveCount } from "./pending-saves";
import type { Character, RPGState } from "./types";

const RETRY_MS = 2000;
const MAX_TRIES = 15;

/** A leitura vale, menos onde a tela mudou enquanto ela viajava. */
export function mergeReread(
	before: readonly Character[],
	now: readonly Character[],
	read: readonly Character[],
): Character[] {
	const known = new Map(before.map((item) => [item.id, item]));
	const current = new Map(now.map((item) => [item.id, item]));
	const merged = read.flatMap((fresh) => {
		const local = current.get(fresh.id);
		// Apagada aqui durante a leitura.
		if (!local) return known.has(fresh.id) ? [] : [fresh];
		return [local === known.get(fresh.id) ? fresh : local];
	});
	const listed = new Set(read.map(({ id }) => id));
	const created = now.filter(({ id }) => !listed.has(id) && !known.has(id));
	return [...merged, ...created];
}

/**
 * O que muda no banco durante uma queda não é reenviado pelo tempo real. Ao
 * religar, as fichas são relidas: sem isso o PV fica parado no valor antigo.
 */
export function characterCatchup(
	get: () => RPGState,
	set: (patch: Partial<RPGState>) => void,
) {
	let dropped = false;
	let stopped = false;
	let turn = 0;
	let retry: ReturnType<typeof setTimeout> | undefined;

	async function reread(current: number, tries: number) {
		const campaignId = get().activeCampaignId;
		const live = () =>
			!stopped && current === turn && get().activeCampaignId === campaignId;
		if (!campaignId || !live()) return;
		const again = () => {
			if (live() && tries < MAX_TRIES)
				retry = setTimeout(() => void reread(current, tries + 1), RETRY_MS);
		};
		// Um salvamento a caminho ainda não está no banco: espera ele terminar.
		if (pendingSaveCount() > 0) return again();
		const before = get().characters;
		try {
			const read = (await loadRemoteCharacters(campaignId)).map((item) => ({
				...characterDefaults,
				...(item as Partial<Character>),
			})) as Character[];
			if (!live()) return;
			if (pendingSaveCount() > 0) return again();
			set({ characters: mergeReread(before, get().characters, read) });
		} catch {
			again();
		}
	}

	const catchup = postgresCatchup(() => {
		if (!dropped) return;
		clearTimeout(retry);
		turn += 1;
		void reread(turn, 0);
	});
	return {
		system: catchup.system,
		status(status: string) {
			if (status !== "SUBSCRIBED") dropped = true;
			catchup.status(status);
		},
		stop() {
			stopped = true;
			clearTimeout(retry);
			catchup.stop();
		},
	};
}
