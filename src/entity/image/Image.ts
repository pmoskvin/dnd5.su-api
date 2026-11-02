import {Entity, Column, ManyToOne, PrimaryGeneratedColumn, ManyToMany, OneToMany} from 'typeorm';
import {SubClassImage} from '../class/SubClassImage';
import {ClassImage} from '../class/ClassImage';
import {Field, ObjectType} from 'type-graphql';
import {Monster} from '../monster/Monster';
import {Item} from '../item/Item';
import {MonsterImage} from '../monster/MonsterImage';
import {ItemImage} from '../item/ItemImage';
import {OriginImage} from '../origin/OriginImage';
import {FeatImage} from '../feat/FeatImage';
import {SpecieImage} from '../specie/SpecieImage';
import {SpellImage} from '../spell/SpellImage';
import {Origin} from '../origin/Origin';
import {Spell} from '../spell/Spell';
import {Feat} from '../feat/Feat';
import {Specie} from '../specie/Specie';
import {TimestampedEntity} from '../TimestampedEntity';
import {AdventureMapImage} from '../map/AdventureMapImage';

@Entity()
@ObjectType()
export class Image extends TimestampedEntity {
	@PrimaryGeneratedColumn('uuid')
	@Field()
	id: string;

	@Column()
	@Field()
	path: string;

	@Column({type: 'longtext', nullable: true})
	@Field({nullable: true})
	description?: string | null;

	@Column({type: 'longtext', nullable: true})
	@Field({nullable: true})
	originDescription?: string | null;

	@Column({nullable: true})
	@Field({nullable: true})
	credits: string;

	@Column({nullable: true})
	@Field({nullable: true})
	width: number;

	@Column({nullable: true})
	@Field({nullable: true})
	height: number;

	@OneToMany(() => MonsterImage, (l) => l.image)
	monsterLinks: MonsterImage[];

	@OneToMany(() => ItemImage, (l) => l.image)
	itemLinks: ItemImage[];

	@OneToMany(() => OriginImage, (l) => l.image)
	originLinks: OriginImage[];

	@OneToMany(() => SpellImage, (l) => l.image)
	spellLinks: SpellImage[];

	@OneToMany(() => FeatImage, (l) => l.image)
	featLinks: FeatImage[];

	@OneToMany(() => SpecieImage, (l) => l.image)
	specieLinks: SpecieImage[];
	@OneToMany(() => ClassImage, (l) => l.image)
	classLinks: ClassImage[];
	@OneToMany(() => SubClassImage, (l) => l.image)
	subClassLinks: SubClassImage[];
	@OneToMany(() => AdventureMapImage, (l) => l.image)
	adventureMapLinks: AdventureMapImage[];
}
