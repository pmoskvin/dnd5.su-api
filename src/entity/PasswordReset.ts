import {BaseEntity, Column, CreateDateColumn, Entity, Generated, Index, PrimaryColumn} from 'typeorm';

@Entity()
export class PasswordReset extends BaseEntity {
	@PrimaryColumn('uuid')
	@Generated('uuid')
	id: string;

	@Index()
	@Column()
	userId: string;

	/** sha256 токена из письма: сам токен в базе не хранится */
	@Index({unique: true})
	@Column({length: 64})
	tokenHash: string;

	@Column()
	expiresAt: Date;

	@Column({nullable: true})
	usedAt: Date;

	@CreateDateColumn()
	createdAt: Date;
}
