import { type ReactNode, useEffect, useState } from "react";
import { fetchVttV2Access, vttV1TablePath } from "@/lib/vtt/vtt-v2-access";

/**
 * Campanha pedida no endereço da Mesa V2. Sem `campanha` (demonstração da
 * landing ou editor solto, que não tocam em mesa nenhuma) não há o que barrar.
 */
export function studioGateCampaign(search: string): string | null {
	const campaign = new URLSearchParams(search).get("campanha");
	return campaign?.trim() ? campaign.trim() : null;
}

function leaveTo(path: string) {
	window.location.replace(path);
}

/**
 * Porta da Mesa V2: quem abre `/vtt-v2.html?campanha=...` sem a liberação do
 * Console Admin volta para a mesa V1 da mesma campanha.
 */
export function StudioAccessGate({
	children,
	search = window.location.search,
	onDenied = leaveTo,
}: {
	children: ReactNode;
	search?: string;
	onDenied?: (path: string) => void;
}) {
	const campaignId = studioGateCampaign(search);
	const [allowed, setAllowed] = useState<boolean | null>(null);

	// useEffect justificado: consulta a um sistema externo (RPC no banco) e
	// saída da página quando a resposta é não.
	useEffect(() => {
		if (!campaignId) return;
		let cancelled = false;
		void fetchVttV2Access(campaignId).then((enabled) => {
			if (cancelled) return;
			setAllowed(enabled);
			if (!enabled) onDenied(vttV1TablePath(campaignId));
		});
		return () => {
			cancelled = true;
		};
	}, [campaignId, onDenied]);

	if (!campaignId || allowed === true) return children;

	return (
		<main className="flex min-h-svh flex-col items-center justify-center gap-4 bg-background p-6 text-center">
			<output className="text-sm text-muted-foreground">
				{allowed === null ? "Abrindo a mesa…" : "Voltando para a sua mesa…"}
			</output>
			{allowed === false ? (
				<a
					href={vttV1TablePath(campaignId)}
					className="inline-flex min-h-[44px] items-center rounded-lg border border-border/70 bg-card-elevated px-4 text-sm font-medium text-foreground"
				>
					Ir para a mesa
				</a>
			) : null}
		</main>
	);
}
