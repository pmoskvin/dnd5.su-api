import {Entity, PrimaryColumn, Column} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {TimestampedEntity} from '../TimestampedEntity';
import {Source} from '../../enums';
import {NameGroup} from './NameGroup';

@Entity()
@ObjectType()
export class NameSet extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	/** Название набора: «Эльфы», «Ящеролюды» */
	@Column()
	@Field()
	title: string;

	/** Родительный падеж для «Имена эльфов» */
	@Column()
	@Field()
	genitive: string;

	/** Вид справочника, к которому относится набор; у ящеролюдов и табакси его нет */
	@Column({type: 'varchar', nullable: true})
	@Field(() => String, {nullable: true})
	specieId?: string | null;

	/** Подпись кнопки «все народы» в генераторе, когда группы делятся не по народам: «Любое звучание» */
	@Column({type: 'varchar', nullable: true})
	@Field(() => String, {nullable: true})
	anyPeopleLabel?: string | null;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source], {nullable: true})
	source?: Source[] | null;

	@Column({type: 'int', default: 0})
	@Field()
	order: number;

	@Column({type: 'json'})
	@Field(() => [NameGroup])
	groups: NameGroup[];
}
