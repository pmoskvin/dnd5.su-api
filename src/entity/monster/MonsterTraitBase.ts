import {Column, PrimaryGeneratedColumn} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {ActionType, TraitSpellLine, TraitType} from '../../enums';
import {TimestampedEntity} from '../TimestampedEntity';

@ObjectType()
export abstract class MonsterTraitBase extends TimestampedEntity {
	@PrimaryGeneratedColumn('uuid')
	@Field()
	id: string;

	@Column({nullable: true})
	@Field(() => String, {nullable: true})
	originalTitle?: string | null;

	@Column()
	@Field()
	title: string;

	@Column({type: 'longtext'})
	@Field(() => String)
	description?: string | null;

	@Column({type: 'longtext', nullable: true})
	@Field(() => String, {nullable: true})
	originalDescription?: string | null;

	@Column({type: 'enum', enum: TraitType})
	@Field((type) => TraitType)
	type: TraitType;

	@Column({type: 'json', nullable: true})
	@Field(() => [TraitSpellLine], {nullable: true})
	availSpells?: TraitSpellLine[];

	// Это поле для сортировки действий
	@Column({type: 'enum', enum: ActionType, nullable: true})
	@Field((type) => ActionType, {nullable: true})
	actionType: ActionType;
}
