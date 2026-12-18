import { create } from "zustand";

/**
 * O próximo passo de uma rolagem, oferecido na própria bandeja: quem acerta o
 * golpe rola o dano ali, sem esperar o resultado sair da tela.
 */
export type RollNextStep = { rollId: string; label: string; run: () => void };

export const useRollNextStep = create<{ step: RollNextStep | null }>(() => ({
	step: null,
}));

export const offerNextStep = (step: RollNextStep) =>
	useRollNextStep.setState({ step });

export const clearNextStep = (rollId: string) =>
	useRollNextStep.setState((state) =>
		state.step?.rollId === rollId ? { step: null } : state,
	);
