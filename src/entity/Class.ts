import {Entity, PrimaryColumn, Column, OneToMany, BaseEntity, ManyToMany} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {SubClass} from './SubClass';
import {Feature} from './Feature';
import {Spell} from './Spell';
import {JsonScalar} from '../JsonScalar';
import {Ability, GrammaticalCase, Source} from '../enums';
import {Any} from '../Any';

@Entity()
@ObjectType()
export class Class extends BaseEntity {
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
	proficiencies: string;

	@Column({type: 'text'})
	@Field()
	equipment: string;

	@Column()
	@Field()
	subClassTitle: string;

	@Column({type: 'text'})
	@Field()
	subClassDescription: string;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source!], {nullable: true})
	source: Source[];

	// Массив колонок для таблицы
	@Column('simple-array')
	@Field(() => [String])
	columns: string[];

	// Тут массив json-объектов для таблицы. Ключи из columns
	@Column('simple-json')
	@Field(() => JsonScalar)
	levels: string;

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

	@OneToMany(() => Feature, (cf) => cf.class, {
		eager: true,
		cascade: true,
	})
	@Field(() => [Feature], {nullable: true})
	features: Feature[];

	@ManyToMany(() => Spell, (spell) => spell.classes, {nullable: true})
	@Field((type) => [Spell], {nullable: true})
	spells: Spell[];
}
