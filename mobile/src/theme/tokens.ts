/**
 * Tokens do Arkhiveon, convertidos dos oklch de src/styles.css (web) para HSL,
 * que é o que o React Native entende. Mudou lá, muda aqui.
 */
export type Cores = {
	fundo: string;
	texto: string;
	textoSuave: string;
	superficie: string;
	superficie2: string;
	linha: string;
	/** Contorno de controle: 3:1 contra o fundo. */
	contorno: string;
	primaria: string;
	primariaSuave: string;
	erro: string;
};

export const CORES: Record<"light" | "dark", Cores> = {
	light: {
		fundo: "hsl(245, 53%, 99%)",
		texto: "hsl(241, 23%, 8%)",
		textoSuave: "hsl(240, 9%, 42%)",
		superficie: "hsl(0, 0%, 100%)",
		superficie2: "hsl(245, 39%, 95%)",
		linha: "hsl(245, 27%, 89%)",
		contorno: "hsl(246, 14%, 61%)",
		primaria: "hsl(253, 66%, 54%)",
		primariaSuave: "hsla(253, 66%, 54%, 0.1)",
		erro: "hsl(359, 75%, 46%)",
	},
	dark: {
		fundo: "hsl(240, 27%, 4%)",
		texto: "hsl(245, 36%, 96%)",
		textoSuave: "hsl(246, 8%, 62%)",
		superficie: "hsl(240, 19%, 8%)",
		superficie2: "hsl(240, 15%, 13%)",
		linha: "hsl(247, 13%, 17%)",
		contorno: "hsl(247, 12%, 42%)",
		primaria: "hsl(254, 100%, 73%)",
		primariaSuave: "hsla(254, 100%, 73%, 0.14)",
		erro: "hsl(359, 99%, 69%)",
	},
};

/** Gradiente de impacto: só na ação principal e no cartão de destaque. */
export const IMPACTO = ["hsl(269, 78%, 59%)", "hsl(251, 77%, 54%)"] as const;
export const PROFUNDO = ["hsl(261, 59%, 8%)", "hsl(256, 62%, 26%)"] as const;
export const SOBRE_IMPACTO = "hsl(0, 0%, 100%)";
export const SOBRE_IMPACTO_SUAVE = "hsla(0, 0%, 100%, 0.82)";

export const ESPACO = {
	xs: 4,
	sm: 8,
	md: 12,
	lg: 16,
	xl: 24,
	xxl: 32,
} as const;
export const RAIO = { sm: 10, md: 14, lg: 20, total: 999 } as const;
export const LARGURA_MAX = 560;

export const FONTE = {
	titulo: "Cinzel_700Bold",
	corpo: "Inter_400Regular",
	medio: "Inter_500Medium",
	forte: "Inter_600SemiBold",
	extra: "Inter_700Bold",
} as const;
