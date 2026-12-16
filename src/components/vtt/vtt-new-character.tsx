import { Link } from "@tanstack/react-router";
import { ChevronDown, Plus, UserPlus } from "lucide-react";
import { useState } from "react";
import { buildCharacterFormDefaults } from "@/components/character-sheet/helpers";
import { buildNewCharacter } from "@/components/character-sheet/wizard/new-character";
import {
	READY_CHARACTERS,
	type ReadyCharacter,
	readyCharacterValues,
} from "@/components/character-sheet/wizard/ready-characters";
import { Button, buttonVariants } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { createDefaultSheetLayout } from "@/lib/sheet-modules";
import { useRPGStore } from "@/lib/store";
import { cn } from "@/lib/utils";

/**
 * O mestre cria um personagem sem sair da mesa: um dos prontos, com um toque,
 * ou do zero, no assistente. A ficha nova entra na lista com "Quem joga".
 */
export default function VTTNewCharacter({
	campaignId,
	empty,
}: {
	campaignId: string;
	/** Nenhuma ficha ainda: as opções já aparecem abertas. */
	empty: boolean;
}) {
	const { user } = useAuth();
	const createCharacter = useRPGStore((state) => state.createCharacter);
	const characters = useRPGStore((state) => state.characters);
	const system = useRPGStore(
		(state) =>
			state.campaigns.find(({ id }) => id === campaignId)?.system ?? "dnd5e",
	);
	const [opened, setOpened] = useState(false);
	// Repetir depois de uma queda de rede reaproveita o id: nunca nascem duas.
	const [ids] = useState(() => new Map<string, string>());
	const [creating, setCreating] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const ready =
		system === "dnd5e"
			? READY_CHARACTERS.filter(
					({ values }) =>
						!characters.some(
							({ characterName }) => characterName === values.characterName,
						),
				)
			: [];

	async function create(choice: ReadyCharacter) {
		if (creating) return;
		setCreating(choice.id);
		setError(null);
		const layout = createDefaultSheetLayout("dnd5e");
		const id = ids.get(choice.id) ?? crypto.randomUUID();
		ids.set(choice.id, id);
		try {
			await createCharacter(id, {
				...buildNewCharacter(
					{
						...buildCharacterFormDefaults(
							{ system: "dnd5e", sheetLayout: layout },
							{ forCreation: true },
						),
						...readyCharacterValues(choice),
					},
					{ system: "dnd5e", modules: layout.modules },
				),
				createdBy: user?.id,
			});
		} catch (cause) {
			setError(
				cause instanceof Error ? cause.message : "A ficha não foi salva.",
			);
		} finally {
			setCreating(null);
		}
	}

	const scratch = (
		<Link
			to="/sheets/new"
			className={cn(
				buttonVariants({ variant: "outline", size: "touch" }),
				"w-full",
			)}
		>
			<Plus className="size-4" aria-hidden />
			{ready.length ? "Criar do zero" : "Criar personagem"}
		</Link>
	);

	if (!empty && !opened)
		return (
			<Button
				type="button"
				variant="outline"
				size="touch"
				className="w-full"
				onClick={() => setOpened(true)}
			>
				<UserPlus className="size-4" aria-hidden />
				Novo personagem
				<ChevronDown className="ml-auto size-4" aria-hidden />
			</Button>
		);

	return (
		<section
			aria-label="Novo personagem"
			className="space-y-3 rounded-xl border border-border/70 bg-card-elevated p-3"
		>
			<div>
				<h3 className="text-sm font-semibold">
					{empty ? "Quem entra nesta história?" : "Novo personagem"}
				</h3>
				<p className="mt-1 text-xs leading-relaxed text-muted-foreground">
					{ready.length
						? "Escolha um personagem pronto, de nível 1, e diga quem joga com ele."
						: "Crie a ficha e depois diga quem joga com ela."}
				</p>
			</div>
			{ready.length > 0 && (
				<ul className="divide-y divide-border/60">
					{ready.map((choice) => (
						<li key={choice.id} className="flex items-center gap-3 py-2.5">
							<div className="min-w-0 flex-1">
								<p className="text-sm font-medium">
									{choice.values.characterName}
								</p>
								<p className="text-xs leading-relaxed text-muted-foreground">
									{choice.role}. {choice.style}
								</p>
							</div>
							<Button
								type="button"
								size="touch"
								variant="outline"
								disabled={creating !== null}
								aria-label={`Usar ${choice.values.characterName}`}
								onClick={() => void create(choice)}
							>
								{creating === choice.id ? "Criando…" : "Usar"}
							</Button>
						</li>
					))}
				</ul>
			)}
			{error && (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			)}
			{scratch}
		</section>
	);
}
