import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { CampaignTokenSizes } from "@/lib/vtt/campaign-token-sizes";
import {
	DEFAULT_TOKEN_SIZES,
	isValidTokenSize,
	MAX_TOKEN_SIZE,
	MIN_TOKEN_SIZE,
	TOKEN_SIZE_KEYS,
	TOKEN_SIZE_LABELS,
	TOKEN_SIZE_STEP,
	type TokenSizePresets,
} from "@/lib/vtt/token-sizes";

export function VTTTokenSizeSettings({
	settings,
	onClose,
}: {
	settings: CampaignTokenSizes;
	onClose: () => void;
}) {
	const fieldId = useId();
	const [draft, setDraft] = useState<Partial<TokenSizePresets> | null>(null);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState(false);
	const sizes = { ...settings.presets, ...draft };

	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open && !saving) onClose();
			}}
		>
			<DialogContent className="max-h-[85dvh] overflow-y-auto">
				<DialogHeader>
					<DialogTitle>Tamanhos da mesa</DialogTitle>
					<DialogDescription>
						Defina quantas células cada tamanho ocupa por lado. As próximas
						seleções usam esses valores. Tokens já colocados mantêm suas
						medidas.
					</DialogDescription>
				</DialogHeader>
				{settings.status === "loading" && <output>Carregando tamanhos…</output>}
				{settings.status === "error" && (
					<div className="space-y-3">
						<p role="alert">Não foi possível carregar os tamanhos da mesa.</p>
						<Button variant="outline" onClick={settings.retry}>
							Tentar novamente
						</Button>
					</div>
				)}
				{settings.status === "ready" && (
					<form
						className="space-y-4"
						onSubmit={async (event) => {
							event.preventDefault();
							if (
								saving ||
								!settings.save ||
								!TOKEN_SIZE_KEYS.every((key) => isValidTokenSize(sizes[key]))
							)
								return;
							setSaving(true);
							setError(false);
							try {
								await settings.save(sizes);
								onClose();
							} catch {
								setError(true);
							} finally {
								setSaving(false);
							}
						}}
					>
						<fieldset disabled={saving} className="grid grid-cols-2 gap-3">
							{TOKEN_SIZE_KEYS.map((key) => (
								<label
									key={key}
									htmlFor={`${fieldId}-${key}`}
									className="grid gap-1 text-sm"
								>
									{TOKEN_SIZE_LABELS[key]}
									<Input
										id={`${fieldId}-${key}`}
										type="number"
										inputMode="decimal"
										min={MIN_TOKEN_SIZE}
										max={MAX_TOKEN_SIZE}
										step={TOKEN_SIZE_STEP}
										required
										className="h-11 text-base [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
										value={Number.isNaN(sizes[key]) ? "" : sizes[key]}
										onChange={(event) =>
											setDraft({ ...draft, [key]: event.target.valueAsNumber })
										}
									/>
								</label>
							))}
						</fieldset>
						{error && (
							<p role="alert" className="text-sm text-destructive">
								Não foi possível salvar os tamanhos. Tente novamente.
							</p>
						)}
						<DialogFooter>
							<Button
								type="button"
								variant="outline"
								disabled={saving}
								onClick={() => setDraft(DEFAULT_TOKEN_SIZES)}
							>
								Restaurar padrões
							</Button>
							<Button type="submit" disabled={saving || !draft}>
								{saving ? "Salvando…" : "Salvar tamanhos"}
							</Button>
						</DialogFooter>
					</form>
				)}
			</DialogContent>
		</Dialog>
	);
}
