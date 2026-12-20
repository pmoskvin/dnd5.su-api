import {Field, InputType} from 'type-graphql';
import {SourceBook} from '../enums';

@InputType({description: 'Фильтр списка чудовищ; внутри одного поля значения объединяются через «или»'})
export class MonsterFilterInput {
	@Field(() => [SourceBook], {nullable: true})
	sources?: SourceBook[];

	@Field(() => [String], {nullable: true, description: 'Типы существ: aberration, beast…'})
	types?: string[];

	@Field(() => [String], {nullable: true, description: 'Допустимые значения КО как в базе: 0, 1/8, 1/4, 1/2, 1…30'})
	crs?: string[];

	@Field(() => [String], {
		nullable: true,
		description: 'Местности группы чудовищ: «planar» подходит и к «planar, air» и другим планам',
	})
	environments?: string[];
}
