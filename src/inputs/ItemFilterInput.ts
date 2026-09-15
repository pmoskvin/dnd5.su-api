import {Field, InputType} from 'type-graphql';
import {ItemRarity, ItemSubType, ItemType, SourceBook} from '../enums';

@InputType({description: 'Фильтр списка предметов; внутри одного поля значения объединяются через «или»'})
export class ItemFilterInput {
	@Field(() => [ItemType], {nullable: true, description: 'Книжные типы'})
	types?: ItemType[];

	@Field({nullable: true, description: 'Чудесные предметы; вместе с types — через «или», как ещё один книжный тип'})
	wondrous?: boolean;

	@Field(() => [ItemSubType], {nullable: true})
	subTypes?: ItemSubType[];

	@Field(() => [ItemRarity], {nullable: true})
	rarities?: ItemRarity[];

	@Field({nullable: true})
	reqAttune?: boolean;

	@Field({nullable: true})
	curse?: boolean;

	@Field(() => [SourceBook], {nullable: true})
	sources?: SourceBook[];
}
