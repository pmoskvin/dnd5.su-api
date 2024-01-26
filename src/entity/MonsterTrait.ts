import {Entity, Column, BaseEntity, ManyToOne, PrimaryGeneratedColumn} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Monster} from './Monster';
import {TraitType} from '../enums';

@Entity()
@ObjectType()
export class MonsterTrait extends BaseEntity {
	@PrimaryGeneratedColumn('uuid')
	@Field()
	id: string;

	@Column()
	@Field()
	title: string;

	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	description?: string | null;

	@Column({type: 'enum', enum: TraitType})
	@Field((type) => TraitType)
	type: TraitType;

	@Column()
	@Field()
	order: string;

	@ManyToOne(() => Monster, (m) => m.features)
	monster: Monster;
}
