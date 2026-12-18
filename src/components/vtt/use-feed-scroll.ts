import { useCallback, useRef, useState } from "react";

/** Folga para ainda contar como "no fim" depois de um toque impreciso. */
const END_SLACK_PX = 48;

/**
 * Acompanha o fim da conversa só enquanto a pessoa está no fim. Quem subiu para
 * ler o histórico fica onde está, e `unseen` conta o que chegou depois disso.
 * `scope` identifica a lista: outra cena ou sessão começa de novo no fim.
 */
export function useFeedScroll(
	scope: string,
	rows: readonly { id: string; authorId: string }[],
	userId: string | null,
) {
	const log = useRef<HTMLDivElement | null>(null);
	const following = useRef(true);
	const [left, setLeft] = useState<{
		scope: string;
		seen: ReadonlySet<string>;
	} | null>(null);

	const toEnd = useCallback(() => {
		following.current = true;
		setLeft(null);
		if (log.current) log.current.scrollTop = log.current.scrollHeight;
	}, []);

	// O tamanho muda com mensagens, com os dados que chegam depois da linha, com
	// o teclado do celular e com o campo de envio. Um observador cobre todos.
	const attach = useCallback((node: HTMLDivElement | null) => {
		log.current = node;
		if (!node) return;
		following.current = true;
		node.scrollTop = node.scrollHeight;
		if (typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(() => {
			if (following.current) node.scrollTop = node.scrollHeight;
		});
		observer.observe(node);
		if (node.firstElementChild) observer.observe(node.firstElementChild);
		return () => {
			observer.disconnect();
			log.current = null;
		};
	}, []);

	const onScroll = () => {
		const node = log.current;
		if (!node) return;
		const atEnd =
			node.scrollHeight - node.scrollTop - node.clientHeight <= END_SLACK_PX;
		if (atEnd === following.current) return;
		following.current = atEnd;
		setLeft(atEnd ? null : { scope, seen: new Set(rows.map(({ id }) => id)) });
	};

	const unseen =
		left?.scope === scope
			? rows.filter((row) => !left.seen.has(row.id) && row.authorId !== userId)
					.length
			: 0;

	return { attach, onScroll, toEnd, unseen };
}
