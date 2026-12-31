import type { Plugin } from "vite";

/**
 * O divisor de código do TanStack Router tira do arquivo de rota os valores
 * que só o componente usa. Quando a mesma linha também importa um tipo
 * (`import { type Foo, bar } from "x"`), sobra `import {} from "x"`, e com
 * `verbatimModuleSyntax` isso continua sendo um import: o módulo inteiro (e o
 * que ele puxa, como pdf-lib) volta para o carregamento inicial do app.
 *
 * Aqui essas linhas vazias saem dos arquivos de rota.
 *
 * O CSS importado pela rota (`import "x.css"`) tem o mesmo problema: o import
 * fica nas duas metades, então a folha de estilo (e o chunk manual onde ela
 * mora, como o do @xyflow) carregava com o app. Na metade que só registra a
 * rota ele sai; a metade do componente continua importando, e o CSS chega
 * junto com a tela.
 */
const EMPTY_IMPORT = /^[ \t]*import\s*\{\s*\}\s*from\s*(["'])[^"'\n]+\1;?[ \t]*$/gm;

const ROUTE_FILE = /\/src\/routes\/[^?]*\.tsx?(\?.*)?$/;

export function dropEmptyImports(code: string): string {
	// A linha fica vazia em vez de sumir: os números de linha não mudam.
	return code.replace(EMPTY_IMPORT, "");
}

const CSS_IMPORT = /^[ \t]*import\s*(["'])[^"'\n]+\.css\1;?[ \t]*$/gm;

/** A metade da rota que ficou só com o registro e carrega o componente sob demanda. */
export function isSplitRouteReference(id: string, code: string): boolean {
	return !id.includes("tsr-split") && code.includes("tsr-split=component");
}

export function dropCssImports(code: string): string {
	return code.replace(CSS_IMPORT, "");
}

export function isRouteFile(id: string): boolean {
	return ROUTE_FILE.test(id.replaceAll("\\", "/"));
}

export function dropEmptyRouteImports(): Plugin {
	return {
		name: "arkhiveon-drop-empty-route-imports",
		enforce: "post",
		transform(code, id) {
			if (!isRouteFile(id) || !code.includes("import")) return null;
			const withoutEmpty = dropEmptyImports(code);
			const next = isSplitRouteReference(id, code)
				? dropCssImports(withoutEmpty)
				: withoutEmpty;
			return next === code ? null : { code: next, map: null };
		},
	};
}
