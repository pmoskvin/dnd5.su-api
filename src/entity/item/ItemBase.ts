import {PrimaryColumn, Column} from 'typeorm';
import {Field, Float, Int, ObjectType} from 'type-graphql';
import {RuleExcerpt} from '../RuleExcerpt';
import {Any} from '../../Any';
import {
	AgeType,
	ConditionType,
	DamageType,
	ItemRarity,
	ItemRequires,
	ItemTier,
	ItemSubType,
	ItemType,
	PoisonType,
	RechargeTime,
	Size,
	Source,
	WeaponCategory,
	WeaponMastery,
	WeaponProperty,
} from '../../enums';
import {TimestampedEntity} from '../TimestampedEntity';
import {VehicleAbilities, VehicleTrait} from './Vehicle';

@ObjectType()
export abstract class ItemBase extends TimestampedEntity {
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

	@Column({type: 'json', nullable: true})
	@Field(() => [Source!], {nullable: true})
	source: Source[];

	// (id базового предмета для типа)
	@Column({nullable: true})
	@Field({nullable: true})
	baseItemId: string;

	// (id родителя, например для свитков, музыкальных инстументов и тд)
	@Column({nullable: true})
	@Field({nullable: true})
	parentId: string;

	// Список дочерних id (тех, кто ссылается на этот через parentId)
	@Column({type: 'simple-array', nullable: true})
	@Field(() => [String], {nullable: true})
	itemIds: string[];

	// Тип: средняя броня, свиток, зелье
	@Column({type: 'text', nullable: true})
	@Field(() => ItemType, {nullable: true})
	type: ItemType;

	// Уточнение типа: лёгкая броня, оружие ближнего боя; у предмета «на любую броню» — все подходящие
	@Column({type: 'simple-array', nullable: true})
	@Field(() => [ItemSubType], {nullable: true})
	subType: ItemSubType[];

	// minor, major
	@Column({type: 'text', nullable: true})
	@Field(() => ItemTier, {nullable: true})
	tier: ItemTier;

	// Редкость rare, uncommon, common, ..
	@Column({type: 'text'})
	@Field(() => ItemRarity)
	rarity: ItemRarity;

	// Чудесный предмет
	@Column({nullable: true})
	@Field({nullable: true})
	wondrous: boolean;

	// требует настроенности
	@Column({nullable: true})
	@Field({nullable: true})
	reqAttune: boolean;

	// настроенности кого
	@Column({nullable: true})
	@Field({nullable: true})
	reqAttuneText: string;

	// Теги настроенности
	@Column({type: 'json', nullable: true})
	@Field(() => Any, {nullable: true})
	reqAttuneTags: any;

	// вес в фунтах
	@Column({type: 'float', nullable: true})
	@Field(() => Float, {nullable: true})
	weight: number;

	// Бонус к атаке заклинанием, +2
	@Column({nullable: true})
	@Field({nullable: true})
	bonusSpellAttack: string;

	// Бонус к испытанию против заклинания, +3
	@Column({nullable: true})
	@Field({nullable: true})
	bonusSpellSaveDc: string;

	// Название таблицы с сокровищами? A, B, C...
	@Column({type: 'simple-array', nullable: true})
	@Field(() => [String], {nullable: true})
	lootTables: string[];

	// Есть ли в базовых правиолах
	@Column({nullable: true})
	@Field({nullable: true})
	basicRules: boolean;

	// Цена в мм
	@Column({nullable: true})
	@Field({nullable: true})
	price: number;

	// Кол-во экипажа
	@Column({nullable: true})
	@Field(() => Int, {nullable: true})
	crew: number;

	// КБ транспорта
	@Column({nullable: true})
	@Field(() => Int, {nullable: true})
	vehAc: number;

	// ПЗ траспорта
	@Column({nullable: true})
	@Field(() => Int, {nullable: true})
	vehHp: number;

	// Скорость транспорта, футы
	@Column({nullable: true})
	@Field({nullable: true})
	vehSpeed: number;

	// Максимум пассажиров транспорта
	@Column({nullable: true})
	@Field(() => Int, {nullable: true})
	capPassenger: number;

	// Максимум груза транспорта, американские тонны
	@Column({nullable: true})
	@Field({nullable: true})
	capCargo: number;

	// Предел прочности по DMG, минимальный урон, чтобы урон вообще прошел
	@Column({nullable: true})
	@Field(() => Int, {nullable: true})
	vehDmgThresh: number;

	// Предел сбоя транспорта: урон от одного источника, после которого бросают по таблице сбоев
	@Column({nullable: true})
	@Field(() => Int, {nullable: true})
	vehMishapThresh: number;

	// Комментарий к КБ транспорта, например «19, когда неподвижен»
	@Column({nullable: true})
	@Field({nullable: true})
	vehAcNote: string;

	// Размер транспорта с блоком параметров
	@Column({type: 'text', nullable: true})
	@Field(() => Size, {nullable: true})
	vehSize: Size;

	// Характеристики транспорта с блоком параметров
	@Column({type: 'json', nullable: true})
	@Field(() => VehicleAbilities, {nullable: true})
	vehAbilities: VehicleAbilities;

	// Сколько существ среднего размера вмещает транспорт
	@Column({nullable: true})
	@Field(() => Int, {nullable: true})
	capCreature: number;

	// Максимум груза транспорта, фунты
	@Column({nullable: true})
	@Field(() => Int, {nullable: true})
	capCargoLb: number;

	// Особенности, боевые посты и ответные действия транспорта
	@Column({type: 'json', nullable: true})
	@Field(() => [VehicleTrait], {nullable: true})
	vehicleTraits: VehicleTrait[];

	// Какие хар-ки повышает
	@Column({type: 'json', nullable: true})
	@Field(() => Any, {nullable: true})
	ability: any;

	// Бонус к проверкам хар-ки, +1
	@Column({nullable: true})
	@Field({nullable: true})
	bonusAbilityCheck: string;

	// Бонус к бонусу умения, +2
	@Column({nullable: true})
	@Field({nullable: true})
	bonusProficiencyBonus: string;

	// Бонус к испытанию, +3
	@Column({nullable: true})
	@Field({nullable: true})
	bonusSavingThrow: string;

	// Заклинания, которые дает использовать [ids]
	@Column({type: 'simple-array', nullable: true})
	@Field(() => [String], {nullable: true})
	attachedSpells: string[];

	// Установленный КБ
	@Column({nullable: true})
	@Field(() => Int, {nullable: true})
	ac: number;

	// Добавляемый КБ
	@Column({nullable: true})
	@Field(() => Int, {nullable: true})
	bonusAc: number;

	// Дает ли умения в навыках?
	@Column({nullable: true})
	@Field({nullable: true})
	grantsProficiency: boolean;

	// Требования использования по Силе
	@Column({nullable: true})
	@Field(() => Int, {nullable: true})
	strength: number;

	// Дает ли помеху к скрытности
	@Column({nullable: true})
	@Field({nullable: true})
	stealth: boolean;

	// Сопротивления
	@Column({type: 'simple-array', nullable: true})
	@Field(() => [DamageType], {nullable: true})
	resist: DamageType[];

	// Уязвимости
	@Column({type: 'simple-array', nullable: true})
	@Field(() => [DamageType], {nullable: true})
	vulnerable: DamageType[];

	// Невосприимчивости
	@Column({type: 'simple-array', nullable: true})
	@Field(() => [DamageType], {nullable: true})
	immune: DamageType[];

	// Невосприимчивость к состаяниям
	@Column({type: 'simple-array', nullable: true})
	@Field(() => [ConditionType], {nullable: true})
	conditionImmune: ConditionType[];

	// Проклято?
	@Column({nullable: true})
	@Field({nullable: true})
	curse: boolean;

	// Вид яда (контактный и тд)
	@Column({type: 'text', nullable: true})
	@Field(() => PoisonType, {nullable: true})
	poisonType: PoisonType;

	// Категория оружия (простое, военное)
	@Column({type: 'text', nullable: true})
	@Field(() => WeaponCategory, {nullable: true})
	weaponCategory: WeaponCategory;

	// Свойства оружия (двуручное, фехтовальное..)
	@Column({type: 'simple-array', nullable: true})
	@Field(() => [WeaponProperty], {nullable: true})
	weaponProperty: WeaponProperty[];

	// Дистанция для дистанционного (100/200)
	@Column({nullable: true})
	@Field({nullable: true})
	range: string;

	// Урон (2d6+1)
	@Column({nullable: true})
	@Field({nullable: true})
	dmg1: string;

	// Урон для полуторного в обоих руках
	@Column({nullable: true})
	@Field({nullable: true})
	dmg2: string;

	// Тип урона
	@Column({type: 'text', nullable: true})
	@Field(() => DamageType, {nullable: true})
	dmgType: DamageType;

	// Бонус к атаке и урону, +1
	@Column({nullable: true})
	@Field({nullable: true})
	bonusWeapon: string;

	// Бонус только к урону, +1
	@Column({nullable: true})
	@Field({nullable: true})
	bonusWeaponDamage: string;

	// Разумное?
	@Column({nullable: true})
	@Field({nullable: true})
	sentient: boolean;

	// Время восстановления
	@Column({type: 'text', nullable: true})
	@Field(() => RechargeTime, {nullable: true})
	recharge: RechargeTime;

	// Кол-во зарядов восстанавливается за раз, 3 или 2d6 + 1
	@Column({nullable: true})
	@Field({nullable: true})
	rechargeAmount: string;

	// Сколько зарядов
	@Column({nullable: true})
	@Field({nullable: true})
	charges: string;

	// Вместимость, если контейнер
	@Column({type: 'json', nullable: true})
	@Field(() => Any, {nullable: true})
	containerCapacity: any;

	// Содержимое
	@Column({type: 'json', nullable: true})
	@Field(() => Any, {nullable: true})
	packContents: any;

	// Меняет скорость
	@Column({type: 'json', nullable: true})
	@Field(() => Any, {nullable: true})
	modifySpeed: any;

	// Грузоподъемность скакуна
	@Column({nullable: true})
	@Field(() => Int, {nullable: true})
	carryingCapacity: number;

	// Скорость скакуна
	@Column({nullable: true})
	@Field(() => Int, {nullable: true})
	speed: number;

	// Круг свитка
	@Column({nullable: true})
	@Field(() => Int, {nullable: true})
	spellScrollLevel: number;

	// Эпоха
	@Column({type: 'text', nullable: true})
	@Field(() => AgeType, {nullable: true})
	age: AgeType;

	// Id боеприпаса
	@Column({nullable: true})
	@Field({nullable: true})
	ammoId: string;

	// Кол-во выстрелов до перезарядки
	@Column({nullable: true})
	@Field(() => Int, {nullable: true})
	reloadCount: number;

	// Свет от предмета {bright?: number; dim: number; shape?: string}
	@Column({type: 'json', nullable: true})
	@Field(() => Any, {nullable: true})
	light: any;

	// Комментарий к mastery
	@Column({nullable: true})
	@Field({nullable: true})
	weaponMasteryNote: string;

	// Список mastery
	@Column({type: 'simple-array', nullable: true})
	@Field(() => [WeaponMastery], {nullable: true})
	weaponMastery: WeaponMastery[];

	// у предмета нет редкости, но нет цены (она формируется по редкости из этого параметра)
	@Column({type: 'text', nullable: true})
	@Field(() => ItemRarity, {nullable: true})
	valueRarity: ItemRarity;

	// Размеры {l: number; w: number; h: number}
	@Column({type: 'json', nullable: true})
	@Field(() => Any, {nullable: true})
	dimensions: any;

	// Тип в скобках {types?: ItemType[], items?: string[]; weaponCategories?: WeaponCategory[]}
	@Column({type: 'json', nullable: true})
	@Field(() => ItemRequires, {nullable: true})
	requires: ItemRequires;

	// Тип в скобках (исключения) {types?: ItemType[], items?: string[]; weaponCategories?: WeaponCategory[]}
	@Column({type: 'json', nullable: true})
	@Field(() => ItemRequires, {nullable: true})
	excludes: ItemRequires;

	@Column({type: 'json', nullable: true})
	@Field(() => [String], {nullable: true})
	sets: string[];

	/** пояснения из правил: свойства оружия, категории брони, яды, транспорт */
	@Field(() => [RuleExcerpt], {nullable: true})
	ruleExcerpts?: RuleExcerpt[] | null;
}
