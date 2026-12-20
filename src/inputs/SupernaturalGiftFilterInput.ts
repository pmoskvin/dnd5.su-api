import {Field, InputType} from 'type-graphql';
import {SourceBook} from '../enums';

@InputType({description: 'Фильтр списка сверхъестественных благ; внутри одного поля значения объединяются через «или»'})
export class SupernaturalGiftFilterInput {
	@Field(() => [String], {nullable: true})
	kinds?: string[];

	@Field(() => [SourceBook], {nullable: true})
	sources?: SourceBook[];
}
