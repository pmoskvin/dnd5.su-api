import {Entity, Column, ManyToOne, PrimaryGeneratedColumn} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Monster} from './Monster';
import {ActionType, TraitSpellLine, TraitType} from '../../enums';
import {MonsterLair} from './MonsterLair';
import {TimestampedEntity} from '../TimestampedEntity';

@Entity()
@ObjectType()
export class MonsterTrait extends TimestampedEntity {
	@PrimaryGeneratedColumn('uuid')
	@Field()
	id: string;

	@Column()
	@Field()
	originalTitle: string;

	@Column()
	@Field()
	title: string;

	@Column({type: 'longtext'})
	@Field(() => String)
	description?: string | null;

	@Column({type: 'longtext'})
	@Field(() => String)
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

	@ManyToOne(() => Monster, (m) => m.features)
	monster: Monster;

	@ManyToOne(() => MonsterLair, (g) => g.features)
	monsterLair: MonsterLair;
}
