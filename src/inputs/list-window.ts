export type ListWindow = {
	around: string;
	before: number;
	limit: number;
};

export function sliceWindow<T extends {id: string}>(list: T[], window?: ListWindow | null): T[] {
	if (!window) return list;
	const index = list.findIndex((row) => row.id === window.around);
	const start = index < 0 ? 0 : Math.max(0, index - window.before);
	return list.slice(start, start + window.limit);
}
