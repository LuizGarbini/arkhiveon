import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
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
}: {
	discovery: StudioDiscovery;
	result: StudioDiscoveryResult | null;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onRoll: () => void;
	onSubmitTotal: (total: number) => void;
}) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			{open && (
				<DialogContent className="max-w-[min(28rem,calc(100vw-1.5rem))]">
					<DialogHeader className="pr-8">
						<DialogTitle className="font-display text-xl">
							{result?.outcome === "found" ? discovery.title : discovery.label}
						</DialogTitle>
						<DialogDescription>
							{result?.outcome === "found"
								? `Pista encontrada · ${discovery.skill} ${result.total}`
								: discovery.hint}
						</DialogDescription>
					</DialogHeader>
					{result?.outcome === "found" ? (
						<article className="rounded-xl border border-border/70 bg-card-elevated px-5 py-4 text-sm leading-relaxed text-foreground">
							{discovery.body}
						</article>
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
