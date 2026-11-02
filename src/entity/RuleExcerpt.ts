import {Field, ObjectType} from 'type-graphql';

@ObjectType({description: 'Пояснение из статьи правил на странице предмета или чудовища: краткое определение или раздел статьи'})
export class RuleExcerpt {
	@Field()
	ruleId: string;

	/** название статьи или раздела */
	@Field()
	title: string;

	@Field()
	text: string;
}
