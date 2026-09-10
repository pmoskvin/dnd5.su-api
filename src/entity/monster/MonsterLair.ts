import {Entity, PrimaryColumn, Column, OneToMany} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {MonsterTrait} from './MonsterTrait';
import {Monster} from './Monster';
import {TimestampedEntity} from '../TimestampedEntity';

@Entity()
@ObjectType()
export class MonsterLair extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	@Column()
	@Field()
	title: string;

	@Column()
	@Field()
	originalTitle: string;

	@Column({type: 'longtext', nullable: true})
	@Field({nullable: true})
	description: string;

	@Column({type: 'longtext', nullable: true})
	@Field({nullable: true})
	originalDescription: string;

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
