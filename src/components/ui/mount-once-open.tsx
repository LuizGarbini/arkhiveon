import { type ReactNode, Suspense, useState } from "react";

/**
 * Para janelas carregadas sob demanda (`lazy`): o conteúdo só monta na
 * primeira vez que `open` vira verdadeiro e depois continua montado, para a
 * janela poder fechar com a animação dela.
 */
export function MountOnceOpen({
	open,
	children,
}: {
	open: boolean;
	children: ReactNode;
}) {
	const [opened, setOpened] = useState(open);
	if (open && !opened) setOpened(true);
	return opened ? <Suspense fallback={null}>{children}</Suspense> : null;
}
