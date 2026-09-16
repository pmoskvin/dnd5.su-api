import {Entity, ManyToOne} from 'typeorm';
import {ObjectType} from 'type-graphql';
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
}
