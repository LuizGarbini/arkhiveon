import { useCombatStats } from "@/components/character-sheet/use-linked-items";
import { Button } from "@/components/ui/button";
import type { Character } from "@/lib/store/types";
import { openSheetAtSpells } from "@/lib/vtt/phone-sheet";
import { useSheetWeaponAttacks } from "./sheet/use-sheet-weapon-attacks";
import { useVTTSheetTarget } from "./use-vtt-sheet-target";

/** Só a ficha de D&D 5e tem na mesa a aba que lista as magias. */
const castsSpells = (character: Character | null): character is Character =>
	character?.system === "dnd5e" && Boolean(character.spellsList?.length);

/** As magias da ficha num toque, ao lado dos ataques. */
export function VTTSpellsButton({
	tokenId,
	lead = false,
}: {
	tokenId: string;
	lead?: boolean;
}) {
	const { character } = useVTTSheetTarget(tokenId);
	if (!castsSpells(character)) return null;
	return (
		<Button
			type="button"
			variant={lead ? "default" : "outline"}
			size="touch"
			className="rounded-xl px-2.5 text-xs"
			aria-label={`Magias de ${character.characterName}`}
			onClick={() => openSheetAtSpells(tokenId)}
		>
			Magias
		</Button>
	);
}

type TurnActionProps = {
	token: { id: string; name: string };
	onAttack: () => void;
};

/**
 * Na vez da pessoa, o que ela mais faz fica a um toque, antes mesmo de escolher
 * a peça: Ataques ou, para quem só tem magias, Magias.
 */
export function VTTTurnAction(props: TurnActionProps) {
	const { character } = useVTTSheetTarget(props.token.id);
	return castsSpells(character) ? (
		<CasterAction {...props} character={character} />
	) : (
		<AttackAction {...props} />
	);
}

function CasterAction({
	character,
	...props
}: TurnActionProps & { character: Character }) {
	const stats = useCombatStats(character);
	const weapons = useSheetWeaponAttacks(character, stats, stats.itemsById);
	return weapons.length ? (
		<AttackAction {...props} />
	) : (
		<VTTSpellsButton tokenId={props.token.id} lead />
	);
}

function AttackAction({ token, onAttack }: TurnActionProps) {
	return (
		<Button
			type="button"
			size="touch"
			className="rounded-xl px-2.5 text-xs"
			aria-label={`Ataques de ${token.name}`}
			onClick={onAttack}
		>
			Ataques
		</Button>
	);
}
