import { useMemo, useState } from "react";
import { showToast } from "@/components/ui/toast";
import { useAuth } from "@/lib/auth";
import { useRPGStore } from "@/lib/store";
import { characterSheetOwnsHp } from "@/lib/vtt/character-hp";
import { sendWhisper } from "@/lib/vtt/feed-sync";
import { canPlaceTokenAsPlayer } from "@/lib/vtt/permissions";
import {
	arrivalLanding,
	NO_LANDING_SPACE,
	sceneArrival,
} from "@/lib/vtt/player-landing";
import { useRollStore } from "@/lib/vtt/roll-store";
import type { VTTScene, VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import type { WallPoint } from "@/lib/vtt/walls";

export type SpawnToken = (
	data: Partial<VTTToken>,
	landing?: readonly WallPoint[],
) => Promise<void>;

const REQUEST_TEXT =
	"Entrei na mesa e ainda não tenho personagem. Pode criar ou passar uma ficha para mim?";
const HINT_KEY = "vtt:dica-arrastar";

function remembered(storage: "sessionStorage" | "localStorage", key: string) {
	try {
		return window[storage].getItem(key) !== null;
	} catch {
		return false;
	}
}
function remember(storage: "sessionStorage" | "localStorage", key: string) {
	try {
		window[storage].setItem(key, "1");
	} catch {
		// Sem armazenamento, só se perde a lembrança deste aviso.
	}
}

/** Primeira vez que a pessoa entra com uma peça: o nome da cena e uma dica só. */
export function greetArrival(scene: Pick<VTTScene, "name">) {
	if (remembered("localStorage", HINT_KEY)) return;
	remember("localStorage", HINT_KEY);
	showToast("info", {
		title: scene.name,
		description: "Arraste sua peça para andar.",
	});
}

/**
 * O caminho de quem ainda não está na cena: colocar o próprio personagem ou,
 * sem ficha, pedir uma ao mestre. Criar a ficha continua sendo do mestre.
 */
export function useOwnCharacterEntry(scene: VTTScene, onSpawn?: SpawnToken) {
	const { user } = useAuth();
	const userId = user?.id;
	const loading = useRPGStore((state) => Boolean(state.isLoadingRemote));
	const campaign = useRPGStore((state) =>
		state.campaigns?.find(({ id }) => id === scene.campaignId),
	);
	// Quem abre o endereço de outra mesa ainda tem as fichas da campanha anterior.
	const current = useRPGStore(
		(state) => state.activeCampaignId === scene.campaignId,
	);
	const mine = (character: { createdBy?: string }) =>
		Boolean(userId) && current && character.createdBy === userId;
	const count = useRPGStore(
		(state) => state.characters?.filter(mine).length ?? 0,
	);
	const character = useRPGStore((state) => state.characters?.find(mine));
	const requestKey = `vtt:pedido-personagem:${scene.campaignId}:${userId}`;
	const [justAsked, setJustAsked] = useState(false);
	// O aviso da tela escura e a faixa da mesa fazem o mesmo pedido: lido a cada
	// render, o que um deles registra vale para o outro.
	const asked = justAsked || remembered("sessionStorage", requestKey);
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function run(operation: () => Promise<void>) {
		if (pending) return;
		setPending(true);
		setError(null);
		try {
			await operation();
		} catch (cause) {
			setError(
				cause instanceof Error
					? cause.message
					: "Não foi possível concluir. Tente novamente.",
			);
		} finally {
			setPending(false);
		}
	}

	const ask = () =>
		run(async () => {
			if (!userId || !campaign) throw new Error("Entre na mesa novamente.");
			const masters = new Set(
				useRollStore
					.getState()
					.members.filter(({ role }) => role === "owner" || role === "editor")
					.map(({ userId }) => userId),
			).add(campaign.ownerId);
			masters.delete(userId);
			const sent = await sendWhisper({
				campaignId: scene.campaignId,
				sceneId: scene.id,
				message: REQUEST_TEXT,
				characterId: null,
				recipientIds: [...masters],
				clientKey: crypto.randomUUID(),
				authorId: userId,
			});
			if (!sent.ok) throw new Error(sent.message);
			remember("sessionStorage", requestKey);
			setJustAsked(true);
		});

	const place = () =>
		run(async () => {
			if (!character || !onSpawn) return;
			const landing = arrivalLanding(scene);
			if (landing && !landing.length) throw new Error(NO_LANDING_SPACE);
			const ownsSheet = characterSheetOwnsHp(character);
			await onSpawn(
				{
					characterId: character.id,
					name: character.characterName,
					avatarUrl: character.imageUrl || null,
					hpCurrent: ownsSheet ? null : character.health,
					hpMax: ownsSheet ? null : character.healthMax,
					sceneId: scene.id,
					layer: "token",
					...landing?.[0],
				},
				landing,
			);
			greetArrival(scene);
		});

	const browse = () => useVTTStore.getState().setShowRosterDrawer(true);
	const openCampaign = () =>
		run(() => useRPGStore.getState().switchCampaign(scene.campaignId));
	const marked = useMemo(() => Boolean(sceneArrival(scene)), [scene]);
	const placeable =
		count === 1 &&
		onSpawn &&
		canPlaceTokenAsPlayer(scene, campaign?.myRole) &&
		// Sem chegada marcada, a peça cai onde a pessoa está olhando: a Biblioteca
		// já sabe fazer essa conta.
		marked;

	return {
		/** Ninguém sabe ainda se há ficha: não peça nem prometa nada. */
		unknown: loading || !userId,
		pending,
		error,
		name: count === 1 ? character?.characterName : undefined,
		arrived: asked && count > 0,
		waiting: current && asked && count === 0,
		needsCharacter: current && count === 0,
		action: !current
			? { label: "Carregar meus personagens", run: openCampaign }
			: count === 0
				? { label: "Pedir personagem ao mestre", run: ask }
				: placeable
					? { label: "Colocar no mapa", run: place }
					: { label: "Escolher personagem", run: browse },
	};
}
