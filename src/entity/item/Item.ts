import {Entity, OneToMany, Column} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Monster} from '../monster/Monster';
import {Image} from '../image/Image';
import {ItemImage} from './ItemImage';
import {ItemBase} from './ItemBase';

@Entity()
@ObjectType()
export class Item extends ItemBase {
	@Field(() => Item, {nullable: true})
	baseItem: Item;

	/* generic. description родителя выводится у ребенка. [genericDescription] - только для родителя */
	@Field(() => Item, {nullable: true})
	parentItem: Item;

	@Field(() => Item, {nullable: true})
	ammoItem: Item;

	@Field(() => Monster, {nullable: true})
	mountMonster: Monster | null;

	@OneToMany(() => ItemImage, (l) => l.item)
	imageLinks: ItemImage[];

	// Картинки галереи в порядке sortOrder
	@Field(() => [Image], {nullable: true})
	get images(): Image[] | null {
		if (!this.imageLinks) return null;
		return [...this.imageLinks].sort((a, b) => a.sortOrder - b.sortOrder).map((l) => l.image);
	}
	// Ссылка на тот же предмет в старой базе: по ней на странице работает переключатель
	@Column({nullable: true})
	@Field({nullable: true})
	legacyItemId?: string | null;

	@Field(() => Item, {nullable: true})
	legacyItem?: Item | null;
}
