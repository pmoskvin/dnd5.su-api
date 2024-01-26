import {Entity, PrimaryColumn, Column, BaseEntity, OneToOne} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {ClassFeature} from './ClassFeature';
import {Source} from '../enums';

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

	@Column({type: 'text'})
	@Field()
	description: string;

	@Column({nullable: true})
	@Field({nullable: true})
	specializationTitle: string;

	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	specialization: string;

	@Column({type: 'text'})
	@Field()
	suggestedCharacteristics: string;

	@Column({type: 'text'})
	@Field()
	proficiencies: string;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source!], {nullable: true})
	source: Source[];

	@Column({nullable: true, default: 0})
	@Field({nullable: true})
	order: number;

	@OneToOne(() => ClassFeature, (cf) => cf.background, {
		eager: true,
		cascade: true,
	})
	@Field(() => ClassFeature, {nullable: true})
	feature: ClassFeature;
}
