import type {SheetResponderOption} from '../../lib/combat-reactions';
import type {SnapshotAura} from '../../lib/combat-passive-zones';
import {Column, CreateDateColumn, Entity, Generated, Index, PrimaryColumn} from 'typeorm';
import {Field, Int, ObjectType} from 'type-graphql';
import {Any} from '../../Any';
import {TimestampedEntity} from '../TimestampedEntity';

export type CombatSnapshot = {
	ac: number;
	hp: number;
	hpMax: number;
	temporaryHp: number;
	resistances: string[];
	immunities: string[];
	vulnerabilities: string[];
	conditions: string[];
	/** заклинание Концентрации */
	concentration?: string;
	/** бонусы испытаний: Strength, Dexterity… */
	saves?: Record<string, number>;
	/** Изворотливость: испытание Ловкости на половину урона */
	evasion?: boolean;
	/** защита без условий из особенностей и предметов: Адамантиновый доспех, Щит, ловящий стрелы */
	defense?: {critImmune?: boolean; acBonusMelee?: number; acBonusRanged?: number};
	/** ауры персонажа: формулы посчитаны, условия проверены бланком — lib/combat-passive-zones */
	auras?: SnapshotAura[];
	/** постоянная защита для атакующих: помеха атакам по нему, атаки по нему без преимущества — с названием особенности */
	passiveEffects?: {kind: 'attackedWithDisadvantage' | 'noAdvantageAgainst'; title: string}[];
	/** магия не может его усыпить: Наследие фей, Транс */
	immuneMagicSleep?: boolean;
	/** снижение получаемого урона без условий: Кольцо теплоты, Мастер тяжёлых доспехов; '{damage}' — весь урон этих видов */
	damageReduction?: {title: string; amount: string | number; damageTypes?: string[]}[];
	/** его урон не встречает Устойчивость к этим видам: Стихийный адепт, Отравитель */
	ignoreResistance?: string[];
	/** чем персонаж может ответить сейчас: ответное действие не потрачено и есть чем заплатить */
	reactions?: ReactionOption[];
	/** ответы на события вокруг: за союзника, на испытание, Контрзаклинание — lib/combat-reactions */
	responders?: SheetResponderOption[];
};

/** ответное действие, на которое бой спрашивает игрока */
export type ReactionOption = {
	key: string;
	title: string;
	/** hit — по нему попала атака; attackDamage — урон от атаки, anyDamage — любой урон, до урона */
	on: 'hit' | 'attackDamage' | 'anyDamage';
	acBonus?: number;
	halveDamage?: boolean;
	/** урон меньше на бросок: игрок бросает его, когда отвечает */
	reduceDamage?: string;
	damageTypes?: string[];
};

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

	/** что бой знает о персонаже: КБ, ПЗ, защиты, Концентрация; бланк присылает, когда это меняется */
	@Column({type: 'json', nullable: true})
	combatSnapshot?: CombatSnapshot | null;

	@CreateDateColumn({precision: 6})
	@Field(() => Date)
	createdAt: Date;
}
