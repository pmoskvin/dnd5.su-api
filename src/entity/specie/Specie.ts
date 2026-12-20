import {Entity, PrimaryColumn, Column, OneToMany, ManyToMany, JoinTable} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Feature} from '../feature/Feature';
import {Spell} from '../spell/Spell';
import {RaceSize, Source} from '../../enums';
import {Any} from '../../Any';
import {Image} from '../image/Image';
import {SpecieImage} from './SpecieImage';
import {TimestampedEntity} from '../TimestampedEntity';

@Entity()
@ObjectType()
export class Specie extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	@Column()
	@Field()
	title: string;

	@Column()
	@Field()
	originalTitle: string;

	@Column({type: 'json', nullable: true})
	@Field((type) => [String], {nullable: true})
	alternativeTitles: string[];

	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	description: string;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source!], {nullable: true})
	source: Source[];

	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	featuresDescription: string;

	/*{
	darkvision: 60,
	}*/
	@Column({type: 'json', nullable: true})
	@Field(() => Any, {nullable: true})
	props: any;

	/** Народ, чей общий лор показывается на вкладке «Описание»: у эладрина и морского эльфа — эльфы */
	@Column({type: 'varchar', nullable: true})
	@Field(() => String, {nullable: true})
	peopleId?: string | null;

	// humanoid
	@Column()
	@Field()
	type: string;

	@Column({type: 'json'})
	@Field(() => [RaceSize!])
	sizes: RaceSize[];

	@Column()
	@Field()
	speed: number;

	@OneToMany(() => Feature, (cf) => cf.specie, {
		eager: true,
		cascade: true,
	})
	@Field(() => [Feature], {nullable: true})
	features: Feature[];

	@ManyToMany(() => Spell, (spell) => spell.species, {nullable: true})
	@Field((type) => [Spell], {nullable: true})
	spells: Spell[];

	@OneToMany(() => SpecieImage, (l) => l.specie)
	imageLinks: SpecieImage[];

	// Картинки галереи в порядке sortOrder
	@Field(() => [Image], {nullable: true})
	get images(): Image[] | null {
		if (!this.imageLinks) return null;
		return [...this.imageLinks].sort((a, b) => a.sortOrder - b.sortOrder).map((l) => l.image);
	}
}
