import {Entity, PrimaryColumn, Column, OneToMany} from 'typeorm';
import {Field, Float, Int, ObjectType} from 'type-graphql';
import {TimestampedEntity} from '../TimestampedEntity';
import {MapLabel} from './MapLabel';
import {MapPath} from './MapPath';

@Entity('game_map')
@ObjectType()
export class GameMap extends TimestampedEntity {
	/** слаг латиницей: faerun */
	@PrimaryColumn()
	@Field()
	id: string;

	@Column()
	@Field()
	title: string;

	@Column()
	@Field()
	originalTitle: string;

	@Column({type: 'int', default: 0})
	@Field(() => Int)
	order: number;

	/** Описание карты: markdown, показывается в списке карт и в SEO */
	@Column({type: 'longtext', nullable: true})
	@Field({nullable: true})
	description?: string | null;

	/** Превью для списка карт и главной: путь от корня dnd2-images, варианты 200/400/900 рядом, как у картинок */
	@Column({nullable: true})
	@Field(() => String, {nullable: true})
	preview?: string | null;

	/** Размер исходного изображения в пикселях: в этих координатах заданы подписи, дороги и регионы */
	@Column({type: 'int'})
	@Field(() => Int)
	width: number;

	@Column({type: 'int'})
	@Field(() => Int)
	height: number;

	/** Каталог тайлов от корня dnd2-images; тайлы лежат как {z}/{y}/{x}.webp */
	@Column()
	@Field()
	tilePath: string;

	@Column({type: 'int', default: 256})
	@Field(() => Int)
	tileSize: number;

	/** Уровень, на котором тайл совпадает с исходником пиксель в пиксель */
	@Column({type: 'int'})
	@Field(() => Int)
	maxZoom: number;

	/** Сколько миль в одном пикселе исходного изображения: для шкалы и линейки */
	@Column({type: 'double', nullable: true})
	@Field(() => Float, {nullable: true})
	milesPerPixel?: number | null;

	@OneToMany(() => MapLabel, (label) => label.map)
	labels?: MapLabel[];

	@OneToMany(() => MapPath, (path) => path.map)
	paths?: MapPath[];
}
