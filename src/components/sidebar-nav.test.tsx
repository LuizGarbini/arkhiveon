// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Flag } from "lucide-react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SidebarNav } from "./sidebar-nav";

vi.mock("@tanstack/react-router", () => ({
	Link: ({
		children,
		...props
	}: {
		children?: ReactNode | ((s: { isActive: boolean }) => ReactNode);
		to: string;
		onClick?: () => void;
		title?: string;
		"aria-keyshortcuts"?: string;
		"aria-label"?: string;
	}) => (
		<a
			href={props.to}
			onClick={props.onClick}
			title={props.title}
			aria-keyshortcuts={props["aria-keyshortcuts"]}
			aria-label={props["aria-label"]}
		>
			{typeof children === "function"
				? children({ isActive: false })
				: children}
		</a>
	),
}));

describe("SidebarNav: rótulo pendente", () => {
	afterEach(cleanup);

	it("mostra skeleton e nome acessível neutro no lugar do rótulo padrão", () => {
		render(
			<SidebarNav
				items={[
					{
						to: "/factions",
						label: "Facções & Ordens",
						Icon: Flag,
						labelPending: true,
					},
				]}
			/>,
		);
		expect(screen.queryByText("Facções & Ordens")).toBeNull();
		expect(
			screen.getByRole("link", { name: "Carregando seção do mundo" }),
		).toBeTruthy();
	});

	it("com o dado real, mostra o rótulo", () => {
		render(
			<SidebarNav
				items={[{ to: "/factions", label: "Clãs & Seitas", Icon: Flag }]}
			/>,
		);
		expect(screen.getByText("Clãs & Seitas")).toBeTruthy();
	});
});

describe("Grupos do menu lateral", () => {
	afterEach(cleanup);

	it.each([false, true])(
		"preserva seção, atalho e nome do link com menu recolhido = %s",
		(isCollapsed) => {
			const onItemClick = vi.fn();
			const label = "Facções e ordens das cidades do norte";
			render(
				<SidebarNav
					title="Mundo"
					isCollapsed={isCollapsed}
					onItemClick={onItemClick}
					items={[{ to: "/factions", label, Icon: Flag, shortcut: "Alt+7" }]}
				/>,
			);
			const section = screen.getByRole("navigation", { name: "Mundo" });
			const link = screen.getByRole("link", { name: label });
			expect(section.contains(link)).toBe(true);
			expect(link.getAttribute("aria-keyshortcuts")).toBe("Alt+7");
			expect(link.getAttribute("title")).toBe(isCollapsed ? label : null);
			link.addEventListener("click", (event) => event.preventDefault());
			fireEvent.click(link);
			expect(onItemClick).toHaveBeenCalledOnce();
		},
	);
});
