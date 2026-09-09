import {Entity, PrimaryColumn, Column, OneToMany, BaseEntity, ManyToMany, JoinTable} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Feature} from './Feature';
import {Spell} from './Spell';
import {RaceSize, Source} from '../enums';
import {Any} from '../Any';
import {Image} from './Image';

@Entity()
@ObjectType()
export class Specie extends BaseEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	@Column()
	@Field()
	title: string;

	@Column()
	@Field()
	originalTitle: string;

	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	description: string;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source!], {nullable: true})
	source: Source[];

	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	featuresDescription: string;

	/*{
	darkvision: 60,
	}*/
	@Column({type: 'json', nullable: true})
	@Field(() => Any, {nullable: true})
	props: any;

	// humanoid
	@Column()
	@Field()
	type: string;

	@Column({type: 'json'})
	@Field(() => [RaceSize!])
	sizes: RaceSize[];

	@Column()
	@Field()
	speed: number;

	@OneToMany(() => Feature, (cf) => cf.specie, {
		eager: true,
		cascade: true,
	})
	@Field(() => [Feature], {nullable: true})
	features: Feature[];

	@ManyToMany(() => Spell, (spell) => spell.species, {nullable: true})
	@Field((type) => [Spell], {nullable: true})
	spells: Spell[];

	@ManyToMany(() => Image, (image) => image.species, {nullable: true})
	@JoinTable()
	@Field((type) => [Image], {nullable: true})
	images: Image[];
}
