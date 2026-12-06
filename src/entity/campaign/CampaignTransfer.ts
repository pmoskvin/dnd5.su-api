import {BaseEntity, Column, CreateDateColumn, Entity, Generated, Index, PrimaryColumn} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Any} from '../../Any';

/**
 * item, coins — предмет или монеты; spell — заклинание на получателя; endSpell — конец Концентрации заклинателя;
 * die — кость вроде Бардовского вдохновения; damage, healing — урон и исцеление в бою, бланк применяет их сам
 */
export const TRANSFER_KINDS = [
	'item',
	'coins',
	'spell',
	'endSpell',
	'die',
	'damage',
	'healing',
	'condition',
	'effectEnd',
] as const;
export type TransferKind = (typeof TRANSFER_KINDS)[number];

/**
 * pending — ждёт ответа получателя; accepted, declined — получатель ответил;
 * cancelled — отправитель отозвал; closed — отправитель вернул себе отклонённое
 */
export type TransferStatus = 'pending' | 'accepted' | 'declined' | 'cancelled' | 'closed';

/** передача между бланками компании: получатель принимает её в своём бланке, бланк меняет сам получатель */
@Entity()
@ObjectType()
export class CampaignTransfer extends BaseEntity {
	@PrimaryColumn('uuid')
	@Generated('uuid')
	@Field()
	id: string;

	@Index()
	@Column()
	@Field()
	campaignId: string;

	/** бланк отправителя; у мастера — пусто */
	@Index()
	@Column({nullable: true})
	@Field({nullable: true})
	fromSheetId?: string;

	/** имя персонажа отправителя или «Мастер» */
	@Column()
	@Field()
	fromName: string;

	@Index()
	@Column()
	@Field()
	toSheetId: string;

	@Column()
	@Field()
	kind: string;

	@Column({type: 'json'})
	@Field(() => Any)
	payload: any;

	@Column({default: 'pending'})
	@Field()
	status: string;

	@CreateDateColumn({precision: 6})
	@Field(() => Date)
	createdAt: Date;
}
