import {Entity, PrimaryColumn, Column, BaseEntity, ManyToMany, JoinTable} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Spell} from './Spell';
import {FeatCategory, Source} from '../enums';
import {Any} from '../Any';
import {Image} from './Image';

@Entity()
@ObjectType()
export class Feat extends BaseEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	@Column()
	@Field()
	title: string;

	@Column()
	@Field()
	originalTitle: string;

	@Column({type: 'simple-array', nullable: true})
	@Field(() => [String], {nullable: true})
	alternativeTitles: string[];

	@Column({type: 'text'})
	@Field()
	description: string;

	/**
	 * Если любой из вариантов удовлетворяет
	 * Array<{
	 *   level?: number,
	 *   ability?: {Charisma: number}
	 *   feature?: string[]
	 *   spellcasting: boolean; (включает Spellcasting и Pact Magic)
	 *   pactMagic: boolean;
	 *   proficiency: {armor: "heavy" | "light" | "medium" | "shield"}
	 * }>
	 */
	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	prerequisite: string;

	// Можно брать больше 1 раза
	@Column({default: false, nullable: true})
	@Field({nullable: true})
	repeatable: boolean;

	@Column({type: 'enum', enum: FeatCategory})
	@Field(() => FeatCategory)
	category: FeatCategory;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source!], {nullable: true})
	source: Source[];

	// Есть ли в базовых правиолах
	@Column({default: false, nullable: true})
	@Field({nullable: true})
	basicRules: boolean;

	@ManyToMany(() => Spell, (spell) => spell.feats, {nullable: true})
	@Field((type) => [Spell], {nullable: true})
	spells: Spell[];

	@ManyToMany(() => Image, (image) => image.feats, {nullable: true})
	@JoinTable()
	@Field((type) => [Image], {nullable: true})
	images: Image[];
}
