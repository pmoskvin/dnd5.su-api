import {Field, InputType} from 'type-graphql';
import {Ability, SourceBook} from '../enums';

@InputType({description: 'Фильтр списка предысторий'})
export class OriginFilterInput {
	@Field(() => [Ability], {nullable: true, description: 'Все выбранные характеристики должны повышаться'})
	abilities?: Ability[];

	@Field(() => [SourceBook], {nullable: true})
	sources?: SourceBook[];
}
