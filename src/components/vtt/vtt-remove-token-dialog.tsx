import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import type { VTTToken } from "@/lib/vtt/types";

export type TokenRemovalKind = "character" | "npc" | "token" | "independent";

export interface TokenRemovalRequest {
	name: string;
	targets: TokenRemovalTarget[];
	kind: TokenRemovalKind;
}

export function tokenRemovalKind(token: {
	hasIndependentSheet?: boolean;
	characterId?: string | null;
	npcId?: string | null;
}): TokenRemovalKind {
	if (token.hasIndependentSheet) return "independent";
	if (token.characterId) return "character";
	if (token.npcId) return "npc";
	return "token";
}

export function tokenRemovalTarget(token: VTTToken) {
	return {
		id: token.id,
		name: token.name,
		sceneId: token.sceneId,
		kind: tokenRemovalKind(token),
		characterId: token.characterId ?? null,
		npcId: token.npcId ?? null,
	};
}
export type TokenRemovalTarget = ReturnType<typeof tokenRemovalTarget>;

export function matchesRemovalTarget(
	target: TokenRemovalTarget,
	token: VTTToken | undefined,
) {
	return (
		!!token &&
		token.id === target.id &&
		token.sceneId === target.sceneId &&
		token.name === target.name &&
		tokenRemovalKind(token) === target.kind &&
		(token.characterId ?? null) === target.characterId &&
		(token.npcId ?? null) === target.npcId
	);
}

export function tokenRemovalDetail(
	kind: TokenRemovalKind,
	count: number,
): string {
	const leaving =
		count === 1
			? "O token sai desta cena."
			: `Os ${count} tokens saem desta cena.`;
	if (kind === "independent")
		return count === 1
			? `${leaving} A ficha independente será apagada junto com o token. Não dá para desfazer.`
			: `${leaving} As fichas independentes serão apagadas. Não dá para desfazer.`;
	if (kind === "character") return `${leaving} A ficha continua na campanha.`;
	if (kind === "npc") return `${leaving} O NPC continua na campanha.`;
	return `${leaving} Não dá para desfazer.`;
}

export function VTTRemoveTokenDialog({
	request,
	pending,
	stale,
	error,
	onOpenChange,
	onConfirm,
}: {
	request: TokenRemovalRequest | null;
	pending: boolean;
	stale: boolean;
	error: string | null;
	onOpenChange: (open: boolean) => void;
	onConfirm: () => void;
}) {
	const warning =
		stale && !pending
			? "A mesa mudou. Revise os tokens e abra a confirmação novamente."
			: error;
	const count = request?.targets.length ?? 0;
	return (
		<Dialog
			open={request !== null}
			onOpenChange={(open) => {
				if (!open && !pending) onOpenChange(false);
			}}
		>
			<DialogContent className="vtt-dialog max-w-md">
				<DialogHeader>
					<DialogTitle className="flex items-center gap-2 pr-12 font-display text-lg">
						<Trash2 className="size-5 shrink-0 text-destructive" />
						<span className="min-w-0 break-words">
							Remover “{request?.name}” da mesa?
						</span>
					</DialogTitle>
					<DialogDescription className="text-xs text-muted-foreground">
						{request ? tokenRemovalDetail(request.kind, count) : ""}
					</DialogDescription>
				</DialogHeader>
				{warning && (
					<p role="alert" className="text-sm text-destructive">
						{warning}
					</p>
				)}
				<div className="flex items-center justify-end gap-2 border-t border-border/40 pt-3">
					<Button
						type="button"
						variant="ghost"
						className="h-11 px-4"
						disabled={pending}
						onClick={() => onOpenChange(false)}
					>
						Cancelar
					</Button>
					<Button
						type="button"
						variant="destructive"
						className="h-11 gap-1.5 px-4"
						disabled={pending || stale || count === 0}
						onClick={onConfirm}
					>
						<Trash2 className="size-3.5" />
						{pending ? "Removendo…" : "Remover da mesa"}
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	);
}
