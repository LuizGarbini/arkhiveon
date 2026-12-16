import { create } from "zustand";
import { showToast } from "@/components/ui/toast";
import { fetchGlobalTotalCount } from "@/lib/remote-store";
import { useRPGStore } from "@/lib/store";
import { importDeps, reasonOf, requireClient } from "./browser";
import type { ImportDestination, ImportProgress, ImportRecord } from "./import";
import type { CampaignPack } from "./read";

export const IMPORT_UNAVAILABLE_NOTE =
	"A importação ainda não está ligada neste servidor. Você pode escolher um arquivo para conferir, mas ainda não dá para gravar.";

/**
 * A importação em andamento mora fora da árvore React: fechar a janela não
 * interrompe nem perde o que já entrou.
 */
export type ImportStep =
	| "choose"
	| "checking"
	| "review"
	| "running"
	| "paused"
	| "undoing"
	| "done";

type ImportSession = {
	open: boolean;
	step: ImportStep;
	fileName: string;
	issues: string[];
	error: string | null;
	pack: CampaignPack | null;
	importId: string | null;
	destination: ImportDestination | null;
	progress: ImportProgress | null;
	record: ImportRecord | null;
	/** `undefined`: ainda não lida. `null`: o servidor não tem a atualização. */
	imports: ImportRecord[] | null | undefined;
	importsError: boolean;
	/** Registros que o mestre já tem, para o limite do plano gratuito. */
	ownedRecords: number;
	show: () => void;
	hide: () => void;
	refresh: () => Promise<void>;
	chooseFile: (file: File) => Promise<void>;
	reset: () => void;
	start: (destination: ImportDestination, importId?: string) => Promise<void>;
	cancel: () => void;
	undo: (importId: string) => Promise<void>;
};

const IDLE = {
	step: "choose" as const,
	fileName: "",
	issues: [],
	error: null,
	pack: null,
	importId: null,
	destination: null,
	progress: null,
	record: null,
};

let control: AbortController | null = null;
let reading = 0;

export const useImportSession = create<ImportSession>()((set, get) => ({
	...IDLE,
	open: false,
	imports: undefined,
	importsError: false,
	ownedRecords: 0,

	show: () => {
		if (get().step === "done") set(IDLE);
		set({ open: true });
		void get().refresh();
	},

	hide: () => set({ open: false }),

	refresh: async () => {
		set({ importsError: false });
		try {
			const { listImports } = await import("./import");
			const client = requireClient();
			const own = useRPGStore
				.getState()
				.campaigns.find(({ myRole }) => myRole === "owner");
			const [imports, ownedRecords] = await Promise.all([
				listImports(client),
				fetchGlobalTotalCount(own?.id),
			]);
			set({ imports, ownedRecords });
		} catch (error) {
			reasonOf(error, "Não foi possível ver as importações.");
			set({ importsError: true });
		}
	},

	chooseFile: async (file) => {
		const turn = ++reading;
		set({ ...IDLE, step: "checking", fileName: file.name });
		const { readCampaignFile } = await import("./read");
		const result = await readCampaignFile(file);
		// Outro arquivo foi escolhido, ou a leitura foi abandonada.
		if (turn !== reading) return;
		set(
			result.ok
				? { step: "review", pack: result.pack }
				: { step: "choose", issues: result.issues },
		);
	},

	reset: () => {
		reading++;
		set(IDLE);
	},

	start: async (destination, importId = crypto.randomUUID()) => {
		const { pack, step } = get();
		if (!pack || step === "running" || step === "undoing") return;
		control = new AbortController();
		set({
			step: "running",
			importId,
			destination,
			error: null,
			progress: { stage: "start", done: 0, total: 1 },
		});
		try {
			const { importCampaign } = await import("./import");
			const record = await importCampaign(importDeps(), {
				importId,
				pack,
				destination,
				signal: control.signal,
				onProgress: (progress) => set({ progress }),
			});
			set({ step: "done", record });
			if (!get().open)
				showToast("success", {
					title: "Campanha importada",
					description: `“${record.title}” já está na sua lista de campanhas.`,
				});
		} catch (error) {
			const cancelled =
				error instanceof DOMException && error.name === "AbortError";
			set({
				step: "paused",
				error: cancelled
					? null
					: reasonOf(error, "A importação parou por uma falha inesperada."),
			});
			if (!cancelled && !get().open)
				showToast("error", {
					title: "A importação parou",
					description: "Abra “Importar campanha” para continuar ou desfazer.",
				});
		} finally {
			control = null;
		}
		void useRPGStore.getState().loadCampaigns();
		void get().refresh();
	},

	cancel: () => control?.abort(),

	undo: async (importId) => {
		const { step } = get();
		if (step === "running" || step === "undoing") return;
		set({ step: "undoing", error: null });
		try {
			const { undoImport } = await import("./import");
			const removed = get().imports?.find(({ id }) => id === importId);
			const left = await undoImport(importDeps(), importId);
			const store = useRPGStore.getState();
			await store.loadCampaigns();
			const campaignId = get().record?.campaign_id ?? removed?.campaign_id;
			const next = useRPGStore.getState().campaigns[0];
			if (campaignId && store.activeCampaignId === campaignId && next)
				await store.switchCampaign(next.id);
			set(IDLE);
			showToast("success", {
				title: "Importação desfeita",
				description: left
					? "Os registros saíram. Faltou apagar algumas imagens: tente de novo pela lista."
					: "Os registros e as imagens dela foram apagados.",
			});
		} catch (error) {
			set({
				step: step === "done" || step === "choose" ? step : "paused",
				error: reasonOf(error, "Não foi possível desfazer agora."),
			});
		}
		void get().refresh();
	},
}));
