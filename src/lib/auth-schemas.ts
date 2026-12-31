import { z } from "zod";

// Ficam fora de `routes/auth.tsx` de propósito: o que a rota declara no topo
// (e o zod junto) entra no carregamento inicial do app inteiro, não só do login.

export const loginSchema = z.object({
	email: z.string().min(1, "Email é obrigatório").email("Email inválido"),
	password: z.string().min(8, "Mínimo de 8 caracteres"),
});

export const registerSchema = z
	.object({
		name: z.string().min(2, "Mínimo de 2 caracteres"),
		email: z.string().min(1, "Email é obrigatório").email("Email inválido"),
		password: z.string().min(8, "Mínimo de 8 caracteres"),
		confirmPassword: z.string().min(1, "Confirme sua senha"),
	})
	.refine((data) => data.password === data.confirmPassword, {
		message: "As senhas não coincidem",
		path: ["confirmPassword"],
	});

export const forgotPasswordSchema = z.object({
	email: z.string().min(1, "Email é obrigatório").email("Email inválido"),
});

export const resetPasswordSchema = z
	.object({
		password: z.string().min(8, "Mínimo de 8 caracteres"),
		confirmPassword: z.string().min(1, "Confirme sua senha"),
	})
	.refine((data) => data.password === data.confirmPassword, {
		message: "As senhas não coincidem",
		path: ["confirmPassword"],
	});

export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;
