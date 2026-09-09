import {Field, InputType} from 'type-graphql';
import {MonsterTrait} from '../entity/monster/MonsterTrait';
import {ActionType, TraitType} from '../enums';

@InputType()
export class MonsterTraitInput implements Partial<MonsterTrait> {
	@Field({nullable: true})
	id!: string;

	@Field({nullable: true})
	title!: string;

	@Field({nullable: true})
	originalTitle!: string;

	@Field({nullable: true})
	description!: string;

	@Field({nullable: true})
	monsterId: string;

	@Field({nullable: true})
	monsterLairId: string;

	@Field(() => ActionType, {nullable: true})
	actionType: ActionType;

	@Field(() => TraitType, {nullable: true})
	type: TraitType;
}
