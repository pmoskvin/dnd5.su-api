import {Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, Index} from 'typeorm';
import {Field, Int, ObjectType} from 'type-graphql';
import {TimestampedEntity} from '../TimestampedEntity';
import {GameMap} from './GameMap';

@Entity('map_path')
@Index(['mapId'])
@ObjectType()
export class MapPath extends TimestampedEntity {
	@PrimaryGeneratedColumn()
	@Field(() => Int)
	id: number;

	@Column()
	@Field()
	mapId: string;

	@ManyToOne(() => GameMap, (map) => map.paths, {onDelete: 'CASCADE'})
	@JoinColumn({name: 'mapId'})
	map: GameMap;

	/** road — большая дорога (сплошная), track — тропа (пунктир) */
	@Column({length: 20})
	@Field()
	kind: string;

	/** Плоский список координат линии в пикселях исходного изображения: [x1, y1, x2, y2, …] */
	@Column({type: 'json'})
	@Field(() => [Int])
	points: number[];
}
