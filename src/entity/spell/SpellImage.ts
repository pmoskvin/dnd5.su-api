import {Entity, PrimaryColumn, Column, ManyToOne, JoinColumn} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Spell} from './Spell';
import {Image} from '../image/Image';
import {TimestampedEntity} from '../TimestampedEntity';

// Связка «spell ↔ картинка». Отдельная сущность, а не @JoinTable, чтобы держать
// порядок картинок в галерее: @ManyToMany своих колонок не допускает.
@Entity('spell_image')
@ObjectType()
export class SpellImage extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	spellId: string;

	@PrimaryColumn()
	@Field()
	imageId: string;

	// Порядок в галерее: меньше — раньше
	@Column({type: 'int', default: 0})
	@Field()
	sortOrder: number;

	@ManyToOne(() => Spell, (e) => e.imageLinks, {onDelete: 'CASCADE'})
	@JoinColumn({name: 'spellId'})
	spell: Spell;

	@ManyToOne(() => Image, (image) => image.spellLinks, {onDelete: 'CASCADE'})
	@JoinColumn({name: 'imageId'})
	@Field(() => Image)
	image: Image;
}
