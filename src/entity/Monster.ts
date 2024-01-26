import {Entity, PrimaryColumn, Column, BaseEntity, OneToMany, ManyToOne} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {MonsterTrait} from './MonsterTrait';
import {MonsterGroup} from './MonsterGroup';
import {Size, Source} from '../enums';
import {Item} from './Item';

@Entity()
@ObjectType()
export class Monster extends BaseEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	@Column()
	@Field()
	title: string;

	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	description?: string | null;

	@Column()
	@Field()
	originalTitle: string;

	@Column()
	@Field()
	typeLine: string;

	@Column({type: 'enum', enum: Size})
	@Field((type) => Size)
	size: string;

	@Column()
	@Field()
	type: string;

	@Column({nullable: true})
	@Field({nullable: true})
	subType?: string | null;

	@Column()
	@Field()
	alignment: string;

	@Column()
	@Field()
	ac: string;

	@Column()
	@Field()
	hp: string;

	@Column()
	@Field()
	speed: string;

	@Column()
	@Field()
	str: number;

	@Column()
	@Field()
	dex: number;

	@Column()
	@Field()
	con: number;

	@Column()
	@Field()
	int: number;

	@Column()
	@Field()
	wis: number;

	@Column()
	@Field()
	cha: number;

	@Column('simple-array', {nullable: true})
	@Field(() => [String], {nullable: true})
	skills?: string | null;

	@Column()
	@Field()
	passive: number;

	@Column({nullable: true})
	@Field({nullable: true})
	languages?: string | null;

	@Column()
	@Field()
	cr: string;

	@Column('simple-array', {nullable: true})
	@Field(() => [String], {nullable: true})
	biom?: string | null;

	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	legendaryDescription?: string | null;

	@Column({nullable: true})
	@Field({nullable: true})
	senses?: string | null;

	@Column({nullable: true})
	@Field({nullable: true})
	saves?: string | null;

	@Column({nullable: true})
	@Field({nullable: true})
	immune?: string | null;

	@Column({nullable: true})
	@Field({nullable: true})
	conditionImmune?: string | null;

	@Column({nullable: true})
	@Field({nullable: true})
	resist?: string | null;

	@Column({nullable: true})
	@Field({nullable: true})
	vulnerable?: string | null;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source!], {nullable: true})
	source: Source[];

	@Column()
	@Field()
	order: number;

	@Column({nullable: true})
	@Field({nullable: true})
	groupId?: string | null;

	@Field(() => [MonsterGroup], {nullable: true})
	groups?: MonsterGroup[] | null;

	@OneToMany(() => MonsterTrait, (t) => t.monster, {
		eager: true,
		cascade: true,
	})
	@Field(() => [MonsterTrait], {nullable: true})
	features: MonsterTrait[];

	@OneToMany(() => MonsterTrait, (t) => t.monster, {
		eager: true,
		cascade: true,
	})
	@Field(() => [MonsterTrait], {nullable: true})
	actions: MonsterTrait[];

	@OneToMany(() => MonsterTrait, (t) => t.monster, {
		eager: true,
		cascade: true,
	})
	@Field(() => [MonsterTrait], {nullable: true})
	reactions: MonsterTrait[];

	@OneToMany(() => MonsterTrait, (t) => t.monster, {
		eager: true,
		cascade: true,
	})
	@Field(() => [MonsterTrait], {nullable: true})
	legendaryActions: MonsterTrait[];

	@Field(() => Item, {nullable: true})
	mount: Item | null;
}
