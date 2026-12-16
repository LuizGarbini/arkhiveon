// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoginV2 } from "./auth-login-v2";

const mocks = vi.hoisted(() => ({
	signIn: vi.fn(),
	navigate: vi.fn(),
	session: null as { user: { id: string } } | null,
}));
vi.mock("@/lib/auth", () => ({
	useAuth: () => ({
		signIn: mocks.signIn,
		session: mocks.session,
		loading: false,
	}),
}));
vi.mock("@tanstack/react-router", () => ({
	useNavigate: () => mocks.navigate,
	Link: ({ to, children }: { to: string; children: ReactNode }) => (
		<a href={to}>{children}</a>
	),
}));

const login = () => <LoginV2 onForgot={vi.fn()} onRegister={vi.fn()} />;
function enterPassword() {
	const view = render(login());
	fireEvent.change(screen.getByLabelText("E-mail"), {
		target: { value: "jogador@example.com" },
	});
	fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
	fireEvent.change(screen.getByLabelText("Senha", { exact: true }), {
		target: { value: "example-password" },
	});
	return view;
}

describe("login V2", () => {
	beforeEach(() => {
		mocks.session = null;
		vi.clearAllMocks();
	});
	afterEach(() => {
		cleanup();
		vi.useRealTimers();
	});

	it("exibe 1 e o erro no campo e permite corrigir a senha", async () => {
		mocks.signIn.mockResolvedValueOnce("Invalid login credentials");
		enterPassword();
		fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
		const field = screen.getByLabelText("Senha", { exact: true });
		const error = await screen.findByRole("alert");
		expect(error.textContent).toBe("E-mail ou senha incorretos.");
		expect(field.getAttribute("aria-describedby")).toBe(error.id);
		expect(error.previousElementSibling?.contains(field)).toBe(true);
		const failedRoll = screen.getByText("1");
		expect(failedRoll.parentElement?.classList.contains("is-shaking")).toBe(
			true,
		);
		fireEvent.change(field, { target: { value: "corrected-password" } });
		expect(screen.queryByRole("alert")).toBeNull();
		expect(screen.queryByText("1")).toBeNull();
		expect(mocks.navigate).not.toHaveBeenCalled();
	});

	it("aguarda a resposta mesmo quando a sessão chega primeiro e mostra 20 antes de navegar", async () => {
		vi.useFakeTimers();
		let approve!: (value: null) => void;
		mocks.signIn.mockReturnValueOnce(
			new Promise<null>((resolve) => {
				approve = resolve;
			}),
		);
		const view = enterPassword();
		fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
		expect(screen.getByRole("status").textContent).toBe("Autenticando…");
		mocks.session = { user: { id: "player" } };
		view.rerender(login());
		expect(mocks.navigate).not.toHaveBeenCalled();
		await act(async () => approve(null));
		const successfulRoll = screen.getByText("20");
		expect(
			successfulRoll.previousElementSibling?.classList.contains(
				"bg-emerald-400/80",
			),
		).toBe(true);
		expect(mocks.navigate).not.toHaveBeenCalled();
		act(() => vi.advanceTimersByTime(800));
		expect(mocks.navigate).toHaveBeenCalledWith({
			to: "/dashboard",
			replace: true,
		});
	});
});
