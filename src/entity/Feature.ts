import {Entity, PrimaryColumn, Column, ManyToOne, BaseEntity, OneToOne, JoinColumn, ManyToMany} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Class} from './Class';
import {SubClass} from './SubClass';
import {Spell} from './Spell';
import {Specie} from './Specie';
import {Background} from './Background';
import {FeatureType, Source} from '../enums';
import {Any} from '../Any';

@Entity()
@ObjectType()
export class Feature extends BaseEntity {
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

	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	description: string;

	@Column({nullable: true})
	@Field({nullable: true})
	option: boolean;

	// Список уровней, на которых эта фича что-то делает
	@Column({type: 'simple-array', nullable: true})
	@Field(() => [String], {nullable: true})
	levels: string[];

	// Индексы соотвествуют индексам в levels. Тут названия для таблицы
	@Column({type: 'simple-array', nullable: true})
	@Field(() => [String], {nullable: true})
	levelTitles: string[];

	@Column({nullable: true, default: 0})
	@Field({nullable: true})
	order: number;

	/**
	 *  darkvision: 60,
	 *  action: { // bonusAction, reaction, attack, extendedAttack
	 *    usage: number | 'proficiency';
	 *    recharge: 'longRest' | 'shortRest'
	 *  },
	 *  resists: Array<DamageType | string>; // В качестве строки может быть ключ из choose
	 *  savingThrowConditionAdvantage: Array<ConditionType>
	 *  savingThrowAdvantage: Array<Ability>
	 *  hpIncrementEveryLevel: number;
	 *  armorProficiencies: Array<string | "heavy" | "light" | "medium" | "shields">;
	 *  weaponProficiencies: Array<string | "simple" | "martial" | "improvised">;
	 *  toolsProficiencies: Array<string>;
	 *  musicalInstrumentProficiencies: Array<string>;
	 *  gamingSetProficiencies: Array<string>;
	 *  savingThrows: Array<Ability>;
	 *  rangedAttackRoll: number
	 */
	@Column({type: 'json', nullable: true})
	@Field((returns) => Any, {nullable: true})
	props: any;

	/**
	 * Первый уровень для И, второй для ИЛИ
	 * {
	 *  key: string; // (subClass, resist, skill, skills, ability, damage, originFeets, language, gamingSet, musicalInstrument, spell, selectedSkill, item);
	 *  type?: string;// ability, class, wizardSpells, children
	 *  filters?: {
	 *    class: string[]; // Например для заклинаний
	 *    spellLevel: number[]; // Уровень заклинаний
	 *    school: string[]; // Школа
	 *    ritual: boolean;
	 *    unknown: boolean; // Убирает из списка уже добавленные сущности
	 *  }
	 *  params: { // Допараметры для выбора
	 *    abilityCap: number; // Максимум для характеристики для этого выбора
	 *    spellcastingAbility: Ability; // Для заклинаний
	 *    spellLevel: number; // Круг заклинаний
	 *    prepared: boolean; // Заклианние подготовлено
	 *    usage: number; // Количество использоваений
	 *    recharge: 'longRest' | 'shortRest'; // Когда использования перезараядаются
	 *  }
	 *  multiple?: boolean;
	 *  label?: string;
	 *  options?: Array<Array<{key: string, label: string: props:{}>>;
	 *  max?: number // (для множественного выбора;
	 *  default?: string; // key из options
	 *  change?: 'longRest'; // когда можно менять
	 * }
	 **/
	@Column({type: 'json', nullable: true})
	@Field((returns) => [Any], {nullable: true})
	choose: any[];

	@Column({nullable: true})
	@Field({nullable: true})
	classId: string;

	@Column({nullable: true})
	@Field({nullable: true})
	subClassId: string;

	@Column({nullable: true})
	@Field({nullable: true})
	specieId: string;

	@Column({nullable: true})
	@Field({nullable: true})
	backgroundId: string;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source!], {nullable: true})
	source: Source[];

	@Column({nullable: true})
	@Field({nullable: true})
	parentId?: string;

	@Column({nullable: true})
	@Field({nullable: true})
	headingLevel?: string;

	@Column({type: 'enum', enum: FeatureType, nullable: true})
	@Field(() => FeatureType, {nullable: true})
	type?: FeatureType;

	@Column({nullable: true})
	@Field({nullable: true})
	prerequisite?: string;

	@ManyToOne(() => Class, (c) => c.features)
	@Field(() => Class, {nullable: true})
	class: Class;

	@ManyToOne(() => SubClass, (subClass) => subClass.features)
	@Field(() => SubClass, {nullable: true})
	subClass: SubClass;

	@ManyToOne(() => Specie, (specie) => specie.features)
	@Field(() => Specie, {nullable: true})
	specie: Specie;

	@OneToOne(() => Background, (b) => b.feature)
	@Field(() => Background, {nullable: true})
	@JoinColumn({name: 'backgroundId'})
	background: Background;

	@ManyToMany(() => Spell, (spell) => spell.features, {nullable: true})
	@Field((type) => [Spell], {nullable: true})
	spells: Spell[];
}
