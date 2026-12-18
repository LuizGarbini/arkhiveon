/**
 * A confirmação do canal pode chegar antes da assinatura de Postgres Changes.
 * Preferimos o sinal do banco. Se ele não vier, o join ainda dispara uma
 * leitura. Uma confirmação tardia cobre também o intervalo após essa leitura.
 */
export function postgresCatchup(refresh: () => void) {
	let fallback: ReturnType<typeof setTimeout> | undefined;
	let stopped = false;
	let confirmed = false;

	function cancelFallback() {
		clearTimeout(fallback);
		fallback = undefined;
	}

	return {
		system(message: { extension?: string; status?: string }) {
			if (stopped || message.extension !== "postgres_changes") return;
			if (message.status !== "ok") {
				confirmed = false;
				return;
			}
			if (confirmed) return;
			confirmed = true;
			cancelFallback();
			refresh();
		},
		status(status: string) {
			if (stopped) return;
			if (status !== "SUBSCRIBED") {
				cancelFallback();
				confirmed = false;
			} else if (!confirmed && fallback === undefined) {
				fallback = setTimeout(refresh, 300);
			}
		},
		stop() {
			stopped = true;
			cancelFallback();
		},
	};
}
