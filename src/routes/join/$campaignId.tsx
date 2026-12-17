import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { InviteLetter } from "@/components/invite-letter";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useDocumentMetadata } from "@/hooks/use-document-metadata";
import { useAuth } from "@/lib/auth";
import { heroOf, openSeats } from "@/lib/hero-seats";
import { keepPendingInvite, takePendingInvite } from "@/lib/invite-link";
import {
	type JoinOutcome,
	joinCampaign,
	readLiveScene,
} from "@/lib/join-campaign";
import { useRPGStore } from "@/lib/store";

export const Route = createFileRoute("/join/$campaignId")({
	component: JoinCampaignPage,
});

function JoinCampaignPage() {
	const { campaignId } = Route.useParams();
	const { user, loading, signOut } = useAuth();
	const navigate = useNavigate();
	const toast = useToast();
	const [attempt, setAttempt] = useState(0);
	const [outcome, setOutcome] = useState<JoinOutcome | null>(null);
	const userId = user?.id;

	useDocumentMetadata("Convite para uma mesa - Arkhiveon", "", true);

	// Abrir o link já é o pedido de entrada: quem tem conta não confirma de novo.
	// biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` refaz o pedido
	useEffect(() => {
		if (loading || !userId) return;
		let left = false;
		async function enter() {
			takePendingInvite();
			const result = await joinCampaign(campaignId);
			if (left) return;
			setOutcome(result);
			if (result.status !== "joined") return;
			const [scene] = await Promise.all([
				readLiveScene(campaignId),
				useRPGStore
					.getState()
					.loadCampaigns()
					.then(() => useRPGStore.getState().switchCampaign(campaignId)),
			]);
			if (left) return;
			// Herói pronto à espera e nenhum seu: a escolha vem antes da mesa.
			const { characters, campaigns } = useRPGStore.getState();
			const masterId = campaigns.find(({ id }) => id === campaignId)?.ownerId;
			const choosing =
				result.role !== "owner" &&
				!heroOf(characters, userId) &&
				openSeats(characters, masterId).length > 0;
			// A carta já disse "Você está na mesa": nada cobre a chegada.
			if (scene && !choosing)
				void navigate({
					to: "/campaigns/$campaignId/vtt",
					params: { campaignId },
					replace: true,
				});
			else void navigate({ to: "/dashboard", replace: true });
		}
		void enter();
		return () => {
			left = true;
		};
	}, [loading, userId, campaignId, attempt, navigate]);

	function goToAuth(mode: "register" | "login") {
		keepPendingInvite(campaignId);
		void navigate({ to: "/auth", search: { mode } });
	}

	function retry() {
		setOutcome(null);
		setAttempt((count) => count + 1);
	}

	async function changeAccount() {
		const error = await signOut();
		if (error) {
			toast.error({ title: "Não foi possível sair da conta" });
			return;
		}
		useRPGStore.getState().clearLocalData();
		setOutcome(null);
	}

	async function copyEmail(email: string) {
		try {
			await navigator.clipboard.writeText(email);
			toast.success({
				title: "E-mail copiado",
				description: "Agora é só mandar para o mestre.",
			});
		} catch {
			toast.error({
				title: "Não foi possível copiar",
				description: "Selecione o e-mail na tela e copie.",
			});
		}
	}

	const home = (
		<Button
			type="button"
			size="touch"
			variant="ghost"
			onClick={() => void navigate({ to: "/dashboard", replace: true })}
		>
			Ir para o início
		</Button>
	);
	const tryAgain = (
		<Button type="button" size="touch" onClick={retry}>
			Tentar de novo
		</Button>
	);

	if (!loading && !user)
		return (
			<InviteLetter
				title="Você foi chamado para uma mesa"
				actions={
					<>
						<Button
							type="button"
							size="touch"
							onClick={() => goToAuth("register")}
						>
							Aceitar e criar conta
						</Button>
						<Button
							type="button"
							size="touch"
							variant="outline"
							onClick={() => goToAuth("login")}
						>
							Já tenho conta
						</Button>
					</>
				}
			>
				<p>
					Tem uma história esperando por você no Arkhiveon. A conta é grátis e
					você joga pelo navegador, no celular ou no computador.
				</p>
				<p>
					Use o{" "}
					<strong className="text-foreground">
						e-mail que o mestre convidou
					</strong>
					. O nome da campanha aparece assim que o convite for confirmado.
				</p>
			</InviteLetter>
		);

	if (outcome?.status === "joined")
		return (
			<InviteLetter live="status" title={outcome.campaignName}>
				<p>
					{outcome.role === "owner"
						? "Esta mesa é sua. Abrindo…"
						: outcome.role === "editor"
							? "Você está na mesa como co-mestre. Abrindo…"
							: "Você está na mesa. Abrindo…"}
				</p>
			</InviteLetter>
		);

	if (outcome?.status === "not-invited")
		return (
			<InviteLetter
				live="alert"
				title="Falta o mestre liberar seu e-mail"
				actions={
					<>
						{user?.email && (
							<Button
								type="button"
								size="touch"
								onClick={() => void copyEmail(user.email ?? "")}
							>
								Copiar meu e-mail
							</Button>
						)}
						<Button
							type="button"
							size="touch"
							variant="outline"
							onClick={retry}
						>
							Já fui convidado, tentar de novo
						</Button>
						<Button
							type="button"
							size="touch"
							variant="ghost"
							onClick={() => void changeAccount()}
						>
							Entrar com outro e-mail
						</Button>
						{home}
					</>
				}
			>
				<p>
					Este link só abre para e-mails convidados. Peça ao mestre para
					convidar o endereço da sua conta:
				</p>
				<p className="select-all rounded-xl border border-border/70 bg-background/60 px-3 py-3 font-semibold text-foreground [overflow-wrap:anywhere]">
					{user?.email}
				</p>
				<p>Se ele já convidou, confira se o link chegou inteiro.</p>
			</InviteLetter>
		);

	if (outcome?.status === "broken-link")
		return (
			<InviteLetter
				live="alert"
				title="Este link está incompleto"
				actions={home}
			>
				<p>Peça ao mestre para copiar e enviar o link da mesa outra vez.</p>
			</InviteLetter>
		);

	if (outcome?.status === "full")
		return (
			<InviteLetter
				live="alert"
				title="A mesa está cheia"
				actions={
					<>
						{tryAgain}
						{home}
					</>
				}
			>
				<p>
					Seu convite continua valendo. Peça ao mestre para abrir mais uma vaga
					e tente de novo.
				</p>
			</InviteLetter>
		);

	if (outcome?.status === "failed")
		return (
			<InviteLetter
				live="alert"
				title="Não foi possível abrir o convite"
				actions={
					<>
						{tryAgain}
						{home}
					</>
				}
			>
				<p>Confira sua conexão. O convite não foi perdido.</p>
			</InviteLetter>
		);

	return (
		<InviteLetter live="status" title="Abrindo seu convite…">
			<p>Estamos conferindo seu lugar na mesa.</p>
		</InviteLetter>
	);
}
