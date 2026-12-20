import {Field, InputType} from 'type-graphql';
import {SourceBook} from '../enums';

@InputType({description: 'Фильтр списка правил; внутри одного поля значения объединяются через «или»'})
export class RuleFilterInput {
	@Field(() => [String], {nullable: true, description: 'id статей; вместе с parentIds объединяется через «или»'})
	ids?: string[];

	@Field(() => [String], {nullable: true, description: 'статьи этих семейств; вместе с ids объединяется через «или»'})
	parentIds?: string[];

	@Field(() => [String], {
		nullable: true,
		description: 'Метки статьи, а если у статьи меток нет — метки её семейства',
	})
	tags?: string[];

	@Field(() => [SourceBook], {nullable: true})
	sources?: SourceBook[];
}
