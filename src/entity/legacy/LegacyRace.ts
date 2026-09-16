import {Column, Entity, PrimaryColumn} from 'typeorm';
import {TimestampedEntity} from '../TimestampedEntity';

/** Раса из книг 2014 года: в новой схеме ей соответствует вид */
@Entity()
export class LegacyRace extends TimestampedEntity {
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
	featuresDescription?: string | null;

	@Column({type: 'text', nullable: true})
	abilities?: string | null;

	@Column({nullable: true})
	speed?: number | null;

	@Column({nullable: true})
	size?: string | null;

	@Column({nullable: true})
	darkvision?: number | null;

	@Column({default: false})
	hasSubRaces: boolean;

	@Column({nullable: true})
	order?: number | null;

	@Column({type: 'json', nullable: true})
	source?: any;
}
