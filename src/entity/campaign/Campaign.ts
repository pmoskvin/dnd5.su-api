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

	/** застигнутые врасплох: disadvantage — помеха к Инициативе (2024), skipTurn — пропуск первого хода (2014) */
	@Column({length: 16, default: 'disadvantage'})
	@Field()
	surpriseRule: string;

	/** ПЗ существ в сцене: бросаются по формуле блока параметров у каждого, а не среднее */
	@Column({default: false})
	@Field()
	rollMonsterHp: boolean;

	/** пачка одинаковых существ ходит с одной Инициативой; иначе у каждого своя */
	@Column({default: true})
	@Field()
	groupInitiative: boolean;

	/** код подключения: игрок вводит его в своём бланке */
	@Index({unique: true})
	@Column({length: 8})
	@Field()
	code: string;

	@CreateDateColumn({precision: 6})
	@Field(() => Date)
	createdAt: Date;
}
