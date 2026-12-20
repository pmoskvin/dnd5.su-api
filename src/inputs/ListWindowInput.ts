import {Field, InputType, Int} from 'type-graphql';

@InputType({
	description:
		'Окно списка вокруг записи: столько строк, сколько сайдбар рисует при серверном рендере. Без записи в списке — первые limit строк',
})
export class ListWindowInput {
	@Field({description: 'id записи, вокруг которой берётся окно'})
	around!: string;

	@Field(() => Int, {description: 'сколько строк оставить перед записью'})
	before!: number;

	@Field(() => Int, {description: 'сколько строк в окне всего'})
	limit!: number;
}

export function sliceWindow<T extends {id: string}>(list: T[], window?: ListWindowInput | null): T[] {
	if (!window) return list;
	const index = list.findIndex((row) => row.id === window.around);
	const start = index < 0 ? 0 : Math.max(0, index - window.before);
	return list.slice(start, start + window.limit);
}
