import {Entity, PrimaryColumn, Column, ManyToOne, JoinColumn} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Monster} from './Monster';
import {Image} from '../image/Image';
import {TimestampedEntity} from '../TimestampedEntity';

// Связка «monster ↔ картинка». Отдельная сущность, а не @JoinTable, чтобы держать
// порядок картинок в галерее: @ManyToMany своих колонок не допускает.
@Entity('monster_image')
@ObjectType()
export class MonsterImage extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	monsterId: string;

	@PrimaryColumn()
	@Field()
	imageId: string;

	// Порядок в галерее: меньше — раньше
	@Column({type: 'int', default: 0})
	@Field()
	sortOrder: number;

	@ManyToOne(() => Monster, (e) => e.imageLinks, {onDelete: 'CASCADE'})
	@JoinColumn({name: 'monsterId'})
	monster: Monster;

	@ManyToOne(() => Image, (image) => image.monsterLinks, {onDelete: 'CASCADE'})
	@JoinColumn({name: 'imageId'})
	@Field(() => Image)
	image: Image;
}
