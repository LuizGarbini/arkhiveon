/**
 * Landing — hero centrado com brilho em dither ordenado (ref. Basedash) atrás
 * de uma prévia do painel da campanha, seções em painéis (ref. Blitz) e uma
 * chamada final com o mesmo brilho. Cores: tokens de impacto da marca.
 */

import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Check, Users } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { EfferdStickyFooter } from "@/components/efferd-sticky-footer";
import { DitherGlow } from "@/components/landing/dither-glow";
import { LandingProductPreview } from "@/components/landing/landing-product-preview";
import {
	freePlanFeatures,
	howItWorksSteps,
	longFormPricingCopy,
	pillars,
	proPlanFeatures,
} from "@/components/landing/landing-shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { useDocumentMetadata } from "@/hooks/use-document-metadata";
import { useAuth } from "@/lib/auth";
import { useRPGStore } from "@/lib/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
	component: LandingPage,
});

function LandingPage() {
	const { loading, session } = useAuth();
	const isAuthenticated = !!session;
	// Guardada neste aparelho: a página inicial não espera a campanha carregar.
	const table = useRPGStore((state) =>
		state.campaigns.find(({ id }) => id === state.activeCampaignId),
	);
	const featuresId = useId();
	const pricingId = useId();

	const [scrolled, setScrolled] = useState(false);

	useEffect(() => {
		const onScroll = () => setScrolled(window.scrollY > 48);
		onScroll();
		window.addEventListener("scroll", onScroll, { passive: true });
		return () => window.removeEventListener("scroll", onScroll);
	}, []);

	useDocumentMetadata(
		"Arkhiveon - O Grimório do seu RPG de Mesa",
		"VTT em tempo real, fichas de D&D 5e e Ordem Paranormal, mundos conectados e IA da Mesa em um único grimório digital.",
	);

	return (
		<div className="relative min-h-screen overflow-x-hidden bg-background text-foreground font-sans">
			{/* ── Fixed Header Spacer (prevents 80px layout jump on scroll) ── */}
			<div aria-hidden="true" className="h-20 w-full shrink-0" />

			{/* ── Floating Header Nav ── */}
			<header className="fixed inset-x-0 top-0 z-50 flex w-full justify-center px-6 pt-4 pointer-events-none">
				<div
					className={`pointer-events-auto mx-auto flex h-14 w-full items-center justify-between px-5 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
						scrolled
							? "max-w-3xl rounded-2xl bg-surface/85 shadow-[inset_0_0_0_1px_var(--surface-line),0_20px_40px_-24px_black] backdrop-blur-xl"
							: "max-w-5xl rounded-2xl border border-transparent bg-transparent"
					}`}
				>
					<Link
						to="/"
						className="flex min-h-[44px] items-center gap-2.5 rounded-lg px-1 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
					>
						<img
							src="/favicon.svg"
							alt=""
							className="h-6 w-6 shrink-0"
							draggable={false}
						/>
						<span className="font-display text-base font-bold tracking-[0.06em] text-foreground">
							Arkhiveon
						</span>
					</Link>

					<nav className="hidden md:flex items-center gap-7">
						<button
							type="button"
							onClick={() =>
								document
									.getElementById(featuresId)
									?.scrollIntoView({ behavior: "smooth" })
							}
							className="min-h-[44px] text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
						>
							Recursos
						</button>
						<button
							type="button"
							onClick={() =>
								document
									.getElementById(pricingId)
									?.scrollIntoView({ behavior: "smooth" })
							}
							className="min-h-[44px] text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
						>
							Planos
						</button>
					</nav>

					{!loading && (
						<div className="flex items-center gap-2">
							{isAuthenticated ? (
								<Link to="/dashboard">
									<Button size="sm" className="h-9 gap-2 px-4 font-bold">
										Abrir arquivo
										<ArrowUpRight className="h-3.5 w-3.5" />
									</Button>
								</Link>
							) : (
								<>
									<Link to="/auth" search={{ mode: "login" }}>
										<Button
											variant="ghost"
											size="sm"
											className="h-9 text-muted-foreground hover:text-foreground"
										>
											Entrar
										</Button>
									</Link>
									<Link to="/auth" search={{ mode: "register" }}>
										<Button size="sm" className="h-9 gap-1.5 px-4 font-bold">
											Criar conta
											<ArrowUpRight className="h-3.5 w-3.5" />
										</Button>
									</Link>
								</>
							)}
						</div>
					)}
				</div>
			</header>

			<main className="relative z-10">
				{/* ── Hero: texto centrado e o painel sobre o brilho em dither ── */}
				<section className="relative isolate w-full overflow-hidden pt-12 sm:pt-20">
					<div className="mx-auto flex w-full max-w-5xl flex-col items-center px-6 text-center">
						<span className="chip-tint h-7 gap-2 rounded-full px-3 text-xs">
							<span className="h-1.5 w-1.5 rounded-full bg-primary" />
							VTT · Fichas D&D 5e e Ordem · Mundos
						</span>

						<h1 className="mt-6 font-display text-[clamp(2.25rem,5.2vw,4rem)] leading-[1.02] font-black tracking-tight text-foreground">
							Sua campanha inteira,
							<br />
							<span className="bg-[linear-gradient(155deg,var(--impact-from),var(--impact-to))] bg-clip-text text-transparent">
								em um único grimório.
							</span>
						</h1>

						<p className="mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
							Mesa virtual em tempo real, fichas automatizadas, facções e notas
							de sessão conectadas. Para mestres e jogadores que não querem
							perder o fio da história entre uma semana e outra.
						</p>

						<div className="mt-8 flex flex-wrap items-center justify-center gap-3">
							{loading ? (
								<Button
									disabled
									size="lg"
									className="h-11 rounded-xl px-6 font-semibold"
								>
									Carregando...
								</Button>
							) : isAuthenticated && table ? (
								<Link
									to="/campaigns/$campaignId/vtt"
									params={{ campaignId: table.id }}
									className="max-w-full"
								>
									<Button
										size="lg"
										className="h-11 max-w-full gap-2 rounded-xl px-6 font-semibold active:scale-[0.98]"
									>
										<span className="truncate">
											Voltar à mesa: {table.name}
										</span>
										<ArrowUpRight className="h-4 w-4" />
									</Button>
								</Link>
							) : isAuthenticated ? (
								<Link to="/dashboard">
									<Button
										size="lg"
										className="h-11 gap-2 rounded-xl px-6 font-semibold active:scale-[0.98]"
									>
										Abrir meu grimório
										<ArrowUpRight className="h-4 w-4" />
									</Button>
								</Link>
							) : (
								<Link to="/auth" search={{ mode: "register" }}>
									<Button
										size="lg"
										className="h-11 gap-2 rounded-xl px-6 font-semibold active:scale-[0.98]"
									>
										Começar campanha grátis
										<ArrowUpRight className="h-4 w-4" />
									</Button>
								</Link>
							)}
							<a
								href="/vtt-v2.html?demonstracao"
								className={buttonVariants({
									variant: "outline",
									size: "lg",
									className:
										"h-11 rounded-xl px-6 font-semibold active:scale-[0.98]",
								})}
							>
								Jogar uma demonstração
							</a>
						</div>

						<div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[13px] text-muted-foreground">
							<span className="inline-flex items-center gap-1.5">
								<Check className="h-3.5 w-3.5 text-primary" />
								Sem cartão para começar
							</span>
							<span className="inline-flex items-center gap-1.5">
								<Check className="h-3.5 w-3.5 text-primary" />
								Convidados jogam grátis na mesa do Mestre
							</span>
						</div>
					</div>

					{/* O brilho nasce atrás do painel e sobe até os botões; o painel
					    é cortado reto no fim do hero, como na Basedash. No celular a
					    prévia não aparece: a janela do app não cabe bem em 390px. */}
					<div className="relative mt-16 hidden shadow-[inset_0_-1px_0_var(--surface-line)] sm:mt-24 sm:block">
						<DitherGlow
							className="absolute inset-x-[-12%] -top-12 -z-10 h-[600px] sm:-top-16 sm:h-[720px]"
							focusY={0.92}
							radiusX={0.58}
							radiusY={0.95}
							strength={1.4}
						/>
						<div className="mx-auto h-[600px] w-full max-w-6xl px-4 sm:h-[680px] sm:px-6">
							<LandingProductPreview />
						</div>
					</div>
				</section>

				{/* ── Pillars: Concrete Capabilities ── */}
				<section
					id={featuresId}
					className="w-full scroll-mt-24 px-6 py-20 sm:px-10 lg:px-20 lg:py-28"
				>
					<div className="mx-auto w-full max-w-5xl">
						<div className="mx-auto mb-14 flex max-w-3xl flex-col items-center text-center">
							<p className="text-sm font-semibold text-primary">
								Arquitetura de campanha
							</p>
							<h2 className="mt-3 text-balance font-display text-3xl leading-tight font-black text-foreground sm:text-5xl">
								Da preparação do Mestre ao combate na mesa.
							</h2>
							<p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
								Substitua dezenas de documentos soltos por ferramentas feitas
								especificamente para sessões de RPG ao vivo e campanhas longas.
							</p>
						</div>

						{/* Pilares sem painel (ref. Blitz): fio no topo, numeral grande,
						    título na fonte da marca. No hover o fio e o título ganham a cor. */}
						<div className="grid gap-x-10 gap-y-12 lg:grid-cols-3">
							{pillars.map(
								({ Icon, eyebrow, title, description, meta }, index) => (
									<article
										key={eyebrow}
										className="group relative flex flex-col border-t border-surface-line pt-6"
									>
										<span
											aria-hidden
											className="absolute inset-x-0 -top-px h-px origin-left scale-x-0 bg-primary transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] [@media(hover:hover)]:group-hover:scale-x-100"
										/>
										<div className="flex items-start justify-between gap-4">
											<div className="flex items-center gap-2.5 text-primary">
												<Icon className="h-5 w-5" />
												<span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
													{eyebrow}
												</span>
											</div>
											<span
												aria-hidden
												className="font-display text-4xl leading-none font-black text-foreground/10 tabular-nums transition-colors duration-300 [@media(hover:hover)]:group-hover:text-primary/40"
											>
												{String(index + 1).padStart(2, "0")}
											</span>
										</div>

										<h3 className="mt-5 text-balance font-display text-2xl leading-tight font-bold text-foreground transition-colors duration-200 [@media(hover:hover)]:group-hover:text-primary">
											{title}
										</h3>
										<p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
											{description}
										</p>

										<ul className="mt-5 flex flex-wrap gap-1.5">
											{meta.map((tag) => (
												<li key={tag} className="chip-neutral">
													{tag}
												</li>
											))}
										</ul>
									</article>
								),
							)}
						</div>

						{/* Como funciona: linha do tempo, sem caixa */}
						<div className="mt-24">
							<p className="text-sm font-semibold text-primary lg:text-center">
								Como funciona
							</p>
							<ol className="relative mt-10 grid gap-10 lg:grid-cols-3 lg:gap-8">
								<span
									aria-hidden
									className="absolute top-4 right-[16.66%] left-[16.66%] hidden h-px bg-linear-to-r from-primary/60 via-surface-line to-primary/60 lg:block"
								/>
								{howItWorksSteps.map((item) => (
									<li
										key={item.step}
										className="relative flex flex-col items-start gap-2 lg:items-center lg:text-center"
									>
										<span className="impact-fill relative flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold tabular-nums ring-8 ring-background">
											{item.step}
										</span>
										<h3 className="mt-3 font-display text-lg font-bold text-foreground">
											{item.title}
										</h3>
										<p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
											{item.description}
										</p>
										<p className="mt-1 text-xs font-semibold text-primary">
											{item.benefit}
										</p>
									</li>
								))}
							</ol>
						</div>
					</div>
				</section>

				{/* ── Pricing ── */}
				<section
					id={pricingId}
					className="w-full scroll-mt-24 px-6 py-20 sm:px-10 lg:px-20 lg:py-28"
				>
					<div className="mx-auto w-full max-w-6xl">
						{/* Título à esquerda e os dois planos em colunas (ref. do usuário),
						    sem caixa em volta: só um fio entre os planos e sobre a lista. */}
						<div className="grid gap-y-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-x-10">
							<div className="flex flex-col lg:py-7">
								<p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
									Planos e assinatura
								</p>
								<h2 className="mt-5 max-w-[14ch] text-balance font-display text-3xl font-black leading-[1.1] text-foreground sm:text-[44px]">
									{longFormPricingCopy.headline}
								</h2>
								<p className="mt-5 max-w-[42ch] text-[15px] leading-relaxed text-muted-foreground">
									{longFormPricingCopy.subline}
								</p>
							</div>
							<div className="grid sm:grid-cols-2">
								<PlanCard
									name="Free"
									price="R$ 0"
									period="sempre grátis"
									description={longFormPricingCopy.freeDescription}
									featuresLabel="Grátis, para sempre:"
									features={freePlanFeatures}
									isAuthenticated={isAuthenticated}
								/>
								<PlanCard
									name="Pro"
									price="R$ 19"
									period="por mês"
									description={longFormPricingCopy.proDescription}
									featuresLabel="Tudo do Free, e mais:"
									features={proPlanFeatures}
									isAuthenticated={isAuthenticated}
									highlight
								/>
							</div>
						</div>

						{/* Regra da Mesa Compartilhada: nota sob os planos, sem caixa */}
						<div className="mt-8 flex items-start gap-3.5 sm:items-center">
							<Users
								aria-hidden
								className="mt-0.5 h-5 w-5 shrink-0 text-primary sm:mt-0"
							/>
							<p className="text-sm leading-relaxed text-muted-foreground">
								<strong className="font-semibold text-foreground">
									Regra da Mesa Compartilhada:
								</strong>{" "}
								se o Mestre da campanha for Pro, todos os jogadores convidados
								usam fichas, itens e registros sem consumir o limite gratuito
								deles.
							</p>
						</div>
					</div>
				</section>

				{/* ── Chamada final: o mesmo brilho, agora subindo do rodapé ── */}
				<section className="relative isolate w-full overflow-hidden px-6 pt-20 pb-40 sm:pt-28 sm:pb-52">
					<DitherGlow
						className="absolute inset-x-0 bottom-0 -z-10 h-[62%]"
						focusY={1.15}
						radiusX={0.6}
						radiusY={0.85}
						strength={1.2}
					/>
					<div className="mx-auto flex max-w-2xl flex-col items-center text-center">
						<h2 className="font-display text-3xl font-black text-foreground sm:text-5xl">
							Sua próxima sessão começa aqui.
						</h2>
						<p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
							Crie o mundo, convide a mesa e chegue no dia do jogo com tudo no
							lugar. Leva menos de um minuto.
						</p>
						<div className="mt-8">
							{isAuthenticated ? (
								<Link to="/dashboard">
									<Button
										size="lg"
										className="h-11 gap-2 rounded-xl px-6 font-semibold active:scale-[0.98]"
									>
										Abrir meu grimório
										<ArrowUpRight className="h-4 w-4" />
									</Button>
								</Link>
							) : (
								<Link to="/auth" search={{ mode: "register" }}>
									<Button
										size="lg"
										className="h-11 gap-2 rounded-xl px-6 font-semibold active:scale-[0.98]"
									>
										Começar campanha grátis
										<ArrowUpRight className="h-4 w-4" />
									</Button>
								</Link>
							)}
						</div>
					</div>
				</section>
			</main>

			<EfferdStickyFooter />
		</div>
	);
}

// ─────────────────────────────────────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────────────────────────────────────

function PlanCard({
	name,
	price,
	period,
	description,
	featuresLabel,
	features,
	isAuthenticated,
	highlight = false,
}: {
	name: string;
	price: string;
	period: string;
	description: string;
	featuresLabel: string;
	features: string[];
	isAuthenticated: boolean;
	highlight?: boolean;
}) {
	const cta = isAuthenticated
		? highlight
			? { to: "/billing" as const, label: "Fazer upgrade para o Pro" }
			: { to: "/dashboard" as const, label: "Ir para o Dashboard" }
		: {
				to: "/auth" as const,
				label: highlight ? "Começar com Pro" : "Criar conta grátis",
			};

	// Coluna de uma grade: sem caixa própria. O Pro se destaca só pelo botão.
	return (
		<article
			className={cn(
				"flex flex-col",
				highlight && "border-t border-border/70 sm:border-t-0 sm:border-l",
			)}
		>
			<div className="flex flex-col p-6 sm:p-7">
				<h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
					{name}
				</h3>
				<p className="mt-5 flex items-baseline gap-2">
					<span className="font-display text-4xl leading-none font-black tabular-nums text-foreground">
						{price}
					</span>
					<span className="text-xs text-muted-foreground">/ {period}</span>
				</p>
				<p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:min-h-[4lh]">
					{description}
				</p>
				<Link
					to={cta.to}
					search={cta.to === "/auth" ? { mode: "register" } : undefined}
					className="mt-6 block w-full"
				>
					<Button
						variant={highlight ? "default" : "outline"}
						className="h-11 w-full rounded-lg text-[13px] font-semibold active:scale-[0.98]"
					>
						{cta.label}
					</Button>
				</Link>
			</div>
			<div className="flex-1 border-t border-border/70 p-6 sm:p-7">
				<p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
					{featuresLabel}
				</p>
				<ul className="mt-5 flex flex-col gap-3.5">
					{features.map((f) => (
						<li
							key={f}
							className="flex items-start gap-3 text-sm leading-snug text-foreground/90"
						>
							<Check
								aria-hidden
								className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
								strokeWidth={2}
							/>
							<span>{f}</span>
						</li>
					))}
				</ul>
			</div>
		</article>
	);
}
