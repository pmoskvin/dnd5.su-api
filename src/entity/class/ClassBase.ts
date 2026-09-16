import {PrimaryColumn, Column} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Ability, GrammaticalCase, Source} from '../../enums';
import {Any} from '../../Any';
import {TimestampedEntity} from '../TimestampedEntity';

@ObjectType()
export abstract class ClassBase extends TimestampedEntity {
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

	@Column({default: false})
	@Field()
	hasSpells: boolean;

	@Column({type: 'json', nullable: true})
	@Field((returns) => Any, {nullable: true})
	sections: any;

	@Column({type: 'json'})
	@Field(() => [[String]], {nullable: 'itemsAndList'})
	trainingTable: string[][];
}
