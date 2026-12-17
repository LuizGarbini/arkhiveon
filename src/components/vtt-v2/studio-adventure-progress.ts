import type { StudioMap } from "./studio-model";
import type { StudioTableSnapshot } from "./studio-table";

type SavedAdventure = {
	id: string;
	/** Muda quando a aventura muda. Uma partida antiga não volta num mapa novo. */
	edition: string;
	savedAt: number;
	snapshot: StudioTableSnapshot;
};

const SAVE_DELAY = 800;

function openProgress() {
	return new Promise<IDBDatabase>((resolve, reject) => {
		const request = indexedDB.open("arkhiveon-aventuras", 1);
		request.onupgradeneeded = () =>
			request.result.createObjectStore("partidas", { keyPath: "id" });
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}

async function change(run: (store: IDBObjectStore) => void) {
	const db = await openProgress();
	try {
		await new Promise<void>((resolve, reject) => {
			const transaction = db.transaction("partidas", "readwrite");
			transaction.oncomplete = () => resolve();
			transaction.onabort = () => reject(transaction.error);
			run(transaction.objectStore("partidas"));
		});
	} finally {
		db.close();
	}
}

/** Impressão curta do conteúdo da aventura. */
export function adventureEdition(maps: readonly StudioMap[] | undefined) {
	let hash = 5381;
	// A data de criação muda a cada abertura e não muda a aventura.
	const contents = JSON.stringify(maps ?? [], (key, value) =>
		key === "updatedAt" || key === "createdAt" ? undefined : value,
	);
	for (let i = 0; i < contents.length; i++)
		hash = (hash * 33 + contents.charCodeAt(i)) | 0;
	return `1-${contents.length}-${hash}`;
}

/** Partidas deste aparelho. Sem armazenamento, joga-se só enquanto a página vive. */
export async function loadAdventureProgress(): Promise<SavedAdventure[]> {
	try {
		const db = await openProgress();
		try {
			return await new Promise((resolve, reject) => {
				const request = db
					.transaction("partidas")
					.objectStore("partidas")
					.getAll();
				request.onsuccess = () => resolve(request.result);
				request.onerror = () => reject(request.error);
			});
		} finally {
			db.close();
		}
	} catch {
		return [];
	}
}

/** Guarda a partida pouco depois de cada jogada, e na hora de sair da página. */
export function createAdventureSaver() {
	const waiting = new Map<
		string,
		{ edition: string; snapshot: () => StudioTableSnapshot }
	>();
	let timer: ReturnType<typeof setTimeout> | undefined;
	let queue = Promise.resolve();

	function write(run: (store: IDBObjectStore) => void) {
		queue = queue.then(() => change(run)).catch(() => undefined);
		return queue;
	}

	function flush() {
		clearTimeout(timer);
		timer = undefined;
		if (!waiting.size) return queue;
		const entries = [...waiting].map(
			([id, { edition, snapshot }]): SavedAdventure => ({
				id,
				edition,
				savedAt: Date.now(),
				snapshot: snapshot(),
			}),
		);
		waiting.clear();
		return write((store) => {
			for (const entry of entries) store.put(entry);
		});
	}

	if (typeof document !== "undefined")
		document.addEventListener("visibilitychange", () => {
			if (document.visibilityState === "hidden") void flush();
		});

	return {
		flush,
		save(id: string, edition: string, snapshot: () => StudioTableSnapshot) {
			waiting.set(id, { edition, snapshot });
			timer ??= setTimeout(flush, SAVE_DELAY);
		},
		forget(id: string) {
			waiting.delete(id);
			return write((store) => store.delete(id));
		},
	};
}
