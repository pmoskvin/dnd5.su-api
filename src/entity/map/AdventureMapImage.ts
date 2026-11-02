import {Entity, PrimaryColumn, Column, ManyToOne, JoinColumn} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Image} from '../image/Image';
import {TimestampedEntity} from '../TimestampedEntity';
import {AdventureMap} from './AdventureMap';

// Связка «карта для приключения ↔ картинка», как у предметов: порядок картинок в галерее
@Entity('adventure_map_image')
@ObjectType()
export class AdventureMapImage extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	adventureMapId: string;

	@PrimaryColumn()
	@Field()
	imageId: string;

	// Порядок в галерее: меньше — раньше
	@Column({type: 'int', default: 0})
	@Field()
	sortOrder: number;

	@ManyToOne(() => AdventureMap, (map) => map.imageLinks, {onDelete: 'CASCADE'})
	@JoinColumn({name: 'adventureMapId'})
	adventureMap: AdventureMap;

	@ManyToOne(() => Image, (image) => image.adventureMapLinks, {onDelete: 'CASCADE'})
	@JoinColumn({name: 'imageId'})
	@Field(() => Image)
	image: Image;
}
