import { Crown, Wifi, WifiOff, X } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useTableConnection } from "@/lib/vtt/table-connection";
import { useVTTStore } from "@/lib/vtt/vtt-store";

/** Recarregar a página também tira o mestre da lista por alguns segundos. */
const MASTER_GRACE_MS = 10_000;

/** Mestre que estava aqui e não está mais. Só vale com a minha presença de pé. */
function useMasterAway(selfId: string | undefined, enabled: boolean) {
	const masterHere = useVTTStore((s) => s.onlineUsers.some((u) => u.isGM));
	const selfHere = useVTTStore((s) =>
		s.onlineUsers.some((u) => u.userId === selfId),
	);
	const seen = useRef(false);
	if (masterHere) seen.current = true;
	const missing = enabled && seen.current && selfHere && !masterHere;
	const [away, setAway] = useState(false);
	// Relógio: só a passagem do tempo separa uma recarga de uma saída.
	useEffect(() => {
		if (!missing) return;
		const timer = setTimeout(() => setAway(true), MASTER_GRACE_MS);
		return () => {
			clearTimeout(timer);
			setAway(false);
		};
	}, [missing]);
	return missing && away;
}

/**
 * Aviso de conexão da mesa: diz quando ninguém vê o que a pessoa faz, o que
 * aconteceu com o último movimento na volta e quando é o mestre que saiu.
 */
export function VTTConnectionNotice({
	reconnecting,
	selfId,
	isGM,
}: {
	reconnecting: boolean;
	selfId: string | undefined;
	isGM: boolean;
}) {
	const { lost, back, moveUndone, dismiss } = useTableConnection();
	const masterAway = useMasterAway(selfId, !isGM && !lost);
	const [hidden, setHidden] = useState(false);
	if (hidden && !masterAway) setHidden(false);

	// Sistema externo: a rede do navegador e o canal da mesa.
	useEffect(() => {
		const read = () =>
			useTableConnection
				.getState()
				.setLink(
					navigator.onLine === false
						? "offline"
						: reconnecting
							? "reconnecting"
							: "up",
				);
		read();
		window.addEventListener("online", read);
		window.addEventListener("offline", read);
		return () => {
			window.removeEventListener("online", read);
			window.removeEventListener("offline", read);
		};
	}, [reconnecting]);
	useEffect(() => () => useTableConnection.getState().reset(), []);

	if (lost)
		return (
			<Notice tone="warning" icon={<WifiOff />}>
				<strong className="font-semibold text-foreground">
					Você está sem conexão.
				</strong>{" "}
				A mesa não vê o que você faz agora.
			</Notice>
		);
	if (back)
		return (
			<Notice tone="good" icon={<Wifi />} onClose={dismiss}>
				<strong className="font-semibold text-foreground">
					{moveUndone
						? "Seu último movimento foi desfeito."
						: "Conexão de volta."}
				</strong>{" "}
				{moveUndone
					? "A rede falhou antes de salvar. Mova a peça de novo."
					: "A mesa está em dia."}
			</Notice>
		);
	if (masterAway && !hidden)
		return (
			<Notice tone="info" icon={<Crown />} onClose={() => setHidden(true)}>
				<strong className="font-semibold text-foreground">
					O mestre saiu da mesa.
				</strong>{" "}
				Aguardando ele voltar.
			</Notice>
		);
	return null;
}

function Notice({
	tone,
	icon,
	onClose,
	children,
}: {
	tone: "warning" | "good" | "info";
	icon: ReactNode;
	onClose?: () => void;
	children: ReactNode;
}) {
	return (
		<div
			role={tone === "warning" ? "alert" : "status"}
			data-slot="vtt-connection-notice"
			className={cn(
				"pointer-events-auto absolute top-[calc(7.5rem+env(safe-area-inset-top))] left-1/2 z-[60] flex min-h-11 w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 max-sm:right-3 max-sm:left-[4.5rem] max-sm:w-auto max-sm:translate-x-0 items-center gap-2.5 rounded-xl border bg-card-elevated/95 py-1 pl-3.5 text-sm text-muted-foreground shadow-lg backdrop-blur-md motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-2",
				tone === "warning" ? "border-destructive/50" : "border-border/70",
				onClose ? "pr-1" : "pr-3.5",
			)}
		>
			<span
				aria-hidden
				className={cn(
					"shrink-0 [&>svg]:size-4",
					tone === "warning" ? "text-destructive" : "text-primary",
				)}
			>
				{icon}
			</span>
			<p className="min-w-0 py-1 leading-snug">{children}</p>
			{onClose ? (
				<Button
					type="button"
					variant="ghost"
					size="icon-touch"
					aria-label="Fechar aviso"
					onClick={onClose}
					className="shrink-0"
				>
					<X aria-hidden />
				</Button>
			) : null}
		</div>
	);
}
