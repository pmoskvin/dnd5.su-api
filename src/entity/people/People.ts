import {Entity, PrimaryColumn, Column} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {TimestampedEntity} from '../TimestampedEntity';

@Entity()
@ObjectType()
export class People extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	/** Название народа во множественном числе: «Эльфы», «Гитьянки» */
	@Column()
	@Field()
	title: string;

	/** Общий лор народа: виден на вкладке «Описание» у каждого его вида и у его групп чудовищ */
	@Column({type: 'longtext', nullable: true})
	@Field(() => String, {nullable: true})
	description?: string | null;

	/** Статья «Истории мира» о народе в Забытых королевствах, если есть */
	@Column({type: 'varchar', nullable: true})
	@Field(() => String, {nullable: true})
	loreId?: string | null;
}
