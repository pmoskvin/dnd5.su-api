import {Entity, PrimaryColumn, Column, OneToMany, ManyToMany} from 'typeorm';
import {ClassImage} from './ClassImage';
import {Image} from '../image/Image';
import {Field, ObjectType} from 'type-graphql';
import {SubClass} from './SubClass';
import {Feature} from '../feature/Feature';
import {Spell} from '../spell/Spell';
import {Ability, GrammaticalCase, Source} from '../../enums';
import {Any} from '../../Any';
import {TimestampedEntity} from '../TimestampedEntity';

@Entity()
@ObjectType()
export class Class extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	@Column()
	@Field()
	title: string;

	@Column({type: 'json', nullable: true})
	@Field(() => GrammaticalCase)
	cases: GrammaticalCase;

	@Column()
	@Field()
	originalTitle: string;

	@Column({type: 'text'})
	@Field()
	description: string;

	@Column({type: 'text'})
	@Field()
	shortDescription: string;

	@Column({type: 'text'})
	@Field()
	multiClassing: string;

	@Column()
	@Field()
	hitDie: number;

	@Column('simple-array')
	@Field(() => [Ability])
	primaryAbility: string[];

	@Column({type: 'simple-array'})
	@Field(() => [Ability])
	saves: string[];

	@Column({type: 'text'})
	@Field()
	equipment: string;

	@Column({type: 'text'})
	@Field()
	subClassDescription: string;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source!], {nullable: true})
	source: Source[];

	// Массив колонок для таблицы
	@Column('json')
	@Field(() => [[String]], {nullable: 'itemsAndList'})
	rows: Array<Array<string | null>>;

	// Тут массив json-объектов для таблицы. Ключи из columns
	@Column('json')
	@Field(() => [String])
	columns: string[];

	@Column({type: 'json', nullable: true})
	@Field(() => Any, {nullable: true})
	props: any;

	@Column({type: 'json', nullable: true})
	@Field((returns) => Any, {nullable: true})
	choose: any;

	@OneToMany(() => SubClass, (subClass) => subClass.class, {
		eager: true,
		cascade: true,
	})
	@Field(() => [SubClass], {nullable: true})
	subClasses: SubClass[];

	@Column({default: false})
	@Field()
	hasSpells: boolean;

	@Column({type: 'json', nullable: true})
	@Field((returns) => Any, {nullable: true})
	sections: any;

	@Column({type: 'json'})
	@Field(() => [[String]], {nullable: 'itemsAndList'})
	trainingTable: string[][];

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
}
