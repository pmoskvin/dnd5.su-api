import {Entity, PrimaryColumn, Column, OneToOne, ManyToMany, JoinTable, OneToMany} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Feature} from '../feature/Feature';
import {Ability, Source} from '../../enums';
import {Image} from '../image/Image';
import {OriginImage} from './OriginImage';
import {TimestampedEntity} from '../TimestampedEntity';

@Entity()
@ObjectType()
export class Origin extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	@Column()
	@Field()
	title: string;

	@Column()
	@Field()
	originalTitle: string;

	@Column({type: 'simple-array', nullable: true})
	@Field(() => [String], {nullable: true})
	alternativeTitles: string[];

	@Column({type: 'text'})
	@Field()
	description: string;

	@Column({type: 'text'})
	@Field()
	abilities: string;

	@Column({type: 'text'})
	@Field()
	feat: string;

	/** Черта происхождения (id). NULL — черта выбирается игроком (см. featCategory). */
	@Column({nullable: true})
	@Field({nullable: true})
	featId: string;

	/**
	 * Значение «варианта» черты (см. Feat.variantKey), зафиксированное происхождением —
	 * напр. у Посвящённого в магию «(Жрец)» фиксирует список заклинаний в 'cleric'.
	 */
	@Column({nullable: true})
	@Field({nullable: true})
	featVariant: string;

	/** Если черта выбирается игроком — категория FeatCategory, ограничивающая выбор (напр. 'PP'). */
	@Column({nullable: true})
	@Field({nullable: true})
	featCategory: string;

	@Column({type: 'text'})
	@Field()
	skills: string;

	@Column({type: 'text'})
	@Field()
	instruments: string;

	@Column({type: 'text'})
	@Field()
	equipment: string;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source!], {nullable: true})
	source: Source[];

	@OneToMany(() => OriginImage, (l) => l.origin)
	imageLinks: OriginImage[];

	// Картинки галереи в порядке sortOrder
	@Field(() => [Image], {nullable: true})
	get images(): Image[] | null {
		if (!this.imageLinks) return null;
		return [...this.imageLinks].sort((a, b) => a.sortOrder - b.sortOrder).map((l) => l.image);
	}
}
