import {Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, Index} from 'typeorm';
import {Field, Float, Int, ObjectType} from 'type-graphql';
import {TimestampedEntity} from '../TimestampedEntity';
import {WikiArticle} from '../WikiArticle';
import {GameMap} from './GameMap';

@Entity('map_label')
@Index(['mapId'])
@ObjectType()
export class MapLabel extends TimestampedEntity {
	@PrimaryGeneratedColumn()
	@Field(() => Int)
	id: number;

	@Column()
	@Field()
	mapId: string;

	@ManyToOne(() => GameMap, (map) => map.labels, {onDelete: 'CASCADE'})
	@JoinColumn({name: 'mapId'})
	map: GameMap;

	@Column()
	@Field()
	title: string;

	@Column()
	@Field()
	originalTitle: string;

	/** Слой карты: surface — поверхность, underdark — Подземье */
	@Column({length: 20, default: 'surface'})
	@Field()
	layer: string;

	/**
	 * Что подписано: settlement (место со значком), region, sea, lake, river, forest, mountains, hills,
	 * terrain, swamp, desert, glacier, island, road, place, scale (подпись шкалы расстояний);
	 * в Подземье — underdark-area (зона глубины), underdark-region, underdark-place
	 */
	@Column({length: 20})
	@Field()
	kind: string;

	/** Значок места: city, town, village, castle, ruin, peak, dungeon, tower, site, bridge; в Подземье — глубина: upper, middle, lower, all */
	@Column({length: 20, nullable: true})
	@Field(() => String, {nullable: true})
	marker?: string | null;

	/** Как подпись привязана к точке x, y: start — левым краем, end — правым, center — серединой */
	@Column({length: 10, default: 'center'})
	@Field()
	align: string;

	/** Точка привязки подписи в пикселях исходного изображения */
	@Column({type: 'int'})
	@Field(() => Int)
	x: number;

	@Column({type: 'int'})
	@Field(() => Int)
	y: number;

	/** Наклон строки в градусах, по часовой стрелке */
	@Column({type: 'float', default: 0})
	@Field(() => Float)
	angle: number;

	/** Высота строчных букв на исходной карте, в пикселях: по ней подпись масштабируется вместе с картой */
	@Column({type: 'int'})
	@Field(() => Int)
	size: number;

	/** Сколько строк занимает подпись на исходной карте */
	@Column({type: 'int', default: 1})
	@Field(() => Int)
	lines: number;

	/** Положение значка, если он есть */
	@Column({type: 'int', nullable: true})
	@Field(() => Int, {nullable: true})
	markerX?: number | null;

	@Column({type: 'int', nullable: true})
	@Field(() => Int, {nullable: true})
	markerY?: number | null;

	/** Граница региона: кольца из плоских списков координат [x1, y1, x2, y2, …] */
	@Column({type: 'json', nullable: true})
	@Field(() => [[Int]], {nullable: true})
	polygon?: number[][] | null;

	@Column({nullable: true})
	@Field(() => String, {nullable: true})
	wikiArticleId?: string | null;

	@ManyToOne(() => WikiArticle, {nullable: true, onDelete: 'SET NULL'})
	@JoinColumn({name: 'wikiArticleId'})
	wikiArticle?: WikiArticle | null;
}
