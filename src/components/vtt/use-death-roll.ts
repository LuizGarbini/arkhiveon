import { useRef, useState } from "react";
import {
	type DeathRoll,
	type DeathSaves,
	rollDeathSave,
} from "@/lib/vtt/death-save";
import { afterRoll } from "@/lib/vtt/roll-reveal";

export type DeathRollView = {
	rolling: boolean;
	/** Marcas a mostrar: esperam o dado parar antes de mudar. */
	shown: DeathSaves;
	last: (Pick<DeathRoll, "natural" | "text"> & { turn: string }) | null;
	error: string | null;
	roll: (turn: string) => void;
};

/** Um d20 por toque, com a marcação na ficha. Serve ao cartão da mesa e à ficha. */
export function useDeathRoll({
	campaignId,
	sceneId,
	characterId,
	saves,
	mark,
	revive,
}: {
	campaignId: string | null;
	sceneId: string | null;
	characterId: string | null;
	saves: DeathSaves;
	mark: (saves: DeathSaves) => Promise<boolean>;
	revive: () => Promise<boolean>;
}): DeathRollView {
	const pending = useRef(false);
	const [held, setHeld] = useState<DeathSaves | null>(null);
	const [last, setLast] = useState<DeathRollView["last"]>(null);
	const [error, setError] = useState<string | null>(null);
	async function roll(turn: string) {
		if (pending.current || !campaignId || !sceneId) return;
		pending.current = true;
		setHeld(saves);
		setError(null);
		const done = () => {
			pending.current = false;
			setHeld(null);
		};
		try {
			const result = await rollDeathSave({
				campaignId,
				sceneId,
				characterId,
				saves,
				mark,
			});
			if (!result.ok) {
				setError(result.message);
				done();
				return;
			}
			afterRoll(result.rollId, () => {
				setLast({ natural: result.natural, text: result.text, turn });
				const unsaved = () =>
					setError("O dado valeu, mas a ficha não salvou. Marque à mão.");
				if (!result.marked) unsaved();
				// O PV volta depois do dado parar: a mesa vê o 20 antes da cura.
				if (result.revived)
					void revive()
						.catch(() => false)
						.then((saved) => {
							if (!saved) unsaved();
							done();
						});
				else done();
			});
		} catch {
			setError("A mesa não confirmou o teste. Confira o histórico.");
			done();
		}
	}
	return {
		rolling: held !== null,
		shown: held ?? saves,
		last,
		error,
		roll: (turn) => void roll(turn),
	};
}
