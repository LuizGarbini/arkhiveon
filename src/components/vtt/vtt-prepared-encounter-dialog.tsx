import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import type { Combatant } from "@/lib/vtt/combat";
import type { VTTToken } from "@/lib/vtt/types";

export function VTTPreparedEncounterDialog({
	enemies,
	visibleTokens,
	selectedIds,
	combatants,
	published,
	initiativeReady,
	onPrepare,
	onClose,
}: {
	enemies: readonly VTTToken[];
	visibleTokens: readonly VTTToken[];
	selectedIds: readonly string[];
	combatants: readonly Combatant[];
	published: boolean;
	initiativeReady: boolean;
	onPrepare: (
		reveal: boolean,
		roll: boolean,
		tokenIds: string[],
	) => Promise<string | null>;
	onClose: () => void;
}) {
	const idPrefix = useId();
	const [picked, setPicked] = useState(
		() => new Set([...enemies.map(({ id }) => id), ...selectedIds]),
	);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const pending = useRef(false);
	const inInitiative = new Set(combatants.map(({ tokenId }) => tokenId));
	const hidden = ({ isHidden, layer }: VTTToken) => isHidden || layer === "gm";
	const defeated = ({ hpCurrent, hpMax }: VTTToken) =>
		hpCurrent === 0 && (hpMax ?? 0) > 0;
	const available = (token: VTTToken) =>
		!defeated(token) && (hidden(token) || !inInitiative.has(token.id));
	const targets = [...enemies, ...visibleTokens].filter(
		(token) => picked.has(token.id) && available(token),
	);
	const canReveal = published && targets.some(hidden);
	const canRoll =
		initiativeReady &&
		targets.some((token) => !inInitiative.has(token.id)) &&
		(published || !targets.some(hidden));

	async function run(roll: boolean) {
		if (pending.current || !(roll ? canRoll : canReveal)) return;
		pending.current = true;
		setBusy(true);
		setError("");
		try {
			const selected = roll ? targets : targets.filter(hidden);
			const message = await onPrepare(
				selected.some(hidden),
				roll,
				selected.map(({ id }) => id),
			);
			if (message) setError(message);
			else onClose();
		} catch {
			setError("Não foi possível preparar o encontro. Tente novamente.");
		} finally {
			pending.current = false;
			setBusy(false);
		}
	}

	function list(tokens: readonly VTTToken[], label: string) {
		if (!tokens.length) return null;
		return (
			<section aria-label={label} className="space-y-1">
				<h3 className="text-sm font-medium">{label}</h3>
				<ul className="space-y-1">
					{tokens.map((token) => {
						const inactive = !available(token);
						const tokenInput = `${idPrefix}-${token.id}`;
						return (
							<li key={token.id}>
								<label
									htmlFor={tokenInput}
									className="flex min-h-11 items-center gap-3 rounded-lg border border-border/70 bg-card p-2 text-sm"
								>
									<Checkbox
										id={tokenInput}
										aria-label={token.name}
										aria-describedby={`${tokenInput}-state`}
										checked={!inactive && picked.has(token.id)}
										disabled={busy || inactive}
										onCheckedChange={(checked) => {
											setPicked((current) => {
												const next = new Set(current);
												if (checked) next.add(token.id);
												else next.delete(token.id);
												return next;
											});
										}}
									/>
									<span className="min-w-0 flex-1 break-words">
										{token.name}
									</span>
									<span
										id={`${tokenInput}-state`}
										className="shrink-0 text-xs text-muted-foreground"
									>
										{defeated(token)
											? "Derrotado"
											: hidden(token)
												? "Oculto"
												: inInitiative.has(token.id)
													? "Na iniciativa"
													: "Visível"}
									</span>
								</label>
							</li>
						);
					})}
				</ul>
			</section>
		);
	}

	return (
		<Dialog
			open
			onOpenChange={(next) => {
				if (!next && !pending.current) onClose();
			}}
		>
			<DialogContent
				className="vtt-dialog max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain sm:max-w-lg"
				showCloseButton={!busy}
			>
				<DialogHeader>
					<DialogTitle className="font-display">Encontro preparado</DialogTitle>
					<DialogDescription>
						Escolha quem participa antes de revelar ou rolar a iniciativa.
					</DialogDescription>
				</DialogHeader>
				{list(enemies, "Inimigos preparados")}
				{list(visibleTokens, "Outras miniaturas visíveis")}
				{targets.some(hidden) && !published && (
					<p className="text-sm text-muted-foreground">
						Publique a cena para revelar os inimigos à mesa.
					</p>
				)}
				{error && (
					<p role="alert" className="text-sm text-destructive">
						{error}
					</p>
				)}
				<div className="flex flex-wrap justify-end gap-2">
					{canReveal && (
						<Button
							type="button"
							size="touch"
							variant="outline"
							disabled={busy}
							onClick={() => void run(false)}
						>
							Só revelar
						</Button>
					)}
					<Button
						type="button"
						size="touch"
						disabled={busy || !canRoll}
						onClick={() => void run(true)}
					>
						{busy
							? "Preparando…"
							: targets.some(hidden)
								? "Revelar e rolar iniciativa"
								: "Rolar iniciativa"}
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	);
}
