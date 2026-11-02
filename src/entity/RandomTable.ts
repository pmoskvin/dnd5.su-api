import {Entity, PrimaryColumn, Column, Index} from 'typeorm';
import {Field, Int, ObjectType} from 'type-graphql';
import {Source} from '../enums';
import {TimestampedEntity} from './TimestampedEntity';

@ObjectType({description: 'Строка случайной таблицы: диапазон броска и ячейки'})
export class RandomTableRow {
	/** нижняя граница броска; у таблиц без броска — порядковый номер */
	@Field(() => Int)
	min: number;

	@Field(() => Int)
	max: number;

	/** ячейки строки после колонки броска, markdown с разметкой сайта */
	@Field(() => [String])
	cells: string[];
}

@ObjectType({description: 'Чем таблица служит генераторам'})
export class RandomTableParams {
	/** тема сокровищ: arcana, armaments, implements, relics */
	@Field({nullable: true})
	theme?: string;

	/** редкость магических предметов: common, uncommon, rare, very-rare, legendary */
	@Field({nullable: true})
	rarity?: string;

	/** ценность каждого самоцвета или предмета искусства в таблице, ЗМ */
	@Field(() => Int, {nullable: true})
	value?: number;
}

@Entity()
@ObjectType({description: 'Случайная таблица: самоцветы, предметы искусства, магические предметы по темам, клады'})
export class RandomTable extends TimestampedEntity {
	/** слаг латиницей: gemstones-50, arcana-rare */
	@PrimaryColumn()
	@Field()
	id: string;

	@Column()
	@Field()
	title: string;

	@Column()
	@Field()
	originalTitle: string;

	/** раздел сайта, где показывается таблица: treasure */
	@Index()
	@Column({length: 30})
	@Field()
	category: string;

	/** группа внутри раздела: gemstones, art-objects, magic-items, hoard */
	@Column({length: 30})
	@Field()
	group: string;

	/** кость броска: 1d100, 1d12; пусто — таблица без броска */
	@Column({length: 20, nullable: true})
	@Field({nullable: true})
	dice?: string;

	/** подписи колонок после колонки броска */
	@Column({type: 'simple-array', nullable: true})
	@Field(() => [String], {nullable: true})
	columns: string[];

	@Column({type: 'json'})
	@Field(() => [RandomTableRow])
	rows: RandomTableRow[];

	@Column({type: 'json', nullable: true})
	@Field(() => RandomTableParams, {nullable: true})
	params?: RandomTableParams | null;

	/** пояснение над таблицей, markdown */
	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	description?: string;

	@Column({type: 'int', default: 0})
	@Field(() => Int)
	sortOrder: number;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source], {nullable: true})
	source: Source[];
}
