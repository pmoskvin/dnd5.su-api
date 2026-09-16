import {Entity, OneToMany} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {MonsterTrait} from './MonsterTrait';
import {Monster} from './Monster';
import {MonsterLairBase} from './MonsterLairBase';

@Entity()
@ObjectType()
export class MonsterLair extends MonsterLairBase {
	@OneToMany(() => MonsterTrait, (t) => t.monsterLair, {
		eager: true,
		cascade: true,
	})
	@Field(() => [MonsterTrait], {nullable: true})
	features: MonsterTrait[];

	@OneToMany(() => Monster, (t) => t.monsterLair, {
		eager: true,
		cascade: true,
	})
	@Field(() => [Monster], {nullable: true})
	monsters: Monster[];
}
