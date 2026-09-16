import {Column, Entity, PrimaryColumn} from 'typeorm';
import {TimestampedEntity} from '../TimestampedEntity';

/** Черта из книг 2014 года */
@Entity()
export class LegacyFeat extends TimestampedEntity {
	@PrimaryColumn()
	id: string;

	@Column()
	title: string;

	@Column()
	originalTitle: string;

	@Column({type: 'simple-array', nullable: true})
	alternativeTitles?: string[] | null;

	@Column({type: 'longtext'})
	description: string;

	@Column({type: 'longtext', nullable: true})
	prerequisite?: string | null;

	@Column({nullable: true})
	order?: number | null;

	@Column({type: 'json', nullable: true})
	source?: any;
}
