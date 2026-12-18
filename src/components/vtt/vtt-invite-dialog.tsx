import { lazy, Suspense } from "react";
import type { Campaign } from "@/lib/store/types";
import { refreshFeedMembers } from "@/lib/vtt/feed-sync";

const CampaignForm = lazy(() =>
	import("@/components/campaign-form").then((module) => ({
		default: module.CampaignForm,
	})),
);

/** A mesma janela de convite do painel, sem o mestre sair da mesa. */
export function VTTInviteDialog({
	campaign,
	onClose,
}: {
	campaign: Campaign;
	onClose: () => void;
}) {
	return (
		<Suspense fallback={null}>
			<CampaignForm
				open
				campaign={campaign}
				defaultTab="members"
				onOpenChange={(open) => {
					if (open) return;
					// Alguém pode ter entrado ou saído enquanto a janela estava aberta.
					void refreshFeedMembers(campaign.id);
					onClose();
				}}
			/>
		</Suspense>
	);
}
