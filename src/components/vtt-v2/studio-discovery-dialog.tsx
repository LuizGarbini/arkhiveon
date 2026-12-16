import { type ComponentProps, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { VTTLetter } from "@/components/vtt/vtt-letter";
import {
	opensFreely,
	readDiscoveryTotal,
	type StudioDiscovery,
	type StudioDiscoveryResult,
} from "./studio-discovery";

export function StudioDiscoveryDialog({
	discovery,
	result,
	open,
	onOpenChange,
	onRoll,
	onSubmitTotal,
	onSearchSlowly,
	setback,
	finalFocus,
}: {
	discovery: StudioDiscovery;
	result: StudioDiscoveryResult | null;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onRoll: () => void;
	onSubmitTotal: (total: number) => void;
	onSearchSlowly: () => void;
	/** O que a falha muda na história, quando não há como tentar de novo. */
	setback?: string;
	finalFocus?: ComponentProps<typeof DialogContent>["finalFocus"];
}) {
	const found = result?.outcome === "found";
	const consequence = result?.outcome === "missed" && discovery.trapConsequence;
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			{open && (
				<DialogContent
					closeButtonSize="icon-touch"
					finalFocus={finalFocus}
					className="grid-cols-[minmax(0,1fr)] [overflow-wrap:anywhere] max-h-[calc(100dvh-1.5rem)] max-w-[min(28rem,calc(100vw-1.5rem))] overflow-y-auto overscroll-contain"
				>
					<DialogHeader className="pr-8">
						<DialogTitle className="font-display text-xl">
							{found
								? discovery.title
								: consequence
									? "Armadilha acionada"
									: discovery.label}
						</DialogTitle>
						<DialogDescription>
							{found && opensFreely(discovery)
								? discovery.reward
									? "Tesouro encontrado"
									: discovery.hint
								: found && result?.slow
									? "Encontrado depois de dez minutos"
									: result
										? `${found ? "Pista encontrada" : "Teste falhou"} · ${discovery.skill} ${result?.total}`
										: discovery.hint}
						</DialogDescription>
					</DialogHeader>
					{found && !discovery.trapConsequence && !discovery.reward ? (
						<VTTLetter title={discovery.title} body={discovery.body} />
					) : found || consequence ? (
						<article className="rounded-xl border border-border/70 bg-card-elevated px-5 py-4 text-sm leading-relaxed text-foreground">
							{found ? discovery.body : consequence}
							{consequence && discovery.trapDamage && (
								<p className="mt-3 font-medium tabular-nums">
									Dano da armadilha · {discovery.trapDamage} PV
								</p>
							)}
							{found && discovery.reward && (
								<p className="mt-3 font-medium">
									Recompensa · {discovery.reward.name} ×
									{discovery.reward.quantity}
								</p>
							)}
						</article>
					) : result && setback ? (
						<article className="rounded-xl border border-border/70 bg-card-elevated px-5 py-4 text-sm leading-relaxed">
							{setback}
						</article>
					) : result ? (
						<div className="space-y-4 text-sm leading-relaxed">
							<p>
								{discovery.spoken
									? "A conversa não rendeu. Com mais tempo e paciência, a pessoa acaba falando."
									: "Nada à primeira vista. Com mais tempo, o grupo acaba achando o que procura."}
							</p>
							<Button
								type="button"
								size="touch"
								className="w-full"
								onClick={onSearchSlowly}
							>
								{discovery.spoken ? "Insistir" : "Procurar"} por dez minutos
							</Button>
							<p className="text-muted-foreground">
								O tempo passa na história. O mestre decide o que muda enquanto
								isso.
							</p>
						</div>
					) : (
						<DiscoveryCheck
							discovery={discovery}
							onRoll={onRoll}
							onSubmitTotal={onSubmitTotal}
						/>
					)}
				</DialogContent>
			)}
		</Dialog>
	);
}

function DiscoveryCheck({
	discovery,
	onRoll,
	onSubmitTotal,
}: {
	discovery: StudioDiscovery;
	onRoll: () => void;
	onSubmitTotal: (total: number) => void;
}) {
	const id = useId();
	const [value, setValue] = useState("");
	const [invalid, setInvalid] = useState(false);
	return (
		<div className="space-y-4">
			<Button
				type="button"
				size="touch"
				className="w-full justify-between"
				onClick={onRoll}
			>
				Rolar {discovery.skill}
				<span className="tabular-nums">1d20 + {discovery.modifier}</span>
			</Button>
			<form
				className="space-y-2 border-t border-border/70 pt-4"
				onSubmit={(event) => {
					event.preventDefault();
					const total = readDiscoveryTotal(value);
					setInvalid(total === null);
					if (total !== null) onSubmitTotal(total);
				}}
			>
				<label className="block text-sm font-medium" htmlFor={id}>
					Total com dado físico
				</label>
				<div className="flex gap-2">
					<Input
						id={id}
						inputMode="numeric"
						type="text"
						value={value}
						placeholder="Ex. 14"
						aria-invalid={invalid}
						aria-describedby={invalid ? `${id}-error` : undefined}
						onChange={(event) => {
							setValue(event.target.value);
							setInvalid(false);
						}}
						className="min-w-0 text-base"
					/>
					<Button type="submit" size="touch" variant="secondary">
						Confirmar
					</Button>
				</div>
				{invalid && (
					<p id={`${id}-error`} className="text-xs text-destructive">
						Digite o total inteiro, com o bônus já somado.
					</p>
				)}
			</form>
		</div>
	);
}
