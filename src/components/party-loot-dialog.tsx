import { Gift, Package, Plus, Trash2, UserCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { useAuth } from "@/lib/auth";
import { lootLabel } from "@/lib/party-loot";
import { useActiveCampaignRole, useRPGStore } from "@/lib/store";
import type { Character, PartyLootItem } from "@/lib/store/types";
import { ConfirmDeleteDialog } from "./entity-actions";
import { GroupRecordsNotice } from "./group-records-notice";
import { PartyLootForm } from "./party-loot-form";

interface PartyLootDialogProps {
	trigger?: React.ReactElement;
}

function LootRow({
	item,
	characters,
	isStaff,
	onError,
}: {
	item: PartyLootItem;
	/** Fichas que esta conta pode receber: todas para o mestre. */
	characters: readonly Character[];
	isStaff: boolean;
	/** Quem perde a disputa vê a linha sair da lista: o motivo fica acima dela. */
	onError: (message: string | null) => void;
}) {
	const deliver = useRPGStore((state) => state.deliverPartyLoot);
	const remove = useRPGStore((state) => state.removePartyLootItem);
	const [picked, setPicked] = useState("");
	const [busy, setBusy] = useState(false);
	const [confirming, setConfirming] = useState(false);
	const characterId =
		picked || (characters.length === 1 ? characters[0].id : "");
	const label = lootLabel(item, item.quantity);

	const send = async () => {
		setBusy(true);
		onError(null);
		try {
			await deliver([
				{ lootId: item.id, characterId, quantity: item.quantity },
			]);
		} catch (reason) {
			onError(
				reason instanceof Error ? reason.message : "Não foi possível entregar.",
			);
		} finally {
			setBusy(false);
		}
	};

	return (
		<li className="space-y-3 rounded-xl border border-border/70 bg-card/60 p-3.5">
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0 space-y-1">
					<p className="text-sm font-semibold text-foreground [overflow-wrap:anywhere]">
						{label}
					</p>
					{item.properties && (
						<p className="text-xs font-medium text-primary [overflow-wrap:anywhere]">
							{item.properties}
						</p>
					)}
					{item.description && (
						<p className="text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
							{item.description}
						</p>
					)}
				</div>
				{isStaff && (
					<Button
						type="button"
						variant="ghost"
						size="icon-touch"
						className="-mt-2 -mr-2 shrink-0 text-muted-foreground hover:text-destructive"
						aria-label={`Excluir ${label} da mochila`}
						onClick={() => setConfirming(true)}
					>
						<Trash2 className="size-4" />
					</Button>
				)}
			</div>
			{characters.length > 0 && (
				<div className="flex gap-2">
					{(isStaff || characters.length > 1) && (
						<Select
							aria-label={`Quem recebe ${label}`}
							value={characterId}
							onChange={(event) => setPicked(event.target.value)}
							className="min-w-0 flex-1 sm:max-w-64"
						>
							<option value="">Entregar a…</option>
							{characters.map((character) => (
								<option key={character.id} value={character.id}>
									{character.characterName}
								</option>
							))}
						</Select>
					)}
					<Button
						type="button"
						size="touch"
						variant="outline"
						disabled={!characterId || busy}
						onClick={() => void send()}
					>
						<Gift className="size-4" />
						{busy
							? "Entregando…"
							: isStaff
								? "Entregar"
								: characters.length === 1
									? `Pegar para ${characters[0].characterName}`
									: "Pegar"}
					</Button>
				</div>
			)}
			<ConfirmDeleteDialog
				open={confirming}
				onOpenChange={setConfirming}
				title="Remover da mochila?"
				description={`${label} sai da mochila para todos. Não dá para desfazer.`}
				confirmLabel="Remover da mochila"
				onConfirm={() => {
					remove(item.id);
					setConfirming(false);
				}}
			/>
		</li>
	);
}

function PartyLoot() {
	const [isAdding, setIsAdding] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const partyLoot = useRPGStore((state) => state.partyLoot);
	const allCharacters = useRPGStore((state) => state.characters);
	const role = useActiveCampaignRole();
	const isStaff = role === "owner" || role === "editor";
	const { user } = useAuth();
	const userId = user?.id;
	const characters = useMemo(
		() =>
			isStaff
				? allCharacters
				: allCharacters.filter(
						(character) => userId && character.createdBy === userId,
					),
		[allCharacters, isStaff, userId],
	);
	const pending = partyLoot.filter((item) => !item.isClaimed);
	const delivered = partyLoot.filter((item) => item.isClaimed);

	return (
		<div className="-mr-1 min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
			<GroupRecordsNotice />
			<section className="space-y-3">
				<div className="flex min-h-11 items-center justify-between gap-3">
					<h3 className="text-sm font-semibold text-foreground">
						Esperando dono{" "}
						<span className="ml-1 text-muted-foreground tabular-nums">
							{pending.length}
						</span>
					</h3>
					{isStaff && (
						<Button
							type="button"
							size="touch"
							variant={isAdding ? "ghost" : "outline"}
							aria-expanded={isAdding}
							onClick={() => setIsAdding(!isAdding)}
						>
							{!isAdding && <Plus className="size-4" />}
							{isAdding ? "Fechar" : "Adicionar tesouro"}
						</Button>
					)}
				</div>
				{isStaff && isAdding && <PartyLootForm />}
				{error && (
					<p
						role="alert"
						className="rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-3 text-sm text-foreground [overflow-wrap:anywhere]"
					>
						{error}
					</p>
				)}
				{pending.length === 0 ? (
					<p className="rounded-xl border border-dashed border-border/70 p-5 text-center text-sm text-muted-foreground">
						{isStaff
							? "Nada esperando dono. O que o grupo achar entra aqui e todos veem na hora."
							: "Nada esperando dono. O que o mestre guardar aparece aqui na hora."}
					</p>
				) : (
					<ul className="space-y-2.5">
						{pending.map((item) => (
							<LootRow
								key={item.id}
								item={item}
								characters={characters}
								isStaff={isStaff}
								onError={setError}
							/>
						))}
					</ul>
				)}
			</section>

			{delivered.length > 0 && (
				<section className="space-y-2 border-t border-border/50 pt-4">
					<h3 className="text-sm font-semibold text-foreground">
						Já entregues{" "}
						<span className="ml-1 text-muted-foreground tabular-nums">
							{delivered.length}
						</span>
					</h3>
					<ul className="space-y-1.5">
						{delivered.map((item) => (
							<li
								key={item.id}
								className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-border/40 bg-background/30 p-2.5 text-xs text-muted-foreground"
							>
								<span className="[overflow-wrap:anywhere]">
									{lootLabel(item, item.quantity)}
								</span>
								<span className="inline-flex items-center gap-1.5 font-medium text-primary">
									<UserCheck className="size-3.5 shrink-0" aria-hidden />
									{item.claimedByCharacterName || "Personagem"}
								</span>
							</li>
						))}
					</ul>
				</section>
			)}
		</div>
	);
}

export function PartyLootDialog({ trigger }: PartyLootDialogProps = {}) {
	const [isOpen, setIsOpen] = useState(false);
	const pendingCount = useRPGStore(
		(state) => state.partyLoot.filter((item) => !item.isClaimed).length,
	);

	return (
		<Dialog open={isOpen} onOpenChange={setIsOpen}>
			<DialogTrigger
				render={
					trigger || (
						<Button
							type="button"
							variant="ghost"
							size="sm"
							className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
						>
							<Package className="h-3.5 w-3.5" />
							Mochila do Grupo
							{pendingCount > 0 && (
								<span className="rounded-full bg-primary/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary tabular-nums">
									{pendingCount}
								</span>
							)}
						</Button>
					)
				}
			/>

			<DialogContent
				data-party-loot=""
				closeButtonSize="icon-touch"
				className="flex max-h-[85dvh] flex-col overflow-hidden sm:max-w-2xl"
			>
				<DialogHeader className="shrink-0 pr-10">
					<DialogTitle className="flex items-center gap-2 font-display text-xl">
						<Package className="size-5 text-primary" aria-hidden />
						Mochila do Grupo
					</DialogTitle>
					<DialogDescription>
						O tesouro que ainda não tem dono. Ao entregar, vai direto para a
						ficha.
					</DialogDescription>
				</DialogHeader>
				{isOpen && <PartyLoot />}
			</DialogContent>
		</Dialog>
	);
}
