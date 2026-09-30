import {Entity, Column, ManyToMany, JoinTable, OneToMany} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Class} from '../class/Class';
import {SubClass} from '../class/SubClass';
import {Feat} from '../feat/Feat';
import {Specie} from '../specie/Specie';
import {Feature} from '../feature/Feature';
import {Image} from '../image/Image';
import {SpellImage} from './SpellImage';
import {SpellBase} from './SpellBase';
import {Any} from '../../Any';

@Entity()
@ObjectType()
export class Spell extends SpellBase {
	@ManyToMany(() => Class, (heroClass) => heroClass.spells, {nullable: true})
	@JoinTable()
	@Field((type) => [Class], {nullable: true})
	classes: Class[];

	@ManyToMany(() => SubClass, (subClass) => subClass.spells, {nullable: true})
	@JoinTable()
	@Field((type) => [SubClass], {nullable: true})
	subClasses: SubClass[];

	@ManyToMany(() => Feat, (feat) => feat.spells, {nullable: true})
	@JoinTable()
	@Field((type) => [Feat], {nullable: true})
	feats: Feat[];

	@ManyToMany(() => Specie, (specie) => specie.spells, {nullable: true})
	@JoinTable()
	@Field((type) => [Specie], {nullable: true})
	species: Specie[];

	@ManyToMany(() => Feature, (feature) => feature.spells, {nullable: true})
	@JoinTable()
	@Field((type) => [Feature], {nullable: true})
	features: Feature[];

	@OneToMany(() => SpellImage, (l) => l.spell)
	imageLinks: SpellImage[];

	// Картинки галереи в порядке sortOrder
	@Field(() => [Image], {nullable: true})
	get images(): Image[] | null {
		if (!this.imageLinks) return null;
		return [...this.imageLinks].sort((a, b) => a.sortOrder - b.sortOrder).map((l) => l.image);
	}
	// Ссылка на то же заклинание в старой базе: по ней на странице работает переключатель
	@Column({nullable: true})
	@Field({nullable: true})
	legacySpellId?: string | null;

	@Field(() => Spell, {nullable: true})
	legacySpell?: Spell | null;

	/**
	 * Что получает цель, пока заклинание на ней действует: словарь props особенности
	 * (acBonus, unarmoredDefense, speedBonus, darkvision, resists, savingThrowAdvantage...) плюс
	 *  speedMultiplier: number;                      // Ускорение
	 *  rollBonus: [{kind: 'attack'|'save'|'check', dice: '1d4', ability?: Ability}]; // Благословение, Указание
	 *  rollMode: [{kind, ability?, mode: 'advantage'|'disadvantage'}];               // Усиление характеристики
	 *  tempHP: number|'{formula}'.
	 * В формулах доступны {level} (круг ячейки) и {spellcasting} (модификатор заклинательной характеристики).
	 */
	@Column({type: 'json', nullable: true})
	@Field(() => Any, {nullable: true})
	props?: any;

	/**
	 * Выборы при накладывании в формате choose особенности: вид урона у Защиты от энергии,
	 * характеристика у Усиления характеристики. На выбор ссылаются из props строкой '{<key>}'.
	 */
	@Column({type: 'json', nullable: true})
	@Field(() => [Any], {nullable: true})
	choose?: any[];
}
