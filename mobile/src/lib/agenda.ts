export const DIAS = [
	{ curto: "dom", longo: "domingo" },
	{ curto: "seg", longo: "segunda" },
	{ curto: "ter", longo: "terça" },
	{ curto: "qua", longo: "quarta" },
	{ curto: "qui", longo: "quinta" },
	{ curto: "sex", longo: "sexta" },
	{ curto: "sáb", longo: "sábado" },
] as const;

export const HORAS = [14, 16, 18, 19, 20, 21] as const;

const MESES = [
	"jan",
	"fev",
	"mar",
	"abr",
	"mai",
	"jun",
	"jul",
	"ago",
	"set",
	"out",
	"nov",
	"dez",
];

export type Ritmo =
	| { tipo: "fixo"; dia: number; hora: number }
	| { tipo: "livre" };

const inicioDoDia = (d: Date) =>
	new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Dias de calendário entre duas datas (imune a horário de verão). */
export function diasEntre(de: Date, ate: Date): number {
	return Math.round(
		(inicioDoDia(ate).getTime() - inicioDoDia(de).getTime()) / 86_400_000,
	);
}

export function proximaSessao(ritmo: Ritmo | null, agora: Date): Date | null {
	if (ritmo?.tipo !== "fixo") return null;
	const faltam = (ritmo.dia - agora.getDay() + 7) % 7;
	const data = new Date(
		agora.getFullYear(),
		agora.getMonth(),
		agora.getDate() + faltam,
		ritmo.hora,
	);
	if (data <= agora) data.setDate(data.getDate() + 7);
	return data;
}

export function contagem(data: Date, agora: Date): string {
	const dias = diasEntre(agora, data);
	if (dias === 0) return "É hoje";
	if (dias === 1) return "É amanhã";
	return `Faltam ${dias} dias`;
}

export function dataPorExtenso(data: Date): string {
	return `${DIAS[data.getDay()].longo}, ${data.getDate()} de ${MESES[data.getMonth()]}, ${data.getHours()}h`;
}

export function dataCurta(ms: number): string {
	const d = new Date(ms);
	return `${d.getDate()} ${MESES[d.getMonth()]}`;
}

/** Quantos registros em cada um dos últimos 7 dias; o último é hoje. */
export function ultimosSeteDias(
	momentos: readonly number[],
	agora: Date,
): { dia: string; total: number }[] {
	return Array.from({ length: 7 }, (_, i) => {
		const data = new Date(
			agora.getFullYear(),
			agora.getMonth(),
			agora.getDate() - (6 - i),
		);
		return {
			dia: DIAS[data.getDay()].curto,
			total: momentos.filter((m) => diasEntre(new Date(m), data) === 0).length,
		};
	});
}
