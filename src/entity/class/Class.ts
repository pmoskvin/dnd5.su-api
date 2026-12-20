import {Entity, Column, OneToMany, ManyToMany} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {ClassImage} from './ClassImage';
import {Image} from '../image/Image';
import {SubClass} from './SubClass';
import {Feature} from '../feature/Feature';
import {Spell} from '../spell/Spell';
import {ClassBase} from './ClassBase';

@Entity()
@ObjectType()
export class Class extends ClassBase {
	@Column({type: 'simple-array', nullable: true})
	@Field(() => [String], {nullable: true})
	alternativeTitles: string[] | null;

	@OneToMany(() => SubClass, (subClass) => subClass.class, {
		eager: true,
		cascade: true,
	})
	@Field(() => [SubClass], {nullable: true})
	subClasses: SubClass[];

	@OneToMany(() => Feature, (cf) => cf.class, {
		eager: true,
		cascade: true,
	})
	@Field(() => [Feature], {nullable: true})
	features: Feature[];

	@ManyToMany(() => Spell, (spell) => spell.classes, {nullable: true})
	@Field((type) => [Spell], {nullable: true})
	spells: Spell[];
	@OneToMany(() => ClassImage, (l) => l.class)
	imageLinks: ClassImage[];

	// Картинки галереи в порядке sortOrder
	@Field(() => [Image], {nullable: true})
	get images(): Image[] | null {
		if (!this.imageLinks) return null;
		return [...this.imageLinks].sort((a, b) => a.sortOrder - b.sortOrder).map((l) => l.image);
	}
	// Описание класса из книг 2014 года: показывается переключателем на вкладке «Общее»
	@Column({type: 'longtext', nullable: true})
	@Field(() => String, {nullable: true})
	legacyDescription?: string | null;
}
