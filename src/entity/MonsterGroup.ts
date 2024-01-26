import {Entity, PrimaryColumn, Column, BaseEntity} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';

@Entity()
@ObjectType()
export class MonsterGroup extends BaseEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	@Column()
	@Field()
	title: string;

	@Column()
	@Field()
	originalTitle: string;

	@Column({nullable: true})
	@Field({nullable: true})
	parentId?: string | null;

	@Column({type: 'text'})
	@Field()
	description: string;
}
