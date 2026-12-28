import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { File, Paths } from "expo-file-system";
import { AppState } from "react-native";
import type { Campaign } from "@/lib/store/types";
import { connection, probeServer } from "./backend";

/**
 * A última versão da campanha fica guardada no aparelho: o app abre com ela na
 * hora e busca a nova por trás. Sem internet, é o que continua na tela.
 */
const kept = new Set([
	"campaigns",
	"campaign-data",
	"entities",
	"members",
	"group",
]);
const isKept = (key: QueryKey) => kept.has(String(key[0]));

/** Muda quando o formato dos registros mudar: o que está guardado é ignorado. */
const version = 1;

interface Saved {
	version: number;
	queries: { key: QueryKey; data: unknown; updatedAt: number }[];
}

const fileOf = (userId: string) =>
	new File(Paths.document, `campanha-${userId}.json`);

let owner: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

/** Quem saiu de uma campanha, ou deixou de mestrar, não guarda o que via nela. */
function stillSees(key: QueryKey, campaigns: Campaign[] | undefined) {
	const [name, first, second, role] = key;
	if (name === "campaigns") return true;
	const id = name === "members" || name === "campaign-data" ? first : second;
	const campaign = campaigns?.find((item) => item.id === id);
	return (
		campaign !== undefined && (name !== "entities" || campaign.myRole === role)
	);
}

function write(client: QueryClient) {
	if (timer) clearTimeout(timer);
	timer = null;
	if (!owner) return;
	const campaigns = client.getQueryData<Campaign[]>(["campaigns", owner]);
	const queries = client
		.getQueryCache()
		.getAll()
		.filter(
			({ queryKey, state }) =>
				isKept(queryKey) &&
				state.data !== undefined &&
				stillSees(queryKey, campaigns),
		)
		.map((query) => ({
			key: query.queryKey,
			data: query.state.data,
			updatedAt: query.state.dataUpdatedAt,
		}));
	if (queries.length === 0) return;
	try {
		fileOf(owner).write(JSON.stringify({ version, queries } satisfies Saved));
	} catch {
		// Aparelho sem espaço: o app segue funcionando, só não guarda.
	}
}

/** Devolve às telas o que esta pessoa tinha visto por último. */
export function restoreCampaign(client: QueryClient, userId: string) {
	owner = userId;
	try {
		const file = fileOf(userId);
		if (!file.exists) return;
		const saved = JSON.parse(file.textSync()) as Saved;
		if (saved.version !== version) return;
		// O que já chegou do servidor nesta abertura é mais novo.
		for (const { key, data, updatedAt } of saved.queries)
			if (client.getQueryData(key) === undefined)
				client.setQueryData(key, data, { updatedAt });
	} catch {
		// Arquivo cortado no meio da gravação: começa do zero.
	}
}

/** Saiu da conta: nada dela continua no aparelho. */
export function forgetCampaign(client: QueryClient) {
	const userId = owner;
	owner = null;
	client.clear();
	if (!userId) return;
	try {
		const file = fileOf(userId);
		if (file.exists) file.delete();
	} catch {
		// Já não existia.
	}
}

export const keepFor = (userId: string) => {
	owner = userId;
};

/** Liga a gravação e a volta automática. Chamado uma vez, com o app. */
export function startOffline(client: QueryClient) {
	client.getQueryCache().subscribe((event) => {
		if (
			event.type === "updated" &&
			event.action.type === "success" &&
			isKept(event.query.queryKey)
		)
			timer ??= setTimeout(() => write(client), 1500);
	});
	AppState.addEventListener("change", (state) => {
		if (state !== "active" && timer) write(client);
	});

	let retry: ReturnType<typeof setInterval> | null = null;
	connection.subscribe(() => {
		if (retry) clearInterval(retry);
		retry = null;
		if (!connection.isOffline())
			return void client.refetchQueries(
				{ type: "active" },
				{ cancelRefetch: false },
			);
		retry = setInterval(() => {
			if (AppState.currentState === "active") probeServer();
		}, 5000);
	});
}
