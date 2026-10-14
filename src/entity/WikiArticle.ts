import {Entity, PrimaryColumn, Column, ManyToOne, JoinColumn, Index} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Source} from '../enums';
import {TimestampedEntity} from './TimestampedEntity';

@Entity()
@ObjectType()
export class WikiArticle extends TimestampedEntity {
	/** слаг латиницей: waterdeep */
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

	/** типы статьи: god, city, region… Справочник типов и их полей — на фронте, pages/wiki/infobox */
	@Column({type: 'simple-array', nullable: true})
	@Field(() => [String], {nullable: true})
	types: string[];

	/** метки для отбора статей: откуда и в какой партии пришли (volo-waterdeep — «Справочник Воло по Вотердипу») */
	@Column({type: 'simple-array', nullable: true})
	@Field(() => [String], {nullable: true})
	tags: string[];

	/** статья, внутри которой находится эта: улица → город, город → регион */
	@Index()
	@Column({nullable: true})
	@Field(() => String, {nullable: true})
	parentId?: string | null;

	@ManyToOne(() => WikiArticle, {nullable: true, onDelete: 'SET NULL'})
	@JoinColumn({name: 'parentId'})
	parent?: WikiArticle | null;

	/** карточка статьи: картинка, «входит в» и поля её типов */
	@Column({type: 'json', nullable: true})
	infobox?: unknown;

	/** текст статьи в markdown с разметкой сайта */
	@Column({type: 'longtext', nullable: true})
	@Field({nullable: true})
	description: string;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source], {nullable: true})
	source: Source[];
}

@ObjectType({description: 'Список статей одного типа в пределах области: государства Фейруна, улицы Вотердипа'})
export class WikiNavbox {
	@Field({description: 'Тип статей в списке: realm, city, street…'})
	type: string;

	@Field(() => WikiArticle, {
		nullable: true,
		description: 'Область: континент, регион или город; пусто — все статьи типа',
	})
	scope: WikiArticle | null;

	@Field(() => [WikiArticle])
	articles: WikiArticle[];
}
