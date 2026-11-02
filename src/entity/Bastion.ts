import {Entity, PrimaryColumn, Column} from 'typeorm';
import {Field, Int, ObjectType} from 'type-graphql';
import {Source} from '../enums';
import {TimestampedEntity} from './TimestampedEntity';

@Entity()
@ObjectType({description: 'Помещение Оплота: простое или особое; правила владения Оплотом — в справочнике правил'})
export class Bastion extends TimestampedEntity {
	/** слаг латиницей: arcane-study, bastion-turns */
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

	/** basic — простое помещение, special — особое помещение */
	@Column({length: 20})
	@Field()
	kind: string;

	/** уровень персонажа, с которого доступно особое помещение */
	@Column({type: 'int', nullable: true})
	@Field(() => Int, {nullable: true})
	level?: number | null;

	/** требование к владельцу особого помещения, текстом */
	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	prerequisite?: string;

	/** размер помещения: тесное, просторное, огромное */
	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	space?: string;

	/** число наёмных работников, текстом: «1», «4» */
	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	hirelings?: string;

	/** приказы помещения: craft, empower, harvest, maintain, recruit, research, trade */
	@Column({type: 'simple-array', nullable: true})
	@Field(() => [String], {nullable: true})
	orders: string[];

	/** порядок в списке */
	@Column({type: 'int', default: 0})
	@Field(() => Int)
	sortOrder: number;

	/** текст в markdown с разметкой сайта */
	@Column({type: 'longtext', nullable: true})
	@Field({nullable: true})
	description: string;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source], {nullable: true})
	source: Source[];
}
