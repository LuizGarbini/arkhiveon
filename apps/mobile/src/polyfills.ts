import * as Crypto from "expo-crypto";

// O Hermes não traz `crypto`. As regras compartilhadas com a web e o login
// usam só estas duas funções.
const current = (globalThis as { crypto?: Partial<Crypto> }).crypto;
if (!current?.randomUUID) {
	Object.defineProperty(globalThis, "crypto", {
		configurable: true,
		value: {
			...current,
			getRandomValues: Crypto.getRandomValues,
			randomUUID: Crypto.randomUUID,
		},
	});
}
