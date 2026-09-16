import {Column, Entity, PrimaryColumn} from 'typeorm';
import {TimestampedEntity} from '../TimestampedEntity';

/** Умение класса, расы или предыстории из книг 2014 года: в новой схеме им соответствует feature */
@Entity()
export class LegacyClassFeature extends TimestampedEntity {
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

	@Column({type: 'simple-array', nullable: true})
	levels?: string[] | null;

	@Column({type: 'text', nullable: true})
	levelTitles?: string | null;

	@Column({nullable: true})
	classId?: string | null;

	@Column({nullable: true})
	subClassId?: string | null;

	@Column({nullable: true})
	raceId?: string | null;

	@Column({nullable: true})
	subRaceId?: string | null;

	@Column({nullable: true})
	backgroundId?: string | null;

	@Column({nullable: true})
	parentId?: string | null;

	@Column({nullable: true})
	headingLevel?: string | null;

	@Column({nullable: true})
	prerequisite?: string | null;

	@Column({nullable: true})
	type?: string | null;

	@Column({nullable: true})
	order?: number | null;

	@Column({type: 'json', nullable: true})
	source?: any;
}
