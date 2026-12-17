import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Ritmo } from "./agenda";
import type { Categoria } from "./categorias";

export type Papel = "mestre" | "jogador" | "ambos";

export type Respostas = {
	nome: string;
	papel: Papel | null;
	sistema: string | null;
	mundo: string;
	campanha: string;
	personagem: string;
	foco: Categoria[];
	ritmo: Ritmo | null;
};

export type Registro = {
	id: string;
	categoria: Categoria;
	titulo: string;
	nota: string;
	criadoEm: number;
};

type Mesa = {
	respostas: Respostas;
	primeiraRolagem: number | null;
	registros: Registro[];
	onboardingFeito: boolean;
	responder: (parcial: Partial<Respostas>) => void;
	guardarRolagem: (valor: number) => void;
	concluirOnboarding: () => void;
	registrar: (novo: Pick<Registro, "categoria" | "titulo" | "nota">) => void;
	editarRegistro: (
		id: string,
		mudanca: Pick<Registro, "categoria" | "titulo" | "nota">,
	) => void;
	apagarRegistro: (id: string) => void;
	recomecar: () => void;
};

const VAZIO = {
	respostas: {
		nome: "",
		papel: null,
		sistema: null,
		mundo: "",
		campanha: "",
		personagem: "",
		foco: [],
		ritmo: null,
	} satisfies Respostas as Respostas,
	primeiraRolagem: null,
	registros: [] as Registro[],
	onboardingFeito: false,
};

/**
 * Estado local da conta nova. Enquanto não há login, tudo vive no aparelho;
 * quando houver, `respostas` vira createWorld + createCampaign do app web.
 */
export const useMesa = create<Mesa>()(
	persist(
		(set) => ({
			...VAZIO,
			responder: (parcial) =>
				set((s) => ({ respostas: { ...s.respostas, ...parcial } })),
			guardarRolagem: (valor) => set({ primeiraRolagem: valor }),
			concluirOnboarding: () => set({ onboardingFeito: true }),
			registrar: (novo) =>
				set((s) => {
					const criadoEm = Date.now();
					const id = `${criadoEm}-${s.registros.length}`;
					return { registros: [{ ...novo, id, criadoEm }, ...s.registros] };
				}),
			editarRegistro: (id, mudanca) =>
				set((s) => ({
					registros: s.registros.map((r) =>
						r.id === id ? { ...r, ...mudanca } : r,
					),
				})),
			apagarRegistro: (id) =>
				set((s) => ({ registros: s.registros.filter((r) => r.id !== id) })),
			recomecar: () => set(VAZIO),
		}),
		{
			name: "arkhiveon-mesa",
			version: 1,
			storage: createJSONStorage(() => AsyncStorage),
		},
	),
);
