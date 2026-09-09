import {Entity, PrimaryColumn, Column, BaseEntity, OneToOne, ManyToMany, JoinTable} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Feature} from './Feature';
import {Ability, Source} from '../enums';
import {Image} from './Image';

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

	@ManyToMany(() => Image, (image) => image.origins, {nullable: true})
	@JoinTable()
	@Field((type) => [Image], {nullable: true})
	images: Image[];
}
