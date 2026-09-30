import {BaseEntity, Column, CreateDateColumn, Entity, Generated, Index, PrimaryColumn} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';

@Entity()
@Index(['provider', 'providerUserId'], {unique: true})
@ObjectType()
export class UserIdentity extends BaseEntity {
	@PrimaryColumn('uuid')
	@Generated('uuid')
	@Field()
	id: string;

	@Index()
	@Column()
	userId: string;

	/** yandex или vk */
	@Column({length: 20})
	@Field()
	provider: string;

	@Column()
	providerUserId: string;

	@CreateDateColumn()
	@Field(() => Date)
	createdAt: Date;
}
