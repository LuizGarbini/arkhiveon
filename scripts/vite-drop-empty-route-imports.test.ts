import { describe, expect, it } from "vitest";
import {
	dropCssImports,
	dropEmptyImports,
	isRouteFile,
	isSplitRouteReference,
} from "./vite-drop-empty-route-imports";

describe("dropEmptyImports", () => {
	it("tira o import que ficou sem nenhum nome", () => {
		const code = [
			'import { createFileRoute } from "@tanstack/react-router";',
			'import {} from "@/lib/library/pdf-font-sizes";',
			"import {  } from '@xyflow/react'",
			"export const Route = createFileRoute('/x')({});",
		].join("\n");
		expect(dropEmptyImports(code)).toBe(
			[
				'import { createFileRoute } from "@tanstack/react-router";',
				"",
				"",
				"export const Route = createFileRoute('/x')({});",
			].join("\n"),
		);
	});

	it("mantém imports de efeito colateral e imports com nomes", () => {
		const code = [
			'import "@/components/vtt/vtt.css";',
			'import { z } from "zod";',
			'import React from "react";',
			'import * as dagre from "@dagrejs/dagre";',
			'const preguica = () => import("./outro");',
			'const texto = "import {} from \\"x\\" no meio da linha";',
		].join("\n");
		expect(dropEmptyImports(code)).toBe(code);
	});

	it("não muda a quantidade de linhas", () => {
		const code = 'a;\nimport {} from "x";\nb;\n';
		expect(dropEmptyImports(code).split("\n")).toHaveLength(
			code.split("\n").length,
		);
	});
});

describe("isRouteFile", () => {
	it("vale para a rota e para a metade dividida dela", () => {
		expect(isRouteFile("/repo/src/routes/dashboard.tsx")).toBe(true);
		expect(
			isRouteFile("/repo/src/routes/library/$fileId.tsx?tsr-split=component"),
		).toBe(true);
		expect(isRouteFile("C:\\repo\\src\\routes\\index.tsx")).toBe(true);
	});

	it("não vale para o resto do app", () => {
		expect(isRouteFile("/repo/src/components/sidebar.tsx")).toBe(false);
		expect(isRouteFile("/repo/src/routeTree.gen.ts")).toBe(false);
		expect(isRouteFile("/repo/node_modules/x/src/routes/a.tsx.map")).toBe(
			false,
		);
	});
});

describe("CSS da rota", () => {
	const reference = [
		'const $$splitComponentImporter = () => import("/repo/src/routes/family-tree.tsx?tsr-split=component");',
		'import "@xyflow/react/dist/style.css";',
		"import '@/components/vtt/vtt.css'",
		'import "./registra-algo";',
		'import { createFileRoute } from "@tanstack/react-router";',
	].join("\n");

	it("sai da metade que só registra a rota", () => {
		expect(
			isSplitRouteReference("/repo/src/routes/family-tree.tsx", reference),
		).toBe(true);
		expect(dropCssImports(reference).split("\n")).toEqual([
			reference.split("\n")[0],
			"",
			"",
			'import "./registra-algo";',
			'import { createFileRoute } from "@tanstack/react-router";',
		]);
	});

	it("fica na metade do componente e em rota que não foi dividida", () => {
		expect(
			isSplitRouteReference(
				"/repo/src/routes/family-tree.tsx?tsr-split=component",
				reference,
			),
		).toBe(false);
		expect(
			isSplitRouteReference(
				"/repo/src/routes/account.tsx",
				'import "./x.css";\nexport function AccountPage() {}',
			),
		).toBe(false);
	});
});
