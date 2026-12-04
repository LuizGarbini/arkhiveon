import { useRef } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import type { TokenPasteMode } from "@/lib/vtt/token-actions";

export function VTTTokenPasteDialog({
	count,
	onChoose,
}: {
	count: number;
	onChoose: (mode: TokenPasteMode | null) => void;
}) {
	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open) onChoose(null);
			}}
		>
			<DialogContent className="vtt-dialog max-w-md">
				<DialogHeader>
					<DialogTitle>
						{count === 1 ? "Colar token com ficha" : "Colar tokens com ficha"}
					</DialogTitle>
					<DialogDescription>
						Escolha como o dano, a cura e os recursos serão registrados.
					</DialogDescription>
				</DialogHeader>
				<div className="grid gap-2">
					<Button
						type="button"
						className="h-11"
						onClick={() => onChoose("independent")}
					>
						Criar cópia independente
					</Button>
					<p className="px-1 text-xs text-muted-foreground">
						Cada clone terá sua própria ficha, visível para a equipe da mesa, e
						seus próprios PV.
					</p>
					<Button
						type="button"
						variant="outline"
						className="h-11 whitespace-normal"
						onClick={() => onChoose("linked")}
					>
						Manter vínculo com a ficha oficial
					</Button>
					<p className="px-1 text-xs text-muted-foreground">
						As alterações feitas pelo token vinculado serão registradas na ficha
						oficial.
					</p>
				</div>
				<Button
					type="button"
					variant="ghost"
					className="h-11 justify-self-end"
					onClick={() => onChoose(null)}
				>
					Cancelar
				</Button>
			</DialogContent>
		</Dialog>
	);
}

export function VTTTokenDeleteDialog({
	tokens,
	busy,
	onClose,
	onConfirm,
}: {
	tokens: readonly { id: string; name: string }[];
	busy: boolean;
	onClose: () => void;
	onConfirm: () => void;
}) {
	const single = tokens.length === 1;
	const cancelRef = useRef<HTMLButtonElement>(null);
	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open && !busy) onClose();
			}}
		>
			<DialogContent initialFocus={cancelRef} className="vtt-dialog max-w-md">
				<DialogHeader>
					<DialogTitle>
						{single ? "Excluir token?" : `Excluir ${tokens.length} tokens?`}
					</DialogTitle>
					<DialogDescription>
						Os tokens selecionados e suas fichas independentes serão removidos
						desta cena.
					</DialogDescription>
				</DialogHeader>
				<ul
					aria-label="Tokens selecionados"
					className="max-h-44 list-disc space-y-1 overflow-y-auto pl-5 text-sm text-foreground"
				>
					{tokens.map((token) => (
						<li key={token.id}>{token.name}</li>
					))}
				</ul>
				<div className="flex justify-end gap-2">
					<button
						type="button"
						ref={cancelRef}
						className={buttonVariants({
							variant: "outline",
							className: "h-11",
						})}
						disabled={busy}
						onClick={onClose}
					>
						Cancelar
					</button>
					<Button
						type="button"
						variant="destructive"
						className="h-11"
						disabled={busy}
						onClick={onConfirm}
					>
						{busy ? "Excluindo…" : single ? "Excluir token" : "Excluir tokens"}
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	);
}
