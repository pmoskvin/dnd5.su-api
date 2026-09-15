import {Field, InputType, Int} from 'type-graphql';
import {DamageType, SourceBook, SpellSchool} from '../enums';

@InputType({description: 'Фильтр списка заклинаний; внутри одного поля значения объединяются через «или»'})
export class SpellFilterInput {
	@Field(() => [String], {nullable: true, description: 'id классов'})
	classes?: string[];

	@Field(() => [Int], {nullable: true})
	levels?: number[];

	@Field(() => [SpellSchool], {nullable: true})
	schools?: SpellSchool[];

	@Field({nullable: true})
	ritual?: boolean;

	@Field({nullable: true})
	concentration?: boolean;

	@Field(() => [String], {nullable: true, description: 'v, s, m — все выбранные компоненты обязательны'})
	components?: string[];

	@Field(() => [DamageType], {nullable: 'itemsAndList', description: 'null — заклинания без урона'})
	damageTypes?: Array<DamageType | null>;

	@Field(() => [String], {nullable: true, description: 'action, bonus, reaction, 1m, 10m, 1h, 8h, 12h, 24h'})
	times?: string[];

	@Field(() => [SourceBook], {nullable: true})
	sources?: SourceBook[];
}
