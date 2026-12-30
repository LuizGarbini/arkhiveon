// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GlobalError } from "./global-error";

type MockLinkProps = {
	to: string;
	children: ReactNode;
	className?: string;
};

vi.mock("@tanstack/react-router", async () => {
	const React = await import("react");

	return {
		Link: ({ to, children, ...props }: MockLinkProps) =>
			React.createElement("a", { href: to, ...props }, children),
	};
});

afterEach(() => {
	cleanup();
});

describe("GlobalError", () => {
	it("mostra o texto do app, nunca a mensagem técnica do erro", () => {
		const reset = vi.fn();

		render(
			<GlobalError
				error={
					new TypeError("Cannot read properties of undefined (reading 'name')")
				}
				reset={reset}
			/>,
		);

		const alert = screen.getByRole("alert");
		const message = screen.getByText(
			"Não conseguimos abrir esta parte do Arkhiveon. Tente de novo ou volte para o início.",
		);

		expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
			"Esta tela não abriu",
		);
		expect(alert.getAttribute("aria-describedby")).toBe(message.id);
		expect(alert.textContent).not.toContain("Cannot read properties");
		expect(screen.getByText("Código para o suporte: TypeError")).toBeTruthy();

		fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
		expect(reset).toHaveBeenCalledOnce();

		const homeLink = screen.getByRole("link", { name: "Voltar ao início" });
		expect(homeLink.getAttribute("href")).toBe("/");
		expect(homeLink.querySelector("button")).toBeNull();
	});

	it("erro do Supabase: mostra só o código, não a mensagem do banco", () => {
		render(
			<GlobalError
				error={{
					code: "PGRST301",
					message: 'new row violates row-level security policy for table "x"',
				}}
			/>,
		);

		const alert = screen.getByRole("alert");
		expect(alert.textContent).not.toContain("row-level security");
		expect(screen.getByText("Código para o suporte: PGRST301")).toBeTruthy();
	});

	it("Error genérico não mostra código", () => {
		render(<GlobalError error={new Error("Falha de teste")} />);

		expect(screen.getByRole("alert").textContent).not.toContain(
			"Falha de teste",
		);
		expect(screen.queryByText(/Código para o suporte/)).toBeNull();
	});
});
