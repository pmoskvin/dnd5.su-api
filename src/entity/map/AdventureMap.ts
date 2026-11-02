import {Entity, PrimaryColumn, Column, OneToMany} from 'typeorm';
import {Field, Int, ObjectType} from 'type-graphql';
import {Source} from '../../enums';
import {Image} from '../image/Image';
import {TimestampedEntity} from '../TimestampedEntity';
import {AdventureMapImage} from './AdventureMapImage';

@Entity('adventure_map')
@ObjectType({description: 'Карта для приключения: план места, обычно в двух версиях — для Мастера и для игроков'})
export class AdventureMap extends TimestampedEntity {
	/** слаг латиницей: manor, wizards-tower */
	@PrimaryColumn()
	@Field()
	id: string;

	@Column()
	@Field()
	title: string;

	@Column()
	@Field()
	originalTitle: string;

	@Column({type: 'simple-array', nullable: true})
	@Field(() => [String], {nullable: true})
	alternativeTitles: string[];

	/** порядок в списке; при равенстве — по названию */
	@Column({type: 'int', default: 0})
	@Field(() => Int)
	sortOrder: number;

	/** текст в markdown с разметкой сайта */
	@Column({type: 'longtext', nullable: true})
	@Field({nullable: true})
	description?: string | null;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source], {nullable: true})
	source: Source[];

	@OneToMany(() => AdventureMapImage, (link) => link.adventureMap)
	imageLinks: AdventureMapImage[];

	/** картинки галереи: первая — версия для Мастера, вторая — для игроков */
	@Field(() => [Image], {nullable: true})
	get images(): Image[] | null {
		if (!this.imageLinks) return null;
		return [...this.imageLinks].sort((a, b) => a.sortOrder - b.sortOrder).map((link) => link.image);
	}
}
