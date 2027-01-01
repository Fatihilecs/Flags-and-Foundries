export function createMill(
	mill: HTMLElement,
	opts: {motion: boolean; dust: boolean; dark: boolean},
): {
	sync(): void;
	dispose(): void;
};
