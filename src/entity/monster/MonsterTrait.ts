import {Column, Entity, ManyToOne} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Any} from '../../Any';
import {Monster} from './Monster';
import {MonsterLair} from './MonsterLair';
import {MonsterTraitBase} from './MonsterTraitBase';

@Entity()
@ObjectType()
export class MonsterTrait extends MonsterTraitBase {
	@ManyToOne(() => Monster, (m) => m.features)
	monster: Monster;

	@ManyToOne(() => MonsterLair, (g) => g.features)
	monsterLair: MonsterLair;

	/** данные для боя: MonsterTraitProps в dnd2 pages/sheets/character/model/combat-props.ts; null — только текст */
	@Column({type: 'json', nullable: true})
	@Field(() => Any, {nullable: true})
	props?: any;
}
