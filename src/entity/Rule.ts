import {Entity, PrimaryColumn, Column, ManyToOne, JoinColumn, Index} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {RuleProperties, Source} from '../enums';
import {TimestampedEntity} from './TimestampedEntity';

@Entity()
@ObjectType({description: 'Статья справочника правил: всё о понятии из разных глав и книг в одном месте'})
export class Rule extends TimestampedEntity {
	/** слаг латиницей: cover, opportunity-attacks */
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

	/** семейство однородных статей: Состояния → Ослеплённый, Действия → Атака */
	@Index()
	@Column({nullable: true})
	@Field(() => String, {nullable: true})
	parentId?: string | null;

	@ManyToOne(() => Rule, {nullable: true, onDelete: 'SET NULL'})
	@JoinColumn({name: 'parentId'})
	parent?: Rule | null;

	/** метки для отбора: combat, exploration, magic… Названия меток — на фронте */
	@Column({type: 'simple-array', nullable: true})
	@Field(() => [String], {nullable: true})
	tags: string[];

	/** короткое определение для подсказок и глоссария, markdown */
	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	summary: string;

	/** текст статьи в markdown с разметкой сайта */
	@Column({type: 'longtext', nullable: true})
	@Field({nullable: true})
	description: string;

	@Column({type: 'longtext', nullable: true})
	@Field({nullable: true})
	originalDescription: string;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source], {nullable: true})
	source: Source[];

	/** свойства для строки под заголовком: тяжесть ловушки или опасности по уровням */
	@Column({type: 'json', nullable: true})
	@Field(() => RuleProperties, {nullable: true})
	properties?: RuleProperties | null;
}
