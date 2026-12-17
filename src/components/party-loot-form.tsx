import { Coins } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { lootLabel, readCoins } from "@/lib/party-loot";
import { useRPGStore } from "@/lib/store";

/** Registra um tesouro na Mochila do Grupo. `compact` esconde os textos longos. */
export function PartyLootForm({
	compact = false,
	onAdded,
}: {
	compact?: boolean;
	onAdded?: () => void;
}) {
	const id = useId();
	const addPartyLootItem = useRPGStore((state) => state.addPartyLootItem);
	const [name, setName] = useState("");
	const [quantity, setQuantity] = useState("1");
	const [properties, setProperties] = useState("");
	const [description, setDescription] = useState("");
	const coins = readCoins(name);

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				// O formulário pode estar dentro de outro fluxo.
				event.stopPropagation();
				if (!name.trim()) return;
				addPartyLootItem({
					name: name.trim(),
					quantity: Math.max(1, Math.floor(Number(quantity)) || 1),
					category: coins ? "Moedas" : "Equipamento",
					properties: properties.trim(),
					description: description.trim(),
					...coins,
				});
				setName("");
				setQuantity("1");
				setProperties("");
				setDescription("");
				onAdded?.();
			}}
			className="space-y-3 rounded-xl border border-border/70 bg-card/60 p-4"
		>
			<div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
				<Field>
					<FieldLabel htmlFor={`${id}-1`}>Tesouro</FieldLabel>
					<Input
						id={`${id}-1`}
						className="h-11"
						placeholder="40 PO, Manoplas de Shar…"
						value={name}
						onChange={(event) => setName(event.target.value)}
						required
					/>
				</Field>
				<Field>
					<FieldLabel htmlFor={`${id}-2`}>Quantidade</FieldLabel>
					<Input
						id={`${id}-2`}
						className="h-11"
						type="number"
						inputMode="numeric"
						min={1}
						max={1_000_000}
						disabled={Boolean(coins)}
						value={coins ? coins.quantity : quantity}
						onChange={(event) => setQuantity(event.target.value)}
					/>
				</Field>
			</div>
			{coins && (
				<p className="flex items-center gap-2 text-xs text-muted-foreground">
					<Coins className="size-4 shrink-0 text-primary" aria-hidden />
					{lootLabel(coins, coins.quantity)}: ao entregar, soma nas moedas da
					ficha.
				</p>
			)}
			{!compact && (
				<>
					<Field>
						<FieldLabel htmlFor={`${id}-3`}>Propriedades e efeitos</FieldLabel>
						<Input
							id={`${id}-3`}
							className="h-11"
							placeholder="+1 CA, 1d10 de dano de gelo…"
							value={properties}
							onChange={(event) => setProperties(event.target.value)}
						/>
					</Field>
					<Field>
						<FieldLabel htmlFor={`${id}-4`}>Descrição</FieldLabel>
						<Textarea
							id={`${id}-4`}
							rows={2}
							placeholder="Onde foi encontrado, de quem era…"
							value={description}
							onChange={(event) => setDescription(event.target.value)}
						/>
					</Field>
				</>
			)}
			<div className="flex justify-end">
				<Button
					type="submit"
					size="touch"
					variant={compact ? "outline" : "default"}
				>
					Guardar na mochila
				</Button>
			</div>
		</form>
	);
}
