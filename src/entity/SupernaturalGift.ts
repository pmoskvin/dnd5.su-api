import {Entity, PrimaryColumn, Column} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Source} from '../enums';
import {TimestampedEntity} from './TimestampedEntity';

@Entity()
@ObjectType({description: 'Сверхъестественное благо: благословение или чары'})
export class SupernaturalGift extends TimestampedEntity {
	/** слаг латиницей: blessing-of-health, charm-of-heroism */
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

	/** blessing — благословение, charm — чары */
	@Column({length: 20})
	@Field()
	kind: string;

	/** помещение Оплота, которое даёт эти чары */
	@Column({nullable: true})
	@Field(() => String, {nullable: true})
	bastionId?: string | null;

	/** текст в markdown с разметкой сайта */
	@Column({type: 'longtext', nullable: true})
	@Field({nullable: true})
	description: string;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source], {nullable: true})
	source: Source[];
}
