import {Entity, Column, BaseEntity, ManyToOne, PrimaryGeneratedColumn, ManyToMany} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Monster} from './Monster';
import {ActionType, TraitType} from '../enums';
import {MonsterGroup} from './MonsterGroup';
import {MonsterLair} from './MonsterLair';
import {Spell} from './Spell';
import {Item} from './Item';

@Entity()
@ObjectType()
export class Image extends BaseEntity {
	@PrimaryGeneratedColumn('uuid')
	@Field()
	id: string;

	@Column()
	@Field()
	path: string;

	@Column()
	@Field()
	trumbPath: string;

	@Column({type: 'longtext', nullable: true})
	@Field({nullable: true})
	description?: string | null;

	@Column({type: 'longtext', nullable: true})
	@Field({nullable: true})
	originDescription?: string | null;

	@Column({nullable: true})
	@Field({nullable: true})
	credits: string;

	@Column({nullable: true})
	@Field({nullable: true})
	width: number;

	@Column({nullable: true})
	@Field({nullable: true})
	height: number;

	@ManyToMany(() => Monster, (monster) => monster.images, {nullable: true})
	@Field((type) => [Monster], {nullable: true})
	monsters: Monster[];

	@ManyToMany(() => Item, (item) => item.images, {nullable: true})
	@Field((type) => [Item], {nullable: true})
	items: Item[];
}
