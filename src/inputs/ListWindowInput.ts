import {Field, InputType, Int} from 'type-graphql';

export {sliceWindow} from './list-window';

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
