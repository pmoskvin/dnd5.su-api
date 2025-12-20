import {Entity, PrimaryColumn, Column, BaseEntity, OneToOne} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Feature} from './Feature';
import {Ability, Source} from '../enums';

@Entity()
@ObjectType()
export class Background extends BaseEntity {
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

	// Есть ли в базовых правиолах
	@Column({default: false, nullable: true})
	@Field({nullable: true})
	basicRules: boolean;

	@Column({type: 'text'})
	@Field()
	description: string;

	@Column({type: 'simple-array', nullable: true})
	@Field(() => [Ability], {nullable: true})
	abilities: Ability[];

	@Column({type: 'text'})
	@Field()
	proficiencies: string;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source!], {nullable: true})
	source: Source[];

	@Column({nullable: true, default: 0})
	@Field({nullable: true})
	order: number;

	@OneToOne(() => Feature, (cf) => cf.background, {
		eager: true,
		cascade: true,
	})
	@Field(() => Feature, {nullable: true})
	feature: Feature;
}
