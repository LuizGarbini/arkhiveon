import bosqueCover from "@/components/vtt-v2/catalog-art/bosque-capa.webp";
import bosque from "@/components/vtt-v2/catalog-art/bosque-hd.webp";
import fortalezaCover from "@/components/vtt-v2/catalog-art/fortaleza-capa.webp";
import fortaleza from "@/components/vtt-v2/catalog-art/fortaleza-hd.webp";
import laboratorioCover from "@/components/vtt-v2/catalog-art/laboratorio-capa.webp";
import laboratorio from "@/components/vtt-v2/catalog-art/laboratorio-hd.webp";
import oasisCover from "@/components/vtt-v2/catalog-art/oasis-capa.webp";
import oasis from "@/components/vtt-v2/catalog-art/oasis-hd.webp";
import reservatorioCover from "@/components/vtt-v2/catalog-art/reservatorio-capa.webp";
import reservatorio from "@/components/vtt-v2/catalog-art/reservatorio-hd.webp";
import salaoCover from "@/components/vtt-v2/catalog-art/salao-capa.webp";
import salao from "@/components/vtt-v2/catalog-art/salao-hd.webp";
import volcanoCover from "@/components/vtt-v2/catalog-art/vulcao-capa.webp";
import volcano from "@/components/vtt-v2/catalog-art/vulcao-hd.webp";
import {
	createCryptTable,
	createTavernTable,
	createTowerTable,
	type StudioTableScene,
} from "@/components/vtt-v2/studio-table-model";
import type { VTTAmbience } from "@/lib/vtt/ambience-audio";
import type { VTTWall } from "@/lib/vtt/walls";

export type ReadyMapGroup = "playable" | "beta";

/** Um mapa que a mesa entrega pronto em "Nova cena". */
export interface ReadyMap {
	id: string;
	name: string;
	description: string;
	group: ReadyMapGroup;
	/** Imagem pequena do cartão. */
	cover: string;
	/** Arte inteira, enviada para a campanha quando a cena é criada. */
	image: string;
	/** Tamanho da cena em pixels de mesa. */
	width: number;
	height: number;
	/** Casas de largura e altura que a arte foi desenhada para ter. */
	columns: number;
	rows: number;
	ambience?: VTTAmbience;
	/** Paredes e portas que já vêm no mapa (o id é trocado ao criar). */
	walls: () => VTTWall[];
}

function fromTable(
	id: string,
	table: () => StudioTableScene,
	description: string,
): ReadyMap {
	const scene = table();
	return {
		id,
		name: scene.title,
		description,
		group: "playable",
		cover: scene.image,
		image: scene.image,
		width: scene.width,
		height: scene.height,
		columns: Math.round(scene.width / scene.cell),
		rows: Math.round(scene.height / scene.cell),
		ambience: scene.ambiencePreset,
		walls: () => table().walls,
	};
}

function painted(
	id: string,
	name: string,
	description: string,
	image: string,
	cover: string,
): ReadyMap {
	return {
		id,
		name,
		description,
		group: "beta",
		cover,
		image,
		width: 1536,
		height: 1024,
		columns: 30,
		rows: 20,
		walls: () => [],
	};
}

/**
 * Mapas próprios do Arkhiveon. Os "prontos para jogar" trazem paredes e
 * portas; os do editor Beta são arte pintada, sem paredes ainda.
 */
export const READY_MAPS: readonly ReadyMap[] = [
	fromTable(
		"estalagem",
		createTavernTable,
		"Salão da lareira, despensa e quarto de hóspedes.",
	),
	fromTable(
		"cripta",
		createCryptTable,
		"Vestíbulo, galeria e salão funerário.",
	),
	fromTable(
		"torre",
		createTowerTable,
		"Torre de vigia com quartel e salão. Planta de Chris Wilson (CC0).",
	),
	painted(
		"ponte-obsidiana",
		"Ponte de Obsidiana",
		"Uma ponte sobre um rio de lava, com brasas subindo pela caverna.",
		volcano,
		volcanoCover,
	),
	painted(
		"fortaleza-vigilia",
		"Fortaleza da Vigília",
		"Pátio nas falésias com entradas para o salão e o reservatório.",
		fortaleza,
		fortalezaCover,
	),
	painted(
		"salao-vigilia",
		"Salão do Trono",
		"Nave de pedra, aposentos laterais e um trono ao fundo.",
		salao,
		salaoCover,
	),
	painted(
		"reservatorio-vigilia",
		"Reservatório da Fortaleza",
		"Uma cisterna antiga com passarelas, arcos e comportas.",
		reservatorio,
		reservatorioCover,
	),
	painted(
		"bosque-folhas",
		"Bosque das Folhas Mortas",
		"Trilhas de outono, chuva e uma árvore caída sobre o riacho.",
		bosque,
		bosqueCover,
	),
	painted(
		"oasis-aurora",
		"Oásis da Aurora",
		"Piscinas turquesa, ruínas e tendas de uma rota de caravanas.",
		oasis,
		oasisCover,
	),
	painted(
		"observatorio-mares",
		"Observatório das Marés",
		"Uma câmara circular com instrumentos e aposentos de estudiosos.",
		laboratorio,
		laboratorioCover,
	),
];

const BETA_KEY = "arkhiveon:vtt-beta-maps";

/** Se o mestre quer ver os mapas do editor Beta em "Nova cena". */
export function readBetaMapsPreference(): boolean {
	try {
		return localStorage.getItem(BETA_KEY) !== "off";
	} catch {
		return true;
	}
}

export function saveBetaMapsPreference(show: boolean) {
	try {
		localStorage.setItem(BETA_KEY, show ? "on" : "off");
	} catch {
		// Sem armazenamento local, a escolha vale só nesta abertura.
	}
}

/** Paredes com ids novos, prontas para a cena que vai nascer. */
export function freshWalls(map: ReadyMap): VTTWall[] {
	return map.walls().map((wall) => ({ ...wall, id: crypto.randomUUID() }));
}
