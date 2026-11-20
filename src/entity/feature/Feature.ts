import {Entity, PrimaryColumn, Column, ManyToOne, OneToOne, JoinColumn, ManyToMany} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Class} from '../class/Class';
import {SubClass} from '../class/SubClass';
import {Spell} from '../spell/Spell';
import {Specie} from '../specie/Specie';
import {Feat} from '../feat/Feat';
import {FeatureType, Source} from '../../enums';
import {Any} from '../../Any';
import {TimestampedEntity} from '../TimestampedEntity';

@Entity()
@ObjectType()
export class Feature extends TimestampedEntity {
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

	// TODO: Нужно?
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
	 * Что особенность даёт автоматически. Формулы-строки: "{proficiency}", "{level}",
	 * "{Wis}" (мод. характеристики), "{dice:2d8}", "{table:Колонка}" (колонка классовой
	 * таблицы, incl. "@Cantrips"/"@PreparedSpells"/"@WeaponMastery"), "{<resourceId>-die}".
	 *
	 *  darkvision / blindsight / tremorsense / truesight: number; // футы
	 *  speed / speedBonus / flySpeed / swimSpeed / climbSpeed / burrowSpeed: number|'{formula}'
	 *  size: Size;
	 *  resists / immunities: DamageType[] | '{<choose-key>}'; // строка — ссылка на выбор
	 *  conditionImmunities: ConditionType[];
	 *  savingThrowAdvantage: Ability[];   savingThrowConditionAdvantage: ConditionType[];
	 *  savingThrowProficiency: Ability[];
	 *  unarmoredDefense: {abilities: Ability[], base: number};
	 *  acBonus: number|'{formula}';   tempHP: number|'{formula}';
	 *  abilityIncrease: {<Ability>: <+N>, cap?: 20|30}; // повышение характеристики
	 *  repeatable: true;   note?: string; // черту можно брать повторно
	 *  hpIncrementEveryLevel / hpMax: number;
	 *  extraAttack: number;   critRange: number;   unarmedDamageDie: '{dice:..}'|'{table:..}';
	 *  carryingSizeBonus: number; // считаться на N размеров больше для грузоподъёмности
	 *  damageBonus: number|'{formula}';
	 *  twoHandedDamageDieMin: number; // кости урона рукопашного оружия в двух руках не ниже N: Бой большим оружием
	 *  armorProficiencies / weaponProficiencies / toolsProficiencies /
	 *    musicalInstrumentProficiencies / gamingSetProficiencies: string[];
	 *  skillProficiencies: SkillType[];   languages: string[];
	 *  spells: [{spell: spellId, level?: number, ability?: Ability|'{chooseKey}',
	 *            usage?: number|'{formula}'|'at-will', recharge?, prepared?: boolean}];
	 *  spellcasting: {class?: classId, ability: Ability, mode: 'prepared'|'known'|'spellbook'};
	 *  afterLongRest: {heroicInspiration?: number};
	 *  resources: [{id, die?: '{dice:..}'|'{table:..}', max?: number|'{formula}',
	 *               recharge: 'shortRest'|'longRest'|'shortOrLongRest', regainsOnShortRest?: number}];
	 *  action / bonusAction / reaction / magicAction / free:
	 *    {usage?, recharge?, regainsOnShortRest?, resource?: resourceId, props?: {...}};
	 *    — props внутри действуют пока эффект активен; resource — трата очка ресурса.
	 *  usage / recharge на верхнем уровне — лимит особенности без явного действия.
	 *  levels: {"<уровень>": {...такой же props...}} — бонусы, открывающиеся с уровнем.
	 */
	@Column({type: 'json', nullable: true})
	@Field((returns) => Any, {nullable: true})
	props: any;

	/**
	 * Выборы игрока при получении особенности.
	 * choose = [ [group], [group] ... ] — внешний уровень И (каждая группа — отдельный выбор).
	 * group = {
	 *  key: string; // семантический ключ результата: 'subClass', 'skill', 'expertise',
	 *               // 'feat', 'spell', 'language', 'tool', 'weaponMastery' или свой
	 *               // ('draconic-ancestry', '<feature>-spellcasting-ability'...)
	 *  type?: string; // 'ability'|'children'|'feat'|'spell'|'skill'|'language'|'tool'|
	 *                 // 'weapon'|'feature'|'expertise'
	 *  label?: string; // по-русски
	 *  filters?: {
	 *    class?: string[];          // список класса заклинаний
	 *    spellLevel?: number[];     // круги (0 = фокус)
	 *    school?: SpellSchool[];    // буквы enum
	 *    ritual?: boolean;
	 *    featCategory?: FeatCategory[]; // 'O'|'G'|'FS'|'EB'|'PP'
	 *    featureType?: FeatureType[]|FeatureType; // для type:'feature'
	 *    weaponCategory?: WeaponCategory[];
	 *    skillProficient?: boolean; // только умелые навыки (экспертность)
	 *  }
	 *  params?: { // доппараметры применения выбора
	 *    abilityCap?: number; increase?: number; cap?: number; // для type:'ability'
	 *    spellcastingAbility?: Ability|'{chooseKey}';
	 *    prepared?: boolean; usage?: number|'{formula}'; recharge?: 'longRest'|'shortRest';
	 *  }
	 *  multiple?: boolean; // выбор нескольких сущностей
	 *  label?: string;
	 *  options?: string[] | [[{key, label, props?, choose?}]]; // плоский список ключей
	 *               // или «богатые» варианты со своими props и вложенными choose
	 *  max?: number|'{formula}'; // сколько выбрать (по умолчанию 1)
	 *  default?: string;  // рекомендуемый вариант (key из options или id сущности)
	 *  change?: 'levelUp'|'longRest'|'eachLevel'; // когда можно переподбирать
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
	featId: string;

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

	@ManyToOne(() => Feat, (feat) => feat.features)
	@Field(() => Feat, {nullable: true})
	feat: Feat;

	@ManyToMany(() => Spell, (spell) => spell.features, {nullable: true})
	@Field((type) => [Spell], {nullable: true})
	spells: Spell[];
}
