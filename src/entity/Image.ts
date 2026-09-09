import {Entity, Column, BaseEntity, ManyToOne, PrimaryGeneratedColumn, ManyToMany} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Monster} from './Monster';
import {Item} from './Item';
import {Origin} from './Origin';
import {Spell} from './Spell';
import {Feat} from './Feat';
import {Specie} from './Specie';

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

	@ManyToMany(() => Origin, (origin) => origin.images, {nullable: true})
	@Field((type) => [Origin], {nullable: true})
	origins: Origin[];

	@ManyToMany(() => Spell, (origin) => origin.images, {nullable: true})
	@Field((type) => [Spell], {nullable: true})
	spells: Spell[];

	@ManyToMany(() => Feat, (feat) => feat.images, {nullable: true})
	@Field((type) => [Feat], {nullable: true})
	feats: Feat[];

	@ManyToMany(() => Specie, (specie) => specie.images, {nullable: true})
	@Field((type) => [Specie], {nullable: true})
	species: Specie[];
}
