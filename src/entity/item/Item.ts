import {Entity, OneToMany, Column} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Monster} from '../monster/Monster';
import {Image} from '../image/Image';
import {ItemImage} from './ItemImage';
import {ItemBase} from './ItemBase';
import {Any} from '../../Any';

@Entity()
@ObjectType()
export class Item extends ItemBase {
	@Field(() => Item, {nullable: true})
	baseItem: Item;

	/* generic. description родителя выводится у ребенка. [genericDescription] - только для родителя */
	@Field(() => Item, {nullable: true})
	parentItem: Item;

	@Field(() => Item, {nullable: true})
	ammoItem: Item;

	@Field(() => Monster, {nullable: true})
	mountMonster: Monster | null;

	@OneToMany(() => ItemImage, (l) => l.item)
	imageLinks: ItemImage[];

	// Картинки галереи в порядке sortOrder
	@Field(() => [Image], {nullable: true})
	get images(): Image[] | null {
		if (!this.imageLinks) return null;
		return [...this.imageLinks].sort((a, b) => a.sortOrder - b.sortOrder).map((l) => l.image);
	}
	// Ссылка на тот же предмет в старой базе: по ней на странице работает переключатель
	@Column({nullable: true})
	@Field({nullable: true})
	legacyItemId?: string | null;

	@Field(() => Item, {nullable: true})
	legacyItem?: Item | null;

	/**
	 * Что предмет даёт персонажу в листе. Внутри частей — тот же словарь, что у props особенности
	 * (acBonus, resists, immunities, conditionImmunities, spells, resources, action/bonusAction/reaction,
	 * speed/flySpeed/..., savingThrowAdvantage и т.д.), плюс ключи, нужные только предметам:
	 *  savingThrowBonus / abilityCheckBonus / spellAttackBonus / spellSaveDcBonus / proficiencyBonus: number;
	 *  abilityMinimum: {<Ability>: N}; // характеристика не ниже N: Рукавицы мощи огра
	 *  weapon: {attackBonus?: number, damageBonus?: number, extraDamage?: [{dice: '1d6', type: DamageType}]};
	 *          // к атакам самим этим предметом; части equipped и attuned складываются
	 *  unarmedStrike: {attackBonus?: number, damageBonus?: number}; // Обмотки безоружной мощи
	 *  resources: [{id: 'charges', max, recharge: 'dawn'|'dusk'|'longRest'|..., regain?: '1d6+1'}] — заряды;
	 *  spells: [{spell, resource?: 'charges', cost?: number, saveDc?: number, attackBonus?: number}].
	 *
	 * props = {
	 *  equipped?: {...}; // пока предмет надет, в руках или используется
	 *  attuned?: {...};  // только если персонаж настроен на предмет (и предмет надет)
	 *  used?: {...};     // эффект после применения (зелье сопротивления), лист его сам не применяет
	 *  use?: {kind: 'action'|'attack'|'bonusAction'|..., damage?, damageType?, save?: {ability, dc}, area?, healing?};
	 *                    // действие расходуемого предмета: применение тратит один предмет (Кислота, Зелье исцеления)
	 * }
	 * Предмет без настройки пишет магию в equipped. Предмет с настройкой пишет в equipped только то,
	 * что работает без неё, а магию — в attuned. КБ и урон самого доспеха и оружия остаются в ac/dmg1.
	 */
	@Column({type: 'json', nullable: true})
	@Field(() => Any, {nullable: true})
	props?: any;

	/**
	 * Выборы, когда предмет попадает в снаряжение: формат choose особенности.
	 * Для предметов добавлен type:'item' с filters {itemType?: ItemType[], armorKind?: ('Light'|'Medium'|'Heavy'|'Shield')[],
	 * weaponCategory?: WeaponCategory[]}: key 'baseItem' — конкретный доспех или оружие для «Броня +1», «Оружие +1».
	 * На выбор ссылаются из props строкой '{<key>}', как у особенностей.
	 */
	@Column({type: 'json', nullable: true})
	@Field(() => [Any], {nullable: true})
	choose?: any[];
}
