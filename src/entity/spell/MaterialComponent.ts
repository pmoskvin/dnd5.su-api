import {Column, Entity, PrimaryColumn} from 'typeorm';
import {Field, Int, ObjectType} from 'type-graphql';
import {TimestampedEntity} from '../TimestampedEntity';
import {ItemType} from '../../enums';

/** Вид материального компонента с ценой или расходом: бриллиант, алмазная пыль, благовония. На сайте не выводится — только в бланке */
@Entity()
@ObjectType()
export class MaterialComponent extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	@Column()
	@Field()
	title: string;

	/** Тратится частями: пыль, порошок, благовония, чернила, масла — при сотворении оценка уменьшается на цену */
	@Column({default: false})
	@Field()
	divisible: boolean;

	/** Предметы базы, которые служат этим компонентом */
	@Column({type: 'simple-array', nullable: true})
	@Field(() => [String], {nullable: true})
	itemIds?: string[] | null;

	/** Типы предметов, любой из которых служит этим компонентом: оружие для «Меткого удара», драгоценности */
	@Column({type: 'simple-array', nullable: true})
	@Field(() => [ItemType], {nullable: true})
	itemTypes?: ItemType[] | null;

	@Column({type: 'int', default: 0})
	@Field(() => Int)
	order: number;
}
