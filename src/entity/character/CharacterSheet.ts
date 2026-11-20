import {Column, CreateDateColumn, Entity, Generated, Index, PrimaryColumn} from 'typeorm';
import {Field, Int, ObjectType} from 'type-graphql';
import {Any} from '../../Any';
import {TimestampedEntity} from '../TimestampedEntity';

@Entity()
@ObjectType()
export class CharacterSheet extends TimestampedEntity {
	@PrimaryColumn('uuid')
	@Generated('uuid')
	@Field()
	id: string;

	@Index()
	@Column()
	@Field()
	userId: string;

	/** имя персонажа — копия data.name для списка и сортировки */
	@Column({default: ''})
	@Field()
	name: string;

	/** состояние листа: классы, вид, происхождение, выборы особенностей, хиты и т. д. */
	@Column({type: 'json'})
	@Field(() => Any)
	data: any;

	/** компания, к которой подключён бланк; бланк бывает только в одной */
	@Index()
	@Column({nullable: true})
	@Field({nullable: true})
	campaignId?: string;

	/** растёт на 1 при каждом сохранении: по ней находятся одновременные правки с разных устройств */
	@Column({default: 1})
	@Field(() => Int)
	version: number;

	@CreateDateColumn({precision: 6})
	@Field(() => Date)
	createdAt: Date;
}
