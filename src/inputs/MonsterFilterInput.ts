import {Field, InputType} from 'type-graphql';
import {SourceBook} from '../enums';

@InputType({description: 'Фильтр списка чудовищ'})
export class MonsterFilterInput {
	@Field(() => [SourceBook], {nullable: true})
	sources?: SourceBook[];
}
