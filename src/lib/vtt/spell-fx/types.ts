/**
 * Um efeito de magia é uma função do tempo que desenha numa "pena". A mesa 3D
 * e a planta 2D têm penas diferentes e recebem o mesmo desenho, então as duas
 * mostram a mesma magia sem manter duas coreografias.
 *
 * Medidas em casas da grade: x e z no plano do mapa, y para cima.
 */
export type FxPoint = readonly [x: number, y: number, z: number];
/** Vermelho, verde e azul de 0 a 1, em sRGB. */
export type FxColor = readonly [r: number, g: number, b: number];

/**
 * `fire` é bola de chama; `flame`, língua em pé que lambe para cima. `void`
 * cobre de escuro o que está atrás e só acende a borda.
 */
export type FxBlobLook = "soft" | "spark" | "fire" | "mist" | "void" | "flame";

export interface FxPen {
	/** Mancha voltada para a câmera. `age` (0 a 1) desfaz fogo e névoa. */
	blob(
		at: FxPoint,
		radius: number,
		color: FxColor,
		alpha: number,
		look?: FxBlobLook,
		age?: number,
		seed?: number,
	): void;
	/**
	 * Linha luminosa. A largura vai de `from` no primeiro ponto a `to` no último.
	 * `matte` troca a luz por matéria: fio, corrente e sombra cobrem o piso.
	 */
	stroke(
		points: readonly FxPoint[],
		from: number,
		to: number,
		color: FxColor,
		alpha: number,
		matte?: boolean,
	): void;
	/** Anel ou setor rente ao chão. `inner` e `outer` são raios; ângulos em radianos. */
	ground(
		at: FxPoint,
		inner: number,
		outer: number,
		color: FxColor,
		alpha: number,
		options?: { angle?: number; spread?: number; shade?: boolean },
	): void;
	/** Face convexa translúcida (cristal, placa). */
	face(
		points: readonly FxPoint[],
		color: FxColor,
		alpha: number,
		edge?: number,
	): void;
}

export type FxScene = {
	origin: FxPoint;
	/** Só alvos que esta pessoa pode ver. */
	targets: readonly FxPoint[];
	/** Mesma semente em todos os aparelhos: o desenho sai igual. */
	seed: number;
	/** Quantos projéteis a magia confirmou. Sem isso, um por alvo. */
	projectiles?: number;
	/** Só existe depois de a mesa validar o destino. */
	destination?: FxPoint;
	tone?: SpellTone;
};

export const SPELL_FAMILIES = [
	"beam",
	"burst",
	"volley",
	"cone",
	"heal",
	"teleport",
	"ward",
	"field",
	"bolt",
	"wall",
	"summon",
	"boon",
	"hex",
	"sense",
	"shift",
] as const;
export type SpellFamily = (typeof SPELL_FAMILIES)[number];

export const SPELL_TONES = [
	"arcane",
	"fire",
	"cold",
	"lightning",
	"acid",
	"poison",
	"radiant",
	"necrotic",
	"nature",
] as const;
export type SpellTone = (typeof SPELL_TONES)[number];

export type SpellFx = {
	label: string;
	family: SpellFamily | "generic";
	/** As quatro escolhas que fazem uma direção ser diferente da outra. */
	form: string;
	trajectory: string;
	impact: string;
	persistence: string;
	duration: (scene: FxScene) => number;
	/** Instante que resume a magia quando o movimento está reduzido. */
	still: (scene: FxScene) => number;
	draw: (pen: FxPen, scene: FxScene, time: number) => void;
};
