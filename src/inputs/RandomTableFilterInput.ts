import {Field, InputType} from 'type-graphql';

@InputType({description: 'Фильтр списка случайных таблиц; внутри одного поля значения объединяются через «или»'})
export class RandomTableFilterInput {
	@Field(() => [String], {nullable: true})
	groups?: string[];

	@Field(() => [String], {nullable: true})
	excludeGroups?: string[];

	@Field(() => [String], {nullable: true, description: 'Таблицы, id которых начинается с одного из префиксов'})
	idPrefixes?: string[];

	@Field({nullable: true, description: 'Редакция таблиц: 2014 или 2024; точные правила зависят от раздела'})
	edition?: string;

	@Field(() => [String], {nullable: true, description: 'Темы сокровищ из params.theme'})
	themes?: string[];
}
