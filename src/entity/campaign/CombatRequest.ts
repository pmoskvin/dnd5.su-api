import {BaseEntity, Column, CreateDateColumn, Entity, Generated, Index, PrimaryColumn} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Any} from '../../Any';

/**
 * save — испытание персонажа: игрок бросает или вписывает итог;
 * reaction — можно ответить до попадания или урона (Щит, Невероятное уклонение);
 * legendaryResistance — чудовище провалило испытание, мастер решает, тратить ли Легендарную устойчивость
 * reactionOffer — чудовище может ответить ударом (Адское возмездие); бой не ждёт, мастер применяет сам
 */
export type CombatRequestKind = 'save' | 'reaction' | 'legendaryResistance' | 'reactionOffer';

/** вопрос бою к участнику: бой ждёт ответа и продолжает урон или попадание по нему */
@Entity()
@ObjectType()
export class CombatRequest extends BaseEntity {
	@PrimaryColumn('uuid')
	@Generated('uuid')
	@Field()
	id: string;

	@Index()
	@Column()
	@Field()
	encounterId: string;

	@Column({length: 32})
	@Field(() => String)
	kind: CombatRequestKind;

	/** кого спрашивают: участник сцены */
	@Index()
	@Column()
	@Field()
	targetKey: string;

	/** что спрашивают: для окна в бланке и для продолжения боя */
	@Column({type: 'json'})
	@Field(() => Any)
	payload: any;

	/** pending — ждёт ответа, answered — ответили, skipped — мастер решил за участника */
	@Column({length: 16, default: 'pending'})
	@Field()
	status: string;

	@Column({type: 'json', nullable: true})
	@Field(() => Any, {nullable: true})
	answer?: any;

	@CreateDateColumn({precision: 6})
	@Field(() => Date)
	createdAt: Date;
}
