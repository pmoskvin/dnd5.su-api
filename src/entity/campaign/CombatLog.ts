import {BaseEntity, Column, CreateDateColumn, Entity, Generated, Index, PrimaryColumn} from 'typeorm';
import {Field, Int, ObjectType} from 'type-graphql';

/** журнал боя: атаки, урон, исцеление, ходы; видит только мастер */
@Entity()
@ObjectType()
export class CombatLog extends BaseEntity {
	@PrimaryColumn('uuid')
	@Generated('uuid')
	@Field()
	id: string;

	@Index()
	@Column()
	@Field()
	encounterId: string;

	@Column({default: 0})
	@Field(() => Int)
	round: number;

	@Column({type: 'text'})
	@Field()
	text: string;

	@CreateDateColumn({precision: 6})
	@Field(() => Date)
	createdAt: Date;
}
