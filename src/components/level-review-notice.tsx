import { TrendingUp } from "lucide-react";
import { useCanEditSheet } from "@/components/character-sheet/use-can-edit-sheet";
import { Button } from "@/components/ui/button";
import { SheetEditButton } from "@/components/vtt/sheet/sheet-edit-button";
import { levelReachedByXp, levelReviewItems } from "@/core/rules/level-up";
import { useRPGStore } from "@/lib/store";
import type { Character } from "@/lib/store/types";

/**
 * Depois de mudar de nível, lembra o que ainda precisa de ajuste na ficha. Com
 * XP de sobra, avisa que dá para subir. Nunca muda número nenhum sozinho.
 */
export function LevelReviewNotice({
	character,
	className = "",
}: {
	character: Character;
	className?: string;
}) {
	const updateCharacter = useRPGStore((state) => state.updateCharacter);
	const canEdit = useCanEditSheet(character);
	if (!canEdit) return null;
	const review = character.levelReview;
	const reached = review
		? null
		: levelReachedByXp(character, Number(character.xp) || 0);
	if (!review && !reached) return null;
	return (
		<section
			aria-label="Mudança de nível"
			className={`rounded-xl border border-primary/30 bg-primary/5 p-4 ${className}`}
		>
			<h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
				<TrendingUp className="size-4 shrink-0 text-primary" aria-hidden />
				{review
					? `Agora no nível ${review.to}: confira a ficha`
					: `Já tem XP para o nível ${reached}`}
			</h3>
			{review ? (
				<>
					<ul className="mt-2 space-y-1 text-sm text-muted-foreground">
						{levelReviewItems(character, review).map(({ label, now }) => (
							<li key={label}>
								<span className="font-medium text-foreground">{label}</span>{" "}
								{now}
							</li>
						))}
					</ul>
					<Button
						type="button"
						size="touch"
						variant="outline"
						className="mt-3"
						onClick={() =>
							void updateCharacter(character.id, { levelReview: null })
						}
					>
						Já ajustei
					</Button>
				</>
			) : (
				<>
					<p className="mt-1 text-sm text-muted-foreground">
						O nível não muda sozinho. Quando o grupo combinar a subida, mude o
						nível e a ficha mostra o que conferir.
					</p>
					<SheetEditButton
						character={character}
						label="Editar o nível"
						focusField="level"
					/>
				</>
			)}
		</section>
	);
}
