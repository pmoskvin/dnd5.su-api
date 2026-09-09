import {Entity, PrimaryColumn, Column, BaseEntity, OneToOne, ManyToMany, JoinTable, OneToMany} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Feature} from '../feature/Feature';
import {Ability, Source} from '../../enums';
import {Image} from '../image/Image';
import {OriginImage} from './OriginImage';

@Entity()
@ObjectType()
export class Origin extends BaseEntity {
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
