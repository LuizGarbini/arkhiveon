import {
	ArrowLeft,
	ArrowRight,
	BookOpen,
	Box,
	Check,
	DoorOpen,
	Download,
	Eye,
	Layers3,
	Map as MapIcon,
	Sparkles,
	Sprout,
	X,
} from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import exampleArt from "./cidade-gotica.jpg";
import type { StudioMap } from "./studio-model";

export const GUIDE_SEEN = "arkhiveon-map-studio-guide-seen";

export const GUIDE_STEPS = [
	{
		id: "room",
		Icon: MapIcon,
		title: "Construa a primeira sala",
		instruction:
			"Ative Sala e arraste na grade. Um toque também cria uma sala pequena, com piso, paredes e porta.",
		tip: "Fora do guia, Novo mapa deixa você começar em branco, abrir um modelo do catálogo ou importar uma imagem.",
		action: "Desenhar sala",
	},
	{
		id: "terrain",
		Icon: Sprout,
		title: "Pinte o terreno",
		instruction:
			"Pinte um pouco de grama ao redor da sala ou escolha pedra, madeira, terra ou água.",
		tip: "Use Parede, Porta e Borracha para editar casas da grade. Desfazer e Refazer recuperam seus últimos ajustes.",
		action: "Pintar grama",
	},
	{
		id: "objects",
		Icon: Box,
		title: "Decore com a biblioteca",
		instruction:
			"Busque uma peça ou escolha uma coleção. Selecione o objeto e toque no mapa para colocá-lo.",
		tip: "Quando terminar de colocar, selecione o objeto para arrastar, girar ou mudar seu tamanho.",
		action: "Abrir biblioteca",
	},
	{
		id: "effects",
		Icon: Sparkles,
		title: "Dê movimento ao mapa",
		instruction:
			"Escolha um efeito. Para água, lava, bruma, brasas, chuva ou neve, marque pelo menos três pontos e aplique. Para a arandela, escolha um ponto.",
		tip: "Os ajustes de intensidade e velocidade ficam na seleção do efeito. Você também pode pausar as animações na barra do mapa.",
		action: "Escolher um efeito",
	},
	{
		id: "layers",
		Icon: Layers3,
		title: "Controle o que aparece",
		instruction:
			"Selecione um objeto ou efeito em Camadas, abra Mais opções e marque Só o mestre vê.",
		tip: "Mude a peça entre objetos e acima dos tokens, ou use o ícone de olho para alternar a visibilidade de uma camada inteira.",
		action: "Ver camadas",
	},
	{
		id: "doors",
		Icon: DoorOpen,
		title: "Conecte outro local",
		instruction:
			"Marque uma entrada no mapa e escolha um destino. Quando a porta estiver pronta, clique nela para visitar o local e use a saída para voltar.",
		tip: "Você pode ligar uma rua ao interior de uma casa, uma taverna à adega ou criar passagens entre seus próprios mapas.",
		action: "Marcar entrada",
	},
	{
		id: "player",
		Icon: Eye,
		title: "Veja como jogador",
		instruction:
			"Abra a Visão de jogador e clique no mapa ou use as setas para mover o token de teste. Compare o que aparece com o modo Editor.",
		tip: "Use os controles da mesa para ajustar o zoom e a grade enquanto analisa a cena.",
		action: "Abrir visão de jogador",
	},
	{
		id: "finish",
		Icon: Download,
		title: "Guarde ou exporte a cena",
		instruction:
			"Guarde o mapa de treino para continuar editando ou baixe um PNG para compartilhar a imagem da cena.",
		tip: "Meus mapas reúne os rascunhos neste navegador. A imagem exportada é estática.",
		action: "Baixar PNG de teste",
	},
] as const;

export type GuideStep = (typeof GUIDE_STEPS)[number]["id"];

export function hasPracticed(
	step: GuideStep,
	map: StudioMap,
	{ visited, previewed }: { visited: boolean; previewed: boolean },
) {
	switch (step) {
		case "room":
			return (
				Object.values(map.tiles).includes("wall") &&
				Object.values(map.tiles).includes("door")
			);
		case "terrain":
			return Object.values(map.tiles).some(
				(tile) =>
					tile === "grass" ||
					tile === "wood" ||
					tile === "water" ||
					tile === "dirt",
			);
		case "objects":
			return map.props.length > 0;
		case "effects":
			return map.effects.length > 0;
		case "layers":
			return [...map.props, ...map.effects].some(
				({ audience }) => audience === "gm",
			);
		case "doors":
			return visited;
		case "player":
			return previewed;
		case "finish":
			return true;
	}
}

export function GuideInvitation({
	onStart,
	onDismiss,
	ready,
}: {
	onStart: () => void;
	onDismiss: () => void;
	ready: boolean;
}) {
	const titleId = useId();
	return (
		<section
			className="studio-guide studio-guide-invitation"
			aria-labelledby={titleId}
		>
			<img className="studio-guide-art" src={exampleArt} alt="" />
			<div className="studio-guide-icon">
				<BookOpen size={21} />
			</div>
			<div className="studio-guide-copy">
				<h2 id={titleId}>Crie seu primeiro mapa</h2>
				<p>
					Construa uma sala, decore, adicione efeitos e explore a cena em um
					mapa de treino.
				</p>
			</div>
			<Button type="button" size="touch" disabled={!ready} onClick={onStart}>
				Começar tutorial <ArrowRight />
			</Button>
			<Button
				type="button"
				size="icon-touch"
				variant="ghost"
				aria-label="Dispensar convite do tutorial"
				onClick={onDismiss}
			>
				<X />
			</Button>
		</section>
	);
}

export function GuidePanel({
	index,
	complete,
	cue,
	actionLabel,
	onAction,
	onStep,
	onExit,
	onKeep,
}: {
	index: number;
	complete: boolean;
	cue?: string;
	actionLabel?: string;
	onAction: (step: GuideStep) => void;
	onStep: (index: number) => void;
	onExit: () => void;
	onKeep: () => void;
}) {
	const titleId = useId();
	const step = GUIDE_STEPS[index];
	const { Icon } = step;
	const last = step.id === "finish";
	return (
		<section
			className="studio-guide studio-guide-panel"
			aria-labelledby={titleId}
		>
			<div className="studio-guide-content">
				<div className="studio-guide-icon">
					<Icon size={21} />
				</div>
				<div className="studio-guide-copy" aria-live="polite">
					<p className="studio-guide-progress">
						Tutorial do mapa{" "}
						<span>
							· {index + 1} de {GUIDE_STEPS.length}
						</span>
					</p>
					<h2 id={titleId} data-guide-heading tabIndex={-1}>
						{step.title}
					</h2>
					<p>
						{complete && !last
							? "Etapa concluída. Avance quando estiver pronto."
							: (cue ?? step.instruction)}
					</p>
					{!complete || last ? (
						<details className="studio-guide-extra-tip">
							<summary>Ver dica</summary>
							<p className="studio-guide-tip">{step.tip}</p>
						</details>
					) : null}
				</div>
				<Button
					type="button"
					size="icon-touch"
					variant="ghost"
					className="studio-guide-close"
					aria-label="Sair do tutorial"
					onClick={onExit}
				>
					<X />
				</Button>
			</div>
			<div className="studio-guide-track" aria-hidden="true">
				{GUIDE_STEPS.map(({ id }, i) => (
					<span key={id} data-active={i <= index} />
				))}
			</div>
			<div className="studio-guide-actions">
				<Button
					type="button"
					size="touch"
					variant="outline"
					onClick={() => onAction(step.id)}
				>
					{actionLabel ?? step.action}
				</Button>
				<div>
					{index > 0 && (
						<Button
							type="button"
							size="icon-touch"
							variant="ghost"
							aria-label="Etapa anterior"
							onClick={() => onStep(index - 1)}
						>
							<ArrowLeft />
						</Button>
					)}
					{last ? (
						<>
							<Button
								type="button"
								size="touch"
								variant="ghost"
								onClick={onExit}
							>
								Voltar ao meu mapa
							</Button>
							<Button
								type="button"
								size="touch"
								data-guide-highlight="control"
								data-guide-advance
								onClick={onKeep}
							>
								<Check /> Guardar mapa
							</Button>
						</>
					) : (
						<Button
							type="button"
							size="touch"
							variant={complete ? "default" : "ghost"}
							data-guide-highlight={complete ? "control" : undefined}
							data-guide-advance={complete || undefined}
							onClick={() => onStep(index + 1)}
						>
							{complete ? "Próxima etapa" : "Pular etapa"} <ArrowRight />
						</Button>
					)}
				</div>
			</div>
		</section>
	);
}
