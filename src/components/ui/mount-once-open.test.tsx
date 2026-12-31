// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { lazy } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MountOnceOpen } from "./mount-once-open";

afterEach(cleanup);

describe("MountOnceOpen", () => {
	it("não monta nem carrega o conteúdo enquanto nunca abriu", () => {
		const load = vi.fn(async () => ({ default: () => <p>janela</p> }));
		const Janela = lazy(load);
		render(
			<MountOnceOpen open={false}>
				<Janela />
			</MountOnceOpen>,
		);
		expect(screen.queryByText("janela")).toBeNull();
		expect(load).not.toHaveBeenCalled();
	});

	it("carrega ao abrir e continua montado depois de fechar", async () => {
		const load = vi.fn(async () => ({
			default: ({ open }: { open: boolean }) => (
				<p>{open ? "aberta" : "fechando"}</p>
			),
		}));
		const Janela = lazy(load);
		const tree = (open: boolean) => (
			<MountOnceOpen open={open}>
				<Janela open={open} />
			</MountOnceOpen>
		);
		const { rerender } = render(tree(false));
		rerender(tree(true));
		expect(await screen.findByText("aberta")).toBeTruthy();
		rerender(tree(false));
		expect(screen.getByText("fechando")).toBeTruthy();
		expect(load).toHaveBeenCalledTimes(1);
	});
});
