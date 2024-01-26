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

	@Column()
	@Field()
	firstName: string;

	@Column()
	@Field()
	lastName: string;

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
}
