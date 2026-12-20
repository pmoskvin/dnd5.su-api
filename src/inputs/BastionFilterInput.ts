import {Field, InputType, Int} from 'type-graphql';

@InputType({description: 'Фильтр списка помещений Оплота; внутри одного поля значения объединяются через «или»'})
export class BastionFilterInput {
	@Field(() => [String], {nullable: true})
	kinds?: string[];

	@Field(() => [Int], {nullable: true})
	levels?: number[];

	@Field(() => [String], {nullable: true})
	orders?: string[];
}
