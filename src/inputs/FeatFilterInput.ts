import {Field, InputType} from 'type-graphql';
import {Ability, FeatCategory, SourceBook} from '../enums';

@InputType({description: 'Фильтр списка черт'})
export class FeatFilterInput {
	@Field(() => [FeatCategory], {nullable: true})
	categories?: FeatCategory[];

	@Field(() => [SourceBook], {nullable: true})
	sources?: SourceBook[];

	@Field(() => [Ability], {nullable: true, description: 'Черта может повысить хотя бы одну из характеристик'})
	abilities?: Ability[];
}
