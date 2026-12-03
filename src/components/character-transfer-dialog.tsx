import { ArrowRightLeft, CheckCircle2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/form-tabs";
import { Select } from "@/components/ui/select";
import type { Character } from "@/lib/store";
import { useRPGStore } from "@/lib/store";

interface CharacterTransferDialogProps {
	character: Character;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export function CharacterTransferDialog({
	character,
	open,
	onOpenChange,
}: CharacterTransferDialogProps) {
	const campaigns = useRPGStore((state) => state.campaigns);
	const activeCampaignId = useRPGStore((state) => state.activeCampaignId);
	const transferCharacterToCampaign = useRPGStore(
		(state) => state.transferCharacterToCampaign,
	);
	const targetCampaigns = campaigns.filter(
		(campaign) =>
			campaign.id !== activeCampaignId &&
			(campaign.myRole === "owner" || campaign.myRole === "editor"),
	);
	const [targetCampaignId, setTargetCampaignId] = useState("");
	const [isTransferring, setIsTransferring] = useState(false);
	const [transferStatus, setTransferStatus] = useState<
		"idle" | "success" | "error"
	>("idle");

	const [errorMessage, setErrorMessage] = useState("");
	const selectedCampaign =
		targetCampaigns.find((campaign) => campaign.id === targetCampaignId) ??
		targetCampaigns[0];

	async function handleTransfer() {
		if (!selectedCampaign || isTransferring) return;
		setIsTransferring(true);
		setTransferStatus("idle");
		try {
			const copied = await transferCharacterToCampaign(
				character.id,
				selectedCampaign.id,
			);
			if (!copied) throw new Error("A ficha não foi copiada.");
			setTransferStatus("success");
		} catch (error) {
			setErrorMessage(
				error instanceof Error
					? error.message
					: "Não foi possível copiar a ficha. Confira a conexão e as permissões da campanha.",
			);
			setTransferStatus("error");
		} finally {
			setIsTransferring(false);
		}
	}

	function handleOpenChange(nextOpen: boolean) {
		onOpenChange(nextOpen);
		if (nextOpen) {
			setTargetCampaignId("");
			setTransferStatus("idle");
		}
	}

	return (
		<Dialog open={open} onOpenChange={handleOpenChange}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle className="font-display text-lg">
						Transferir personagem
					</DialogTitle>
					<DialogDescription>
						Cria uma cópia da ficha em outra campanha e mantém a original.
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-4">
					<Field label="Campanha de destino">
						<Select
							value={selectedCampaign?.id ?? ""}
							aria-label="Campanha de destino"
							onChange={(event) => {
								setTargetCampaignId(event.target.value);
								setTransferStatus("idle");
							}}
							disabled={targetCampaigns.length === 0 || isTransferring}
						>
							{targetCampaigns.length === 0 ? (
								<option value="">
									Nenhuma outra campanha em que você seja mestre ou co-mestre
								</option>
							) : (
								targetCampaigns.map((campaign) => (
									<option key={campaign.id} value={campaign.id}>
										{campaign.name}
									</option>
								))
							)}
						</Select>
					</Field>

					<div className="rounded-xl border border-border/70 bg-card/60 p-4 text-[13px] leading-relaxed text-muted-foreground">
						<p className="font-semibold text-foreground">
							O que será levado para {selectedCampaign?.name ?? "a campanha"}:
						</p>
						<p className="mt-2">
							Os dados e o inventário acompanham a ficha. Itens sem vínculo
							compatível viram itens independentes no inventário, com os dados
							de arma disponíveis. Vínculos com entidades da campanha de origem
							ficam na ficha original.
						</p>
					</div>

					{transferStatus === "success" && (
						<div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[13px] text-emerald-200">
							<CheckCircle2 className="h-4 w-4" />
							Personagem transferido com sucesso.
						</div>
					)}
					{transferStatus === "error" && (
						<div
							role="alert"
							className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-[13px] text-destructive"
						>
							{errorMessage}
						</div>
					)}
				</div>

				<DialogFooter>
					<Button
						type="button"
						variant="ghost"
						onClick={() => handleOpenChange(false)}
						disabled={isTransferring}
					>
						Fechar
					</Button>
					<Button
						type="button"
						onClick={handleTransfer}
						disabled={
							!selectedCampaign ||
							isTransferring ||
							transferStatus === "success"
						}
						className="gap-2"
					>
						<ArrowRightLeft className="h-4 w-4" />
						{isTransferring ? "Transferindo..." : "Transferir"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
