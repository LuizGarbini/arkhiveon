export const CRYPT_BELL_PERIOD_SECONDS = 12;
export const CRYPT_BELL_STRIKE_SECONDS = 0.28;

export function cryptBellPhase(seconds: number) {
	return seconds % CRYPT_BELL_PERIOD_SECONDS;
}
