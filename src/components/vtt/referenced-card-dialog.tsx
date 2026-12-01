import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { MentionedText } from "@/components/entity-mentions";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import {
	type ReferencedCard,
	readReferencedCards,
} from "@/lib/vtt/card-mentions";

export function ReferencedCardDialog({
	campaignId,
	cardId,
}: {
	campaignId: string;
	cardId: string;
}) {
	const navigate = useNavigate({ from: "/campaigns/$campaignId/vtt" });
	const [record, setRecord] = useState<ReferencedCard | null>();
	useEffect(() => {
		let active = true;
		void readReferencedCards(campaignId, { cardId })
			.then((cards) => {
				if (active) setRecord(cards[0] ?? null);
			})
			.catch(() => {
				if (active) setRecord(null);
			});
		return () => {
			active = false;
		};
	}, [campaignId, cardId]);
	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open)
					void navigate({
						search: (previous) => ({ ...previous, card: undefined }),
						replace: true,
					});
			}}
		>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Carta da cena</DialogTitle>
					<DialogDescription>
						{record?.scene_name ?? "Registro da campanha"}
					</DialogDescription>
				</DialogHeader>
				<p className="whitespace-pre-wrap text-sm leading-relaxed">
					{record ? (
						<MentionedText value={record.body ?? ""} />
					) : record === null ? (
						"Carta indisponível."
					) : (
						"Carregando carta…"
					)}
				</p>
				{record?.reveal_url && (
					<a
						href={record.reveal_url}
						target="_blank"
						rel="noopener noreferrer"
						className="inline-flex min-h-11 items-center text-sm text-primary underline"
					>
						Abrir anexo da pista
					</a>
				)}
			</DialogContent>
		</Dialog>
	);
}
