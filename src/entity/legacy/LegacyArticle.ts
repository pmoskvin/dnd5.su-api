import {Column, Entity, PrimaryColumn} from 'typeorm';
import {TimestampedEntity} from '../TimestampedEntity';

/** Статья правил из книг 2014 года: в новой схеме им соответствует глоссарий */
@Entity()
export class LegacyArticle extends TimestampedEntity {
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
	type?: string | null;

	@Column({nullable: true})
	order?: number | null;

	@Column({type: 'json', nullable: true})
	source?: any;
}
