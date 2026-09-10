import {Entity, PrimaryColumn, Column, ManyToOne, JoinColumn} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {SubClass} from './SubClass';
import {Image} from '../image/Image';
import {TimestampedEntity} from '../TimestampedEntity';

// Связка «subClass ↔ картинка». Отдельная сущность, а не @JoinTable, чтобы держать
// порядок картинок в галерее: @ManyToMany своих колонок не допускает.
@Entity('sub_class_image')
@ObjectType()
export class SubClassImage extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	subClassId: string;

	@PrimaryColumn()
	@Field()
	imageId: string;

	// Порядок в галерее: меньше — раньше
	@Column({type: 'int', default: 0})
	@Field()
	sortOrder: number;

	@ManyToOne(() => SubClass, (e) => e.imageLinks, {onDelete: 'CASCADE'})
	@JoinColumn({name: 'subClassId'})
	subClass: SubClass;

	@ManyToOne(() => Image, (image) => image.subClassLinks, {onDelete: 'CASCADE'})
	@JoinColumn({name: 'imageId'})
	@Field(() => Image)
	image: Image;
}
