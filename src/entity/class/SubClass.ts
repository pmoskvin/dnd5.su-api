import {Entity, PrimaryColumn, Column, ManyToOne, OneToMany, ManyToMany} from 'typeorm';
import {SubClassImage} from './SubClassImage';
import {Image} from '../image/Image';
import {Field, ObjectType} from 'type-graphql';
import {Class} from './Class';
import {Feature} from '../feature/Feature';
import {Spell} from '../spell/Spell';
import {Source} from '../../enums';
import {Any} from '../../Any';
import {TimestampedEntity} from '../TimestampedEntity';

@Entity()
@ObjectType()
export class SubClass extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	@Column()
	@Field()
	title: string;

	@Column()
	@Field()
	caption: string;

	@Column()
	@Field()
	originalTitle: string;

	@Column({type: 'simple-array', nullable: true})
	@Field(() => [String], {nullable: true})
	alternativeTitles: string[];

	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	shortDescription: string;

	@Column({type: 'text'})
	@Field()
	description: string;

	@Column()
	@Field()
	classId: string;

	@Field()
	classTitle: string;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source!], {nullable: true})
	source: Source[];

	@Column({type: 'json', nullable: true})
	@Field(() => Any, {nullable: true})
	props: any;

	@Column({nullable: true, default: 0})
	@Field({nullable: true})
	order: number;

	@ManyToOne(() => Class, (c) => c.subClasses)
	@Field(() => Class)
	class: Class;

	@OneToMany(() => Feature, (cf) => cf.subClass, {
		eager: true,
		cascade: true,
	})
	@Field(() => [Feature])
	features: Feature[];

	@ManyToMany(() => Spell, (spell) => spell.subClasses, {nullable: true})
	@Field((type) => [Spell], {nullable: true})
	spells: Spell[];
	@OneToMany(() => SubClassImage, (l) => l.subClass)
	imageLinks: SubClassImage[];

	// Картинки галереи в порядке sortOrder
	@Field(() => [Image], {nullable: true})
	get images(): Image[] | null {
		if (!this.imageLinks) return null;
		return [...this.imageLinks].sort((a, b) => a.sortOrder - b.sortOrder).map((l) => l.image);
	}
}
