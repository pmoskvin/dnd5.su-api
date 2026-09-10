import {Entity, PrimaryColumn, Column, OneToMany, ManyToOne, ManyToMany, JoinTable, JoinColumn} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {MonsterTrait} from './MonsterTrait';
import {MonsterGroup} from './MonsterGroup';
import {Size, Source} from '../../enums';
import {Item} from '../item/Item';
import {Any} from '../../Any';
import {MonsterLair} from './MonsterLair';
import {Image} from '../image/Image';
import {MonsterImage} from './MonsterImage';
import {MonsterKeyword} from './MonsterKeyword';
import {SimpleArrayTransformer} from '../../lib/SimpleArrayTransformer';
import {TimestampedEntity} from '../TimestampedEntity';

@Entity()
@ObjectType()
export class Monster extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	// Заголовок на русском
	@Column()
	@Field()
	title: string;

	// Заголовок на английском
	@Column()
	@Field()
	originalTitle: string;

	@Column({type: 'json', nullable: true})
	@Field((type) => [String], {nullable: true})
	alternativeTitles: string[];

	// Короткое имя чудовища для легендарного действия. Если не указано, будет генериться
	@Column({nullable: true})
	@Field({nullable: true})
	shortTitle?: string | null;

	@Column({type: 'longtext', nullable: true})
	@Field(() => String, {nullable: true})
	description?: string | null;

	@Column({type: 'longtext', nullable: true})
	@Field(() => String, {nullable: true})
	originalDescription?: string | null;

	// Массив размеров существа
	@Column('json', {nullable: true})
	@Field((type) => [Size], {nullable: true})
	size: Size[];

	// Тип чудовища. У типа есть subType. Если это стая - то указан swarmSize
	@Column({type: 'simple-array', transformer: SimpleArrayTransformer})
	@Field(() => [String])
	types: string[];

	// Подтип, цветной (если дракон)
	@Column('simple-array', {nullable: true})
	@Field(() => [String], {nullable: true})
	subType?: string[] | null;

	// Размер стаи
	@Column('enum', {enum: Size, nullable: true})
	@Field(() => Size, {nullable: true})
	swarmSize?: Size | null;

	// Массив мировоззрений
	@Column({type: 'simple-array', transformer: SimpleArrayTransformer, nullable: true})
	@Field(() => [String], {nullable: true})
	alignment: string[];

	// Класс брони
	@Column({nullable: true})
	@Field({nullable: true})
	ac: number;

	// Комментарий к классу брони, например  + the spell's level
	@Column({nullable: true})
	@Field({nullable: true})
	acNote: string;

	@Column()
	@Field()
	hp: string;

	/**
	 * type Speed ={
	 *   type: string; // walk, burrow, fly, swim
	 *   value: number; // Число в футах
	 *   hover?: boolean; // Может ли парить (следует вывести после fly)
	 *   note?: string; // Коммент в скобках (например, Water only у Elemental Spirit)
	 * }
	 */
	@Column({type: 'json', nullable: true})
	@Field(() => Any, {nullable: true})
	speed: any[];

	@Column()
	@Field()
	str: number;

	@Column()
	@Field()
	dex: number;

	@Column()
	@Field()
	con: number;

	@Column()
	@Field()
	int: number;

	@Column()
	@Field()
	wis: number;

	@Column()
	@Field()
	cha: number;

	// {arcana: "+1", perception: "+2"}
	@Column({type: 'json', nullable: true})
	@Field(() => Any, {nullable: true})
	skills?: any | null;

	// {dex: "+1"}
	@Column({type: 'json', nullable: true})
	@Field(() => Any, {nullable: true})
	saves?: any | null;

	/**
	 * type Immune = {
	 *     type: string, // Тип (cold, fire)
	 *     note?: string // Коммент, например Fire only
	 *     special?: string // Текст полностью заменяет элемент
	 * }
	 */
	@Column({type: 'json', nullable: true})
	@Field(() => [Any], {nullable: true})
	immune?: string | null;

	@Column({type: 'json', nullable: true})
	@Field(() => [Any], {nullable: true})
	conditionImmune?: string | null;

	@Column({type: 'json', nullable: true})
	@Field(() => [Any], {nullable: true})
	resist?: string | null;

	// Тип урона (бывает текст)
	@Column({type: 'json', nullable: true})
	@Field(() => [Any], {nullable: true})
	vulnerable?: string | null;

	/**
	 * type Sense = {
	 *     type: string, // Тип чувств (darkvision, blindsight, truesight)
	 *     value: string, // Расстояние, вроде 30 футов
	 *     note?: string // Комментарий в скобках, например unimpeded by magical darkness
	 * }
	 */
	@Column({type: 'json', nullable: true})
	@Field(() => [Any], {nullable: true})
	senses?: string | null;

	@Column()
	@Field()
	passive: number;

	/**
	 * type Language = {
	 * 		 id: string (в ответе)
	 * 		 title: string, (в ответе)
	 *     name: string', // Название языка или all (в базе)
	 *     parts?: string[], // Если язык состоит из нескольких частей (например подъязыки для Primordial)
	 *     plus?: number // Количество дополнительных языков (всеобщий и еще 5 языков) *
	 *     note?: string // Комментарий в скобках, например can't speak in bear form
	 * }
	 */
	@Column({type: 'json', nullable: true})
	@Field(() => Any, {nullable: true})
	languages?: any[] | null;

	/**
	 * type understandLanguages = {
	 *   langs?: Language[]; // языки, которые понимают
	 *   speechless?: boolean; // немой (cant speak THEM)
	 *   commands?: boolean // понимает команды
	 *   your?: boolean // понимает вас understands the languages you know
	 * }
	 */
	@Column({type: 'json', nullable: true})
	@Field(() => Any, {nullable: true})
	understandLanguages?: any | null;

	/**
	 * type Telepathy = {
	 *   distance: string, // строка расстояния, 30 футов, 1 миля
	 *   note?: string // Комментарий в скобках - works only with you (нужен перевод)
	 * }
	 */
	@Column({type: 'json', nullable: true})
	@Field(() => Any, {nullable: true})
	telepathy?: any | null;

	// Шмотки, которые у них есть. Ссылка на предмет
	// {id: 'item-id', count?: 2}
	@Column('json', {nullable: true})
	@Field(() => [Any], {nullable: true})
	gear?: any[] | null;

	// КО для расчета ПО
	@Column({nullable: true})
	@Field({nullable: true})
	cr: string;

	// ПО, если в логове
	@Column({nullable: true})
	@Field({nullable: true})
	xpLair: number;

	// Умножается на Бонус умения для получения бонусы инициативы
	@Column({nullable: true})
	@Field({nullable: true})
	initiativeProfBonus: number;

	// Заметка для бонуса умения (для призываемых заклианием существ)
	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	proficiencyNote?: string | null;

	// Количество легендарных действий в логове
	@Column({nullable: true})
	@Field({nullable: true})
	legendaryActionsLairCount: number;

	// Количество легендарных действий
	@Column({nullable: true})
	@Field({nullable: true})
	legendaryActionsCount: number;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source!], {nullable: true})
	source: Source[];

	@Column({nullable: true})
	@Field({nullable: true})
	groupTmp?: string | null;

	@Column({nullable: true})
	@Field({nullable: true})
	groupId?: string | null;

	@Column({nullable: true})
	@Field({nullable: true})
	keywordId?: string | null;

	@Column({nullable: true})
	@Field({nullable: true})
	lairGroupId?: string | null;

	/*@Field(() => [MonsterGroup], {nullable: true})
	groups?: MonsterGroup[] | null;*/

	@Field(() => MonsterGroup, {nullable: true})
	group?: MonsterGroup | null;

	@Field(() => [MonsterKeyword], {nullable: true})
	keywords?: MonsterKeyword[] | null;

	@OneToMany(() => MonsterTrait, (t) => t.monster, {
		eager: true,
		cascade: true,
	})
	@Field(() => [MonsterTrait], {nullable: true})
	features: MonsterTrait[];

	@OneToMany(() => MonsterTrait, (t) => t.monster, {
		eager: true,
		cascade: true,
	})
	@Field(() => [MonsterTrait], {nullable: true})
	actions: MonsterTrait[];

	@OneToMany(() => MonsterTrait, (t) => t.monster, {
		eager: true,
		cascade: true,
	})
	@Field(() => [MonsterTrait], {nullable: true})
	reactions: MonsterTrait[];

	@OneToMany(() => MonsterTrait, (t) => t.monster, {
		eager: true,
		cascade: true,
	})
	@Field(() => [MonsterTrait], {nullable: true})
	bonusActions: MonsterTrait[];

	@OneToMany(() => MonsterTrait, (t) => t.monster, {
		eager: true,
		cascade: true,
	})
	@Field(() => [MonsterTrait], {nullable: true})
	legendaryActions: MonsterTrait[];

	@Field(() => Item, {nullable: true})
	mount: Item | null;

	@ManyToOne(() => MonsterLair, (m) => m.features)
	@Field(() => MonsterLair, {nullable: true})
	monsterLair: MonsterLair;

	@Field(() => [MonsterTrait], {nullable: true})
	lairTraits: MonsterTrait;

	@OneToMany(() => MonsterImage, (l) => l.monster)
	imageLinks: MonsterImage[];

	// Картинки галереи в порядке sortOrder
	@Field(() => [Image], {nullable: true})
	get images(): Image[] | null {
		if (!this.imageLinks) return null;
		return [...this.imageLinks].sort((a, b) => a.sortOrder - b.sortOrder).map((l) => l.image);
	}

	// Токен для карты — одна картинка, отдельная от галереи
	@ManyToOne(() => Image, {nullable: true})
	@JoinColumn()
	@Field(() => Image, {nullable: true})
	token?: Image | null;
}
