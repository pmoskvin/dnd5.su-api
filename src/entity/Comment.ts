import {
	BaseEntity,
	Column,
	CreateDateColumn,
	Entity,
	Generated,
	Index,
	JoinColumn,
	ManyToOne,
	PrimaryColumn,
} from 'typeorm';
import {Field, ObjectType, registerEnumType} from 'type-graphql';
import {User} from './User';

export enum CommentTargetType {
	Class = 'class',
	SubClass = 'subclass',
	Specie = 'specie',
	Feat = 'feat',
	Origin = 'origin',
	Spell = 'spell',
	Item = 'item',
	Monster = 'monster',
	Glossary = 'glossary',
	Book = 'book',
	Wiki = 'wiki',
	Rule = 'rule',
	Bastion = 'bastion',
	SupernaturalGift = 'supernatural-gift',
}

registerEnumType(CommentTargetType, {name: 'CommentTargetType'});

/**
 * Комментарий к странице справочника. Лежит во второй базе рядом с пользователями: это
 * пользовательский контент, и его не должны трогать перезаливки справочника.
 * Страница задаётся парой targetType + targetId без внешнего ключа — справочник в другой базе.
 */
@Entity()
@Index(['targetType', 'targetId', 'createdAt'])
@ObjectType()
export class Comment extends BaseEntity {
	@PrimaryColumn('uuid')
	@Generated('uuid')
	@Field()
	id: string;

	@Column({type: 'varchar', length: 20})
	@Field(() => CommentTargetType)
	targetType: CommentTargetType;

	@Column({type: 'varchar', length: 255})
	@Field()
	targetId: string;

	/** комментарий, на который это ответ; пусто у комментариев верхнего уровня */
	@Index()
	@Column({type: 'varchar', length: 36, nullable: true})
	@Field(() => String, {nullable: true})
	parentId: string | null;

	@Index()
	@Column({type: 'varchar', length: 36})
	@Field()
	authorId: string;

	@ManyToOne(() => User, {onDelete: 'CASCADE'})
	@JoinColumn({name: 'authorId'})
	author: User;

	/** ник автора; подставляется при выдаче, в таблице не хранится */
	@Field()
	authorName: string;

	/** у удалённого комментария при выдаче текст пустой */
	@Column({type: 'text'})
	@Field()
	text: string;

	@Column({default: false})
	@Field()
	isDeleted: boolean;

	@Column({type: 'varchar', length: 10, nullable: true})
	@Field(() => String, {nullable: true})
	editedBy: 'admin' | 'user' | null;

	@Column({type: 'datetime', precision: 6, nullable: true})
	@Field(() => Date, {nullable: true})
	editedAt: Date | null;

	@CreateDateColumn({precision: 6})
	@Field(() => Date)
	createdAt: Date;
}
