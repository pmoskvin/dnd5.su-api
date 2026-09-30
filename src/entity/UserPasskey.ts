import {BaseEntity, Column, CreateDateColumn, Entity, Index, PrimaryColumn} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';

@Entity()
@ObjectType()
export class UserPasskey extends BaseEntity {
	/** идентификатор ключа (credential id) в base64url */
	@PrimaryColumn({length: 512})
	@Field()
	id: string;

	@Index()
	@Column()
	userId: string;

	/** публичный ключ в base64url */
	@Column({type: 'text'})
	publicKey: string;

	@Column({type: 'bigint', default: 0})
	counter: number;

	@Column({type: 'json', nullable: true})
	transports: string[] | null;

	/** имя, которое пользователь видит в списке: «Windows Hello», «Телефон» */
	@Column({default: ''})
	@Field()
	name: string;

	@CreateDateColumn()
	@Field(() => Date)
	createdAt: Date;

	@Column({nullable: true})
	@Field(() => Date, {nullable: true})
	lastUsedAt: Date;
}
