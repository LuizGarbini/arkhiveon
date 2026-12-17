import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import type { CampaignMember } from "@/lib/store/types";
import { getSupabase } from "@/lib/supabase";
import { SecondGMControl } from "./vtt-second-gm-setting";

type OwnerAccess = {
	role: "owner";
	ownerId: string;
	assignedId: string | null;
	refresh: () => void;
};
export type VTTStaffAccess = OwnerAccess | { role: "editor" | "delegate" };

type Editor = Pick<CampaignMember, "userId" | "name" | "email"> & {
	role: "editor";
};

function OwnerControl({
	campaignId,
	campaignName,
	access,
	onRetry,
}: {
	campaignId: string;
	campaignName: string;
	access: OwnerAccess;
	onRetry: () => void;
}) {
	const [editors, setEditors] = useState<Editor[] | "error" | null>(null);
	// Só o titular, ao abrir este diálogo, consulta a lista da equipe.
	useEffect(() => {
		const request = new AbortController();
		async function read() {
			const client = getSupabase();
			if (!client) throw new Error();
			const { data, error } = await client
				.rpc("get_campaign_members", {
					p_campaign_id: campaignId,
				})
				.in("role", ["owner", "editor"])
				.abortSignal(request.signal);
			if (request.signal.aborted) return;
			if (
				error ||
				!data?.some(
					({ role, user_id }) => role === "owner" && user_id === access.ownerId,
				)
			)
				throw new Error();
			setEditors(
				data
					.filter(
						({ role, user_id }) =>
							role === "editor" && user_id !== access.ownerId,
					)
					.map(({ user_id, display_name, email }) => ({
						userId: user_id,
						name: display_name,
						email,
						role: "editor",
					})),
			);
		}
		void read().catch(() => {
			if (!request.signal.aborted) setEditors("error");
		});
		return () => request.abort();
	}, [campaignId, access.ownerId]);

	if (!editors)
		return (
			<output className="text-sm text-muted-foreground">
				Consultando co-mestres…
			</output>
		);
	if (
		editors === "error" ||
		(access.assignedId &&
			!editors.some(({ userId }) => userId === access.assignedId))
	) {
		return (
			<div className="space-y-2">
				<p role="alert" className="text-sm">
					Não foi possível confirmar a equipe da campanha.
				</p>
				<Button
					type="button"
					variant="secondary"
					size="touch"
					onClick={() => {
						access.refresh();
						onRetry();
					}}
				>
					Tentar novamente
				</Button>
			</div>
		);
	}
	if (!editors.length)
		return (
			<p className="text-sm text-muted-foreground">
				Para escolher um segundo mestre, adicione um co-mestre em Gerenciar
				jogadores na campanha.
			</p>
		);
	return (
		<SecondGMControl
			campaign={{ id: campaignId, name: campaignName, ownerId: access.ownerId }}
			members={editors}
			userId={access.assignedId}
			refresh={access.refresh}
		/>
	);
}

export function VTTStaffAccessDialog({
	access,
	campaignId,
	campaignName,
	onClose,
	onMasterLayer,
}: {
	access: VTTStaffAccess;
	campaignId: string;
	campaignName: string;
	onClose: () => void;
	onMasterLayer?: () => void;
}) {
	const [attempt, setAttempt] = useState(0);
	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
		>
			<DialogContent
				finalFocus={() =>
					document.querySelector<HTMLButtonElement>(
						'[data-slot="vtt-scene-header"] [aria-label="Mais opções da mesa"]',
					)
				}
				closeButtonSize="icon-touch"
				className="max-h-[90dvh] gap-4 overflow-y-auto [overflow-wrap:anywhere]"
			>
				<DialogHeader className="gap-2 text-left">
					<p className="pr-10 text-xs font-medium text-muted-foreground">
						{campaignName}
					</p>
					<DialogTitle className="pr-7 text-lg font-semibold leading-snug">
						{access.role === "owner"
							? "Mestres da mesa"
							: access.role === "delegate"
								? "Você é o segundo mestre"
								: "Você é co-mestre"}
					</DialogTitle>
					<DialogDescription className="text-base leading-relaxed sm:text-sm">
						{access.role === "owner"
							? "Como titular, você pode escolher um co-mestre para conduzir esta mesa com você e revogar o acesso a qualquer momento."
							: access.role === "delegate"
								? "Você pode conduzir cenas, controlar a névoa e ver peças secretas. Na campanha, seu papel continua sendo co-mestre."
								: "Você pode mover peças visíveis, abrir fichas e ajustar PV. Só o titular e o segundo mestre têm acesso à camada secreta."}
					</DialogDescription>
				</DialogHeader>
				{access.role === "owner" ? (
					<OwnerControl
						key={JSON.stringify([campaignId, attempt])}
						onRetry={() => setAttempt((n) => n + 1)}
						campaignId={campaignId}
						campaignName={campaignName}
						access={access}
					/>
				) : (
					access.role === "editor" && (
						<div className="space-y-1.5 rounded-xl border border-border/70 bg-card p-4">
							<h3 className="font-semibold">Como pedir acesso</h3>
							<p className="text-base leading-relaxed sm:text-sm text-muted-foreground">
								Peça ao titular para abrir{" "}
								<strong className="font-medium text-foreground">
									Mais opções da mesa → Segundo mestre do VTT
								</strong>
								, escolher seu e-mail e confirmar a mudança. A mesa atualiza
								automaticamente.
							</p>
						</div>
					)
				)}
				{access.role !== "editor" && onMasterLayer && (
					<Button
						type="button"
						size="touch"
						variant="secondary"
						className="h-auto min-h-11 whitespace-normal"
						onClick={() => {
							onClose();
							onMasterLayer();
						}}
					>
						Abrir camada do mestre em 2D
					</Button>
				)}
			</DialogContent>
		</Dialog>
	);
}
