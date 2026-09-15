import {Field, InputType} from 'type-graphql';
import {FeatCategory, SourceBook} from '../enums';

@InputType({description: 'Фильтр списка черт'})
export class FeatFilterInput {
	@Field(() => [FeatCategory], {nullable: true})
	categories?: FeatCategory[];

	@Field(() => [SourceBook], {nullable: true})
	sources?: SourceBook[];
}
