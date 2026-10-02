import {Entity, PrimaryColumn, Column, ManyToMany, JoinTable, OneToMany} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Spell} from '../spell/Spell';
import {Feature} from '../feature/Feature';
import {FeatCategory, Source} from '../../enums';
import {Any} from '../../Any';
import {Image} from '../image/Image';
import {FeatImage} from './FeatImage';
import {TimestampedEntity} from '../TimestampedEntity';

@Entity()
@ObjectType()
export class Feat extends TimestampedEntity {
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

	// Только вводный текст («Вы получаете следующую пользу.»): сами пользы — особенности (feature.featId)
	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	description: string;

	/**
	 * Если любой из вариантов удовлетворяет
	 * Array<{
	 *   level?: number,
	 *   ability?: {Charisma: number}
	 *   feature?: string[]
	 *   spellcasting: boolean; (включает Spellcasting и Pact Magic)
	 *   pactMagic: boolean;
	 *   proficiency: {armor: "heavy" | "light" | "medium" | "shield"}
	 * }>
	 */
	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	prerequisite: string;

	// Можно брать больше 1 раза
	@Column({default: false, nullable: true})
	@Field({nullable: true})
	repeatable: boolean;

	/**
	 * Ключ choose-группы, задающий «вариант» черты — выбор, который определяет
	 * черту ещё на этапе получения (напр. у Посвящённого в магию — список заклинаний).
	 * Происхождение/класс может заранее фиксировать его значением variant у связи.
	 */
	@Column({nullable: true})
	@Field({nullable: true})
	variantKey: string;

	@Column({type: 'enum', enum: FeatCategory})
	@Field(() => FeatCategory)
	category: FeatCategory;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source!], {nullable: true})
	source: Source[];

	// Есть ли в базовых правиолах
	@Column({default: false, nullable: true})
	@Field({nullable: true})
	basicRules: boolean;

	@ManyToMany(() => Spell, (spell) => spell.feats, {nullable: true})
	@Field((type) => [Spell], {nullable: true})
	spells: Spell[];

	@OneToMany(() => Feature, (f) => f.feat, {
		eager: true,
		cascade: true,
	})
	@Field(() => [Feature], {nullable: true})
	features: Feature[];

	@OneToMany(() => FeatImage, (l) => l.feat)
	imageLinks: FeatImage[];

	// Картинки галереи в порядке sortOrder
	@Field(() => [Image], {nullable: true})
	get images(): Image[] | null {
		if (!this.imageLinks) return null;
		return [...this.imageLinks].sort((a, b) => a.sortOrder - b.sortOrder).map((l) => l.image);
	}
}
