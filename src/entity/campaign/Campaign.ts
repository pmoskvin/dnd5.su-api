import {Column, CreateDateColumn, Entity, Generated, Index, PrimaryColumn} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {TimestampedEntity} from '../TimestampedEntity';

/** компания мастера: бланки игроков подключаются к ней кодом */
@Entity()
@ObjectType()
export class Campaign extends TimestampedEntity {
	@PrimaryColumn('uuid')
	@Generated('uuid')
	@Field()
	id: string;

	@Index()
	@Column()
	masterId: string;

	@Column()
	@Field()
	title: string;

	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	description?: string;

	/** урон критического удара: double — кости дважды, max — кости один раз и ещё их максимум */
	@Column({length: 16, default: 'double'})
	@Field()
	critRule: string;

	/** код подключения: игрок вводит его в своём бланке */
	@Index({unique: true})
	@Column({length: 8})
	@Field()
	code: string;

	@CreateDateColumn({precision: 6})
	@Field(() => Date)
	createdAt: Date;
}
