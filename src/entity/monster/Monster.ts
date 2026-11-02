import {Entity, Column, OneToMany, ManyToOne, ManyToMany, JoinTable, JoinColumn} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {MonsterTrait} from './MonsterTrait';
import {MonsterGroup} from './MonsterGroup';
import {Item} from '../item/Item';
import {MonsterLair} from './MonsterLair';
import {Image} from '../image/Image';
import {MonsterImage} from './MonsterImage';
import {MonsterBase} from './MonsterBase';
import {LegacyMonster} from './LegacyMonster';

@Entity()
@ObjectType()
export class Monster extends MonsterBase {
	@Column({nullable: true})
	@Field({nullable: true})
	groupTmp?: string | null;

	@Column({nullable: true})
	@Field({nullable: true})
	groupId?: string | null;

	@Column({nullable: true})
	@Field({nullable: true})
	lairGroupId?: string | null;

	/** статья «Истории мира» о герое: её текст заменяет описание чудовища на вкладке «Описание» */
	@Column({type: 'varchar', nullable: true})
	@Field(() => String, {nullable: true})
	wikiArticleId?: string | null;

	/*@Field(() => [MonsterGroup], {nullable: true})
	groups?: MonsterGroup[] | null;*/

	@Field(() => MonsterGroup, {nullable: true})
	group?: MonsterGroup | null;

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

	// Картинки галереи в порядке sortOrder; в GraphQL поле отдаёт MonsterResolver.images (у героя — картинки статьи вики)
	get images(): Image[] | null {
		if (!this.imageLinks) return null;
		return [...this.imageLinks].sort((a, b) => a.sortOrder - b.sortOrder).map((l) => l.image);
	}

	// Токен для карты — одна картинка, отдельная от галереи
	@ManyToOne(() => Image, {nullable: true})
	@JoinColumn()
	@Field(() => Image, {nullable: true})
	token?: Image | null;

	// Названия старых чудовищ, чей блок параметров перешёл к этому: по ним ищут в сайдбаре, но это не альтернативные названия
	@Column({type: 'json', nullable: true})
	@Field(() => [String], {nullable: true})
	legacyTitles?: string[] | null;

	@ManyToMany(() => LegacyMonster)
	@JoinTable({
		name: 'monster_legacy_monster',
		joinColumn: {name: 'monsterId'},
		inverseJoinColumn: {name: 'legacyMonsterId'},
	})
	@Field(() => [Monster], {nullable: true})
	legacyMonsters?: LegacyMonster[];
}
