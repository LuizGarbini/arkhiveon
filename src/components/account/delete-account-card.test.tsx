// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DeleteAccountCard } from "./delete-account-card";

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	host = document.createElement("div");
	document.body.append(host);
	root = createRoot(host);
});
afterEach(async () => {
	await act(async () => root.unmount());
	host.remove();
	vi.unstubAllGlobals();
});

const button = (text: string) =>
	[...document.querySelectorAll("button")].find((item) =>
		item.textContent?.includes(text),
	) as HTMLButtonElement;

async function openDialog(
	onDelete: () => Promise<void>,
	props: { ownedCampaigns?: string[]; isPro?: boolean } = {},
) {
	await act(async () =>
		root.render(
			<DeleteAccountCard
				email="ana@x.test"
				ownedCampaigns={props.ownedCampaigns ?? []}
				isPro={props.isPro ?? false}
				onDelete={onDelete}
			/>,
		),
	);
	await act(async () => button("Excluir conta").click());
}

async function type(value: string) {
	const input = document.querySelector("input") as HTMLInputElement;
	const set = Object.getOwnPropertyDescriptor(
		HTMLInputElement.prototype,
		"value",
	)?.set;
	await act(async () => {
		set?.call(input, value);
		input.dispatchEvent(new Event("input", { bubbles: true }));
	});
}

describe("DeleteAccountCard", () => {
	it("só libera o botão depois da palavra certa", async () => {
		const onDelete = vi.fn(async () => {});
		await openDialog(onDelete);
		expect(button("Excluir para sempre").disabled).toBe(true);
		await type("EXCLUI");
		expect(button("Excluir para sempre").disabled).toBe(true);
		await type("excluir");
		expect(button("Excluir para sempre").disabled).toBe(false);
		await act(async () => button("Excluir para sempre").click());
		expect(onDelete).toHaveBeenCalledTimes(1);
	});

	it("mostra o erro do servidor e deixa tentar de novo", async () => {
		await openDialog(async () => {
			throw new Error("Sua conta não foi excluída.");
		});
		await type("EXCLUIR");
		await act(async () => button("Excluir para sempre").click());
		expect(document.querySelector('[role="alert"]')?.textContent).toBe(
			"Sua conta não foi excluída.",
		);
		expect(button("Excluir para sempre").disabled).toBe(false);
	});

	it("avisa das campanhas e do Pro só quando existem", async () => {
		await openDialog(async () => {}, {
			ownedCampaigns: ["A", "B", "C", "D", "E"],
			isPro: true,
		});
		expect(document.body.textContent).toContain("As 5 campanhas");
		expect(document.body.textContent).toContain("A, B, C e mais 2");
		expect(document.body.textContent).toContain("O plano Pro é cancelado");
	});

	it("sem campanha nem Pro, não fala deles", async () => {
		await openDialog(async () => {});
		expect(document.body.textContent).not.toContain("plano Pro");
		expect(document.body.textContent).not.toContain("que você mestra some");
	});
});
