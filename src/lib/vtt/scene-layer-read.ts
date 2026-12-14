/**
 * Só a última leitura desta camada pode chegar à mesa. Os DELETEs não
 * iniciam um GET, inclusive quando o id ainda não apareceu no mapa.
 */
export function sceneLayerRead() {
	let pending: Set<string> | null = null;
	return {
		begin() {
			const removed = new Set<string>();
			pending = removed;
			return {
				removed,
				finish() {
					if (pending !== removed) return false;
					pending = null;
					return true;
				},
			};
		},
		remove(id: string | null) {
			if (id) pending?.add(id);
		},
	};
}
