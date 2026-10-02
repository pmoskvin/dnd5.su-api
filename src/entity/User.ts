import {Entity, PrimaryColumn, Column, BaseEntity, Generated, CreateDateColumn, UpdateDateColumn} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';

@Entity()
@ObjectType()
export class User extends BaseEntity {
	@PrimaryColumn('uuid')
	@Generated('uuid')
	@Field()
	id: string;

	@Column()
	@Field()
	email: string;

	@Column()
	@Field()
	password: string;

	@Column({default: ''})
	@Field()
	nickname: string;

	@Column({default: false})
	@Field()
	isDeleted!: boolean;

	@Column()
	@Field()
	@CreateDateColumn()
	createdAt!: Date;

	@Column()
	@Field()
	@UpdateDateColumn()
	updatedAt!: Date;

	@Column({nullable: true})
	@Field({nullable: true})
	loginAt: Date;

	@Column({default: false})
	@Field()
	isAdmin: boolean;

	/** запрет писать комментарии: ставит администратор, уже написанное остаётся */
	@Column({default: false})
	@Field()
	isCommentsBlocked: boolean;
}
