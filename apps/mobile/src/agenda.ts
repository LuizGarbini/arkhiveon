import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "./backend";
import { useCampaign } from "./campaign";

/** Dia fixo da semana, ou uma data só. O horário é o do relógio da mesa. */
export type Agenda =
	| { weekday: number; time: string }
	| { date: string; time: string };

/** O que o app guarda em `campaigns.data`: o mestre grava, a mesa toda lê. */
export type CampaignData = {
	agenda?: Agenda | null;
	firstRoll?: number;
};

export const weekdays = [
	"domingo",
	"segunda",
	"terça",
	"quarta",
	"quinta",
	"sexta",
	"sábado",
];
const months = [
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

/** Uma sessão ainda conta como "agora" por quatro horas. */
const sessionLength = 4 * 60 * 60_000;

function readData(raw: unknown): CampaignData {
	if (!raw || typeof raw !== "object") return {};
	const { agenda, firstRoll } = raw as Record<string, unknown>;
	const data: CampaignData = {};
	if (typeof firstRoll === "number") data.firstRoll = firstRoll;
	if (agenda && typeof agenda === "object") {
		const { weekday, date, time } = agenda as Record<string, unknown>;
		if (typeof time === "string" && /^\d{2}:\d{2}$/.test(time)) {
			if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date))
				data.agenda = { date, time };
			else if (typeof weekday === "number" && weekdays[weekday])
				data.agenda = { weekday, time };
		}
	}
	return data;
}

/** Próximo dia da semana naquele horário. Começa na semana passada: a sessão de ontem à noite pode não ter acabado. */
export function upcoming(weekday: number, time: string, now: Date): Date {
	const [hour = 0, minute = 0] = time.split(":").map(Number);
	const day = new Date(
		now.getFullYear(),
		now.getMonth(),
		now.getDate() + ((weekday - now.getDay() + 7) % 7) - 7,
		hour,
		minute,
	);
	while (day.getTime() + sessionLength < now.getTime())
		day.setDate(day.getDate() + 7);
	return day;
}

export function nextSession(
	agenda: Agenda | null | undefined,
	now: Date,
): Date | null {
	if (!agenda) return null;
	if ("weekday" in agenda) return upcoming(agenda.weekday, agenda.time, now);
	const day = new Date(`${agenda.date}T${agenda.time}:00`);
	return day.getTime() + sessionLength < now.getTime() ? null : day;
}

export const isoDay = (day: Date) =>
	[day.getFullYear(), day.getMonth() + 1, day.getDate()]
		.map((part) => String(part).padStart(2, "0"))
		.join("-");

export const hourLabel = (time: string) =>
	time.replace(/^0/, "").replace(":00", "h").replace(":", "h");

export function countdown(day: Date, now: Date): string {
	if (day.getTime() <= now.getTime()) return "É agora";
	const midnight = (date: Date) =>
		new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
	const days = Math.round((midnight(day) - midnight(now)) / 86_400_000);
	return days === 0
		? "É hoje"
		: days === 1
			? "É amanhã"
			: `Faltam ${days} dias`;
}

export function dayLabel(day: Date): string {
	const time = `${String(day.getHours()).padStart(2, "0")}:${String(day.getMinutes()).padStart(2, "0")}`;
	return `${weekdays[day.getDay()]?.slice(0, 3)}, ${day.getDate()} ${months[day.getMonth()]} · ${hourLabel(time)}`;
}

export function useCampaignData() {
	const client = useQueryClient();
	const { active } = useCampaign();
	const id = active?.id;
	const key = ["campaign-data", id];
	const query = useQuery({
		queryKey: key,
		enabled: Boolean(id),
		queryFn: async () => {
			const { data, error } = await db()
				.from("campaigns")
				.select("data")
				.eq("id", id ?? "")
				.maybeSingle();
			if (error) throw error;
			return readData(data?.data);
		},
	});
	return {
		data: query.data,
		/** Muda a cada volta ao app: a contagem de dias não fica parada em ontem. */
		checkedAt: query.dataUpdatedAt,
		/** Junta ao que já está gravado, para não apagar o que outra tela salvou. */
		async save(patch: CampaignData) {
			if (!id) throw new Error("Escolha uma campanha primeiro.");
			const current = await db()
				.from("campaigns")
				.select("data")
				.eq("id", id)
				.single();
			if (current.error) throw current.error;
			const before = current.data.data;
			const next = {
				...(before && typeof before === "object" && !Array.isArray(before)
					? before
					: {}),
				...patch,
			};
			const { data, error } = await db()
				.from("campaigns")
				.update({ data: next })
				.eq("id", id)
				.select("id");
			if (error) throw error;
			if (!data.length)
				throw new Error("Só o mestre da campanha pode mudar isso.");
			client.setQueryData(key, readData(next));
		},
	};
}
