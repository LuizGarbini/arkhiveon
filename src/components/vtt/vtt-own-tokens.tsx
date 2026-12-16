import { Users } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * De quem é a faixa quando a pessoa joga com mais de uma peça: a última que ela
 * usou ou, na primeira vez, a primeira da lista.
 */
export function useLastOwnToken<T extends { id: string }>(
	own: readonly T[],
	selectedId: string | undefined,
): T | undefined {
	const [lastId, setLastId] = useState<string>();
	if (
		selectedId &&
		selectedId !== lastId &&
		own.some(({ id }) => id === selectedId)
	)
		setLastId(selectedId);
	return own.find(({ id }) => id === lastId) ?? own[0];
}

export function VTTSwitchToken({
	tokens,
	currentId,
	compact = false,
	onChoose,
}: {
	tokens: readonly { id: string; name: string }[];
	currentId?: string;
	/** Só o ícone, ao lado das ações da peça selecionada. */
	compact?: boolean;
	onChoose: (id: string) => void;
}) {
	if (tokens.length < 2) return null;
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<Button
						variant={compact ? "ghost" : "secondary"}
						size={compact ? "icon-touch" : "touch"}
						aria-label="Trocar personagem"
						title="Trocar personagem"
					/>
				}
			>
				<Users aria-hidden="true" className="size-4" />
				{!compact && "Trocar personagem"}
			</DropdownMenuTrigger>
			<DropdownMenuContent
				side="top"
				className="min-w-44 max-w-[calc(100vw-1.5rem)]"
			>
				{tokens
					.filter(({ id }) => id !== currentId)
					.map(({ id, name }) => (
						<DropdownMenuItem
							key={id}
							className="min-h-11"
							onClick={() => onChoose(id)}
						>
							{name}
						</DropdownMenuItem>
					))}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
