import {Column, Entity, PrimaryColumn} from 'typeorm';
import {TimestampedEntity} from '../TimestampedEntity';

/** Предыстория из книг 2014 года: в новой схеме ей соответствует происхождение */
@Entity()
export class LegacyBackground extends TimestampedEntity {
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

	@Column({nullable: true})
	specializationTitle?: string | null;

	@Column({type: 'longtext', nullable: true})
	specialization?: string | null;

	@Column({type: 'longtext', nullable: true})
	suggestedCharacteristics?: string | null;

	@Column({type: 'longtext', nullable: true})
	proficiencies?: string | null;

	@Column({nullable: true})
	order?: number | null;

	@Column({type: 'json', nullable: true})
	source?: any;
}
