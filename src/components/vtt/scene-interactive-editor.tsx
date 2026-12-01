import { Crosshair, Plus, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
	SelectContent,
	SelectItem,
	SelectRoot,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
	type InteractiveSkill,
	type InteractiveType,
	interactiveLabels,
	interactiveSkills,
	type Loot,
	type SceneInteractive,
} from "@/lib/vtt/scene-interactives";

export type Placement = { x: number; y: number };

const types = Object.entries(interactiveLabels).map(([value, label]) => ({
	value,
	label,
}));
const skills = Object.entries(interactiveSkills).map(([value, label]) => ({
	value,
	label,
}));
const audiences = [
	{ value: "character", label: "Só para quem falhou" },
	{ value: "party", label: "Para o grupo todo" },
];

export function newInteractive(point: Placement): SceneInteractive {
	return {
		id: crypto.randomUUID(),
		type: "clue",
		...point,
		radius: 2,
		skill: "investigation",
		dc: 14,
		failureScope: "character",
		allowRetry: false,
	};
}

export function InteractiveEditor({
	initial,
	onSave,
	onPlace,
	saving,
}: {
	initial: SceneInteractive;
	onSave: (item: SceneInteractive) => void;
	onPlace: (draft: SceneInteractive) => void;
	saving: boolean;
}) {
	const [value, setValue] = useState(initial);
	const fieldId = useId();
	const [lootKeys, setLootKeys] = useState(
		() => initial.loot?.map(() => crypto.randomUUID()) ?? [],
	);
	const clue = value.type === "clue";
	const trap = value.type === "trap";
	const reward = value.type === "chest" || value.type === "drop";

	function patch(patch: Partial<SceneInteractive>) {
		setValue((current) => ({ ...current, ...patch }));
	}

	function updateLoot(index: number, patchValue: Partial<Loot>) {
		patch({
			loot: value.loot?.map((item, i) =>
				i === index ? { ...item, ...patchValue } : item,
			),
		});
	}

	return (
		<form
			className="grid gap-4"
			onSubmit={(event) => {
				event.preventDefault();
				const common = {
					id: value.id,
					type: value.type,
					x: value.x,
					y: value.y,
					radius: value.radius,
				};
				onSave(
					clue
						? {
								...common,
								skill: value.skill,
								dc: value.dc,
								reveal: value.reveal?.trim(),
								revealUrl: value.revealUrl?.trim() || undefined,
								allowRetry: value.allowRetry,
								failureScope: value.failureScope,
							}
						: trap
							? {
									...common,
									damage: value.damage ?? 0,
									reveal: value.reveal?.trim(),
								}
							: {
									...common,
									loot: value.loot
										?.map((item) => ({ ...item, name: item.name.trim() }))
										.filter((item) => item.name),
								},
				);
			}}
		>
			<div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
				<div className="grid gap-1">
					<span className="text-muted-foreground text-sm">Tipo</span>
					<SelectRoot<InteractiveType>
						value={value.type}
						items={types}
						onValueChange={(type) => type && patch({ type })}
					>
						<SelectTrigger aria-label="Tipo de interação" className="min-h-11">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{types.map(({ value, label }) => (
								<SelectItem key={value} value={value}>
									{label}
								</SelectItem>
							))}
						</SelectContent>
					</SelectRoot>
				</div>
				<label
					htmlFor={`${fieldId}-radius`}
					className="grid gap-1 text-muted-foreground text-sm"
				>
					Alcance em casas
					<Input
						id={`${fieldId}-radius`}
						className="min-h-11"
						type="number"
						required
						min={1}
						max={20}
						step={0.5}
						value={value.radius}
						onChange={(event) =>
							patch({ radius: event.currentTarget.valueAsNumber })
						}
					/>
				</label>
			</div>
			{clue && (
				<>
					<div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
						<div className="grid gap-1">
							<span className="text-muted-foreground text-sm">Perícia</span>
							<SelectRoot<InteractiveSkill>
								value={value.skill ?? "investigation"}
								items={skills}
								onValueChange={(skill) => skill && patch({ skill })}
							>
								<SelectTrigger aria-label="Perícia" className="min-h-11">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{skills.map(({ value, label }) => (
										<SelectItem key={value} value={value}>
											{label}
										</SelectItem>
									))}
								</SelectContent>
							</SelectRoot>
						</div>
						<label
							htmlFor={`${fieldId}-dc`}
							className="grid gap-1 text-muted-foreground text-sm"
						>
							CD mínima
							<Input
								id={`${fieldId}-dc`}
								className="min-h-11"
								type="number"
								required
								min={1}
								max={50}
								value={value.dc ?? 14}
								onChange={(event) =>
									patch({ dc: event.currentTarget.valueAsNumber })
								}
							/>
						</label>
					</div>
					<label
						htmlFor={`${fieldId}-reveal`}
						className="grid gap-1 text-muted-foreground text-sm"
					>
						Texto que a carta revela
						<Textarea
							id={`${fieldId}-reveal`}
							required
							maxLength={2500}
							value={value.reveal ?? ""}
							onChange={(event) => patch({ reveal: event.target.value })}
							placeholder="O que o personagem encontra ao passar no teste?"
						/>
					</label>
					<label
						htmlFor={`${fieldId}-reveal-url`}
						className="grid gap-1 text-muted-foreground text-sm"
					>
						Link do anexo (opcional)
						<Input
							id={`${fieldId}-reveal-url`}
							type="url"
							maxLength={2048}
							placeholder="https://"
							value={value.revealUrl ?? ""}
							onChange={(event) => patch({ revealUrl: event.target.value })}
						/>
					</label>
					<div className="grid gap-1">
						<span className="text-muted-foreground text-sm">
							Ocultar na falha
						</span>
						<SelectRoot<"character" | "party">
							value={value.failureScope ?? "character"}
							items={audiences}
							onValueChange={(failureScope) =>
								failureScope && patch({ failureScope })
							}
						>
							<SelectTrigger aria-label="Ocultar na falha" className="min-h-11">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{audiences.map(({ value, label }) => (
									<SelectItem key={value} value={value}>
										{label}
									</SelectItem>
								))}
							</SelectContent>
						</SelectRoot>
					</div>
					<label
						htmlFor={`${fieldId}-retry`}
						className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"
					>
						<Checkbox
							id={`${fieldId}-retry`}
							aria-label="Permitir outra tentativa"
							checked={Boolean(value.allowRetry)}
							onCheckedChange={(allowRetry) => patch({ allowRetry })}
						/>
						Permitir outra tentativa
					</label>
				</>
			)}
			{trap && (
				<>
					<label
						htmlFor={`${fieldId}-damage`}
						className="grid gap-1 text-muted-foreground text-sm"
					>
						Dano fixo
						<Input
							id={`${fieldId}-damage`}
							className="min-h-11"
							type="number"
							required
							min={0}
							max={100}
							value={value.damage ?? 0}
							onChange={(event) =>
								patch({ damage: event.currentTarget.valueAsNumber })
							}
						/>
					</label>
					<label
						htmlFor={`${fieldId}-message`}
						className="grid gap-1 text-muted-foreground text-sm"
					>
						Mensagem ao disparar
						<Textarea
							id={`${fieldId}-message`}
							maxLength={2500}
							value={value.reveal ?? ""}
							onChange={(event) => patch({ reveal: event.target.value })}
						/>
					</label>
				</>
			)}
			{reward && (
				<fieldset className="grid gap-2">
					<legend className="mb-1 text-sm text-muted-foreground">
						Itens do saque
					</legend>
					{value.loot?.map((item, index) => (
						<div
							key={lootKeys[index]}
							className="grid grid-cols-[minmax(0,1fr)_3.8rem_2.75rem] gap-2"
						>
							<Input
								aria-label={`Nome do item ${index + 1}`}
								className="min-h-11"
								maxLength={120}
								placeholder="Nome do item"
								required
								value={item.name}
								onChange={(event) =>
									updateLoot(index, { name: event.currentTarget.value })
								}
							/>
							<Input
								aria-label={`Quantidade do item ${index + 1}`}
								className="min-h-11"
								type="number"
								required
								min={1}
								max={99}
								value={item.quantity}
								onChange={(event) =>
									updateLoot(index, {
										quantity: event.currentTarget.valueAsNumber,
									})
								}
							/>
							<Button
								type="button"
								variant="ghost"
								size="icon-touch"
								aria-label={`Remover item ${index + 1}`}
								onClick={() =>
									patch({ loot: value.loot?.filter((_, i) => i !== index) })
								}
							>
								<Trash2 />
							</Button>
						</div>
					))}
					<Button
						type="button"
						variant="outline"
						size="touch"
						disabled={(value.loot?.length ?? 0) >= 12}
						onClick={() => {
							patch({
								loot: [...(value.loot ?? []), { name: "", quantity: 1 }],
							});
							setLootKeys((keys) => [...keys, crypto.randomUUID()]);
						}}
					>
						<Plus /> Adicionar item
					</Button>
				</fieldset>
			)}
			<div className="flex flex-wrap justify-between gap-2">
				<Button
					type="button"
					variant="outline"
					size="touch"
					onClick={() => onPlace(value)}
				>
					<Crosshair /> Mudar posição
				</Button>
				<Button
					type="submit"
					size="touch"
					disabled={saving || (reward && !value.loot?.length)}
				>
					Salvar interação
				</Button>
			</div>
		</form>
	);
}
