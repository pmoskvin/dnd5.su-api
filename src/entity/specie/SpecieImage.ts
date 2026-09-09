import {Entity, PrimaryColumn, Column, BaseEntity, ManyToOne, JoinColumn} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Specie} from './Specie';
import {Image} from '../image/Image';

// Связка «specie ↔ картинка». Отдельная сущность, а не @JoinTable, чтобы держать
// порядок картинок в галерее: @ManyToMany своих колонок не допускает.
@Entity('specie_image')
@ObjectType()
export class SpecieImage extends BaseEntity {
	@PrimaryColumn()
	@Field()
	specieId: string;

	@PrimaryColumn()
	@Field()
	imageId: string;

	// Порядок в галерее: меньше — раньше
	@Column({type: 'int', default: 0})
	@Field()
	sortOrder: number;

	@ManyToOne(() => Specie, (e) => e.imageLinks, {onDelete: 'CASCADE'})
	@JoinColumn({name: 'specieId'})
	specie: Specie;

	@ManyToOne(() => Image, (image) => image.specieLinks, {onDelete: 'CASCADE'})
	@JoinColumn({name: 'imageId'})
	@Field(() => Image)
	image: Image;
}
