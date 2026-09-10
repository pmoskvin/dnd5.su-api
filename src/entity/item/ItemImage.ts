import {Entity, PrimaryColumn, Column, ManyToOne, JoinColumn} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Item} from './Item';
import {Image} from '../image/Image';
import {TimestampedEntity} from '../TimestampedEntity';

// Связка «item ↔ картинка». Отдельная сущность, а не @JoinTable, чтобы держать
// порядок картинок в галерее: @ManyToMany своих колонок не допускает.
@Entity('item_image')
@ObjectType()
export class ItemImage extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	itemId: string;

	@PrimaryColumn()
	@Field()
	imageId: string;

	// Порядок в галерее: меньше — раньше
	@Column({type: 'int', default: 0})
	@Field()
	sortOrder: number;

	@ManyToOne(() => Item, (e) => e.imageLinks, {onDelete: 'CASCADE'})
	@JoinColumn({name: 'itemId'})
	item: Item;

	@ManyToOne(() => Image, (image) => image.itemLinks, {onDelete: 'CASCADE'})
	@JoinColumn({name: 'imageId'})
	@Field(() => Image)
	image: Image;
}
