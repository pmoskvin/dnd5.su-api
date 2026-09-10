import {Entity, PrimaryColumn, Column, ManyToOne, JoinColumn} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Class} from './Class';
import {Image} from '../image/Image';
import {TimestampedEntity} from '../TimestampedEntity';

// Связка «class ↔ картинка». Отдельная сущность, а не @JoinTable, чтобы держать
// порядок картинок в галерее: @ManyToMany своих колонок не допускает.
@Entity('class_image')
@ObjectType()
export class ClassImage extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	classId: string;

	@PrimaryColumn()
	@Field()
	imageId: string;

	// Порядок в галерее: меньше — раньше
	@Column({type: 'int', default: 0})
	@Field()
	sortOrder: number;

	@ManyToOne(() => Class, (e) => e.imageLinks, {onDelete: 'CASCADE'})
	@JoinColumn({name: 'classId'})
	class: Class;

	@ManyToOne(() => Image, (image) => image.classLinks, {onDelete: 'CASCADE'})
	@JoinColumn({name: 'imageId'})
	@Field(() => Image)
	image: Image;
}
