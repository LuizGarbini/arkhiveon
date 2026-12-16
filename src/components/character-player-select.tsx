import { useEffect, useId, useState } from "react";
import {
	SelectContent,
	SelectItem,
	SelectRoot,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { showToast } from "@/components/ui/toast";
import { useAuth } from "@/lib/auth";
import {
	assignCharacterPlayer,
	type CampaignPlayer,
	loadCampaignPlayers,
} from "@/lib/character-player";
import { useRPGStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const MASTER = "master";

/**
 * O mestre escolhe quem joga com o personagem. Vale na hora: a pessoa passa a
 * mover a peça e a editar a ficha, sem mexer em cada peça da mesa.
 */
export function CharacterPlayerSelect({
	characterId,
	campaignId,
	className,
}: {
	characterId: string;
	campaignId: string;
	className?: string;
}) {
	const id = useId();
	const { user } = useAuth();
	const masterId = user?.id;
	const name = useRPGStore(
		(s) => s.characters.find((c) => c.id === characterId)?.characterName,
	);
	const owner = useRPGStore(
		(s) => s.characters.find((c) => c.id === characterId)?.createdBy,
	);
	const isMaster = useRPGStore(
		(s) => s.campaigns.find((c) => c.id === campaignId)?.ownerId === masterId,
	);
	const [players, setPlayers] = useState<CampaignPlayer[]>();
	const [failed, setFailed] = useState(false);
	const [attempt, setAttempt] = useState(0);
	const [saving, setSaving] = useState<string | null>(null);

	// Leitura externa: a equipe da campanha não vive na store.
	// biome-ignore lint/correctness/useExhaustiveDependencies: attempt repete a leitura
	useEffect(() => {
		if (!isMaster) return;
		let current = true;
		loadCampaignPlayers(campaignId).then(
			(list) => {
				if (current) setPlayers(list);
			},
			() => {
				if (current) setFailed(true);
			},
		);
		return () => {
			current = false;
		};
	}, [campaignId, isMaster, attempt]);

	if (!isMaster || !masterId || !name) return null;

	const value = saving ?? (owner && owner !== masterId ? owner : MASTER);
	const labelOf = (key: unknown) =>
		key === MASTER
			? "Só o mestre"
			: (players?.find(({ userId }) => userId === key)?.name ??
				(players ? "Alguém que saiu da campanha" : "Carregando…"));

	async function choose(next: string | null) {
		if (!next || !masterId || saving || next === value) return;
		setSaving(next);
		try {
			await assignCharacterPlayer(
				characterId,
				next === MASTER ? null : next,
				masterId,
			);
			showToast("success", {
				title:
					next === MASTER
						? `${name} voltou para o mestre`
						: `${labelOf(next)} joga com ${name}`,
				description:
					next === MASTER
						? undefined
						: "Já pode mover a peça e editar a ficha.",
			});
		} catch (cause) {
			showToast("error", {
				title:
					cause instanceof Error
						? cause.message
						: "Não foi possível trocar quem joga.",
			});
		} finally {
			setSaving(null);
		}
	}

	return (
		<div className={cn("flex items-center gap-3", className)}>
			<label
				htmlFor={id}
				className="shrink-0 text-xs font-medium text-muted-foreground"
			>
				Quem joga
			</label>
			{failed ? (
				<button
					type="button"
					id={id}
					onClick={() => {
						setFailed(false);
						setAttempt((value) => value + 1);
					}}
					className="min-h-11 flex-1 cursor-pointer text-left text-sm text-primary outline-none focus-visible:ring-2 focus-visible:ring-primary"
				>
					Buscar os jogadores de novo
				</button>
			) : players && !players.length && value === MASTER ? (
				<p className="flex min-h-11 flex-1 items-center text-sm text-muted-foreground">
					Convide um jogador para entregar a ficha.
				</p>
			) : (
				<SelectRoot
					value={value}
					disabled={!players || saving !== null}
					onValueChange={(next) => void choose(next)}
				>
					<SelectTrigger
						id={id}
						aria-label={`Quem joga com ${name}`}
						className="min-h-11 min-w-0 flex-1"
					>
						<SelectValue>{labelOf}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={MASTER}>Só o mestre</SelectItem>
						{players?.map((player) => (
							<SelectItem key={player.userId} value={player.userId}>
								{player.name}
							</SelectItem>
						))}
					</SelectContent>
				</SelectRoot>
			)}
		</div>
	);
}
