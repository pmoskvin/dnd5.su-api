import {Arg, Authorized, Int, Mutation, Resolver, registerEnumType} from 'type-graphql';
import {Service} from 'typedi';

import {AppDataSource} from '../data-source';
import {Class} from '../entity/class/Class';
import {ClassImage} from '../entity/class/ClassImage';
import {SubClass} from '../entity/class/SubClass';
import {SubClassImage} from '../entity/class/SubClassImage';
import {Feat} from '../entity/feat/Feat';
import {FeatImage} from '../entity/feat/FeatImage';
import {Image} from '../entity/image/Image';
import {Item} from '../entity/item/Item';
import {ItemImage} from '../entity/item/ItemImage';
import {Monster} from '../entity/monster/Monster';
import {MonsterImage} from '../entity/monster/MonsterImage';
import {Origin} from '../entity/origin/Origin';
import {OriginImage} from '../entity/origin/OriginImage';
import {Specie} from '../entity/specie/Specie';
import {SpecieImage} from '../entity/specie/SpecieImage';
import {Spell} from '../entity/spell/Spell';
import {SpellImage} from '../entity/spell/SpellImage';
import {AdventureMap} from '../entity/map/AdventureMap';
import {AdventureMapImage} from '../entity/map/AdventureMapImage';

export enum ImageTarget {
	Monster = 'monster',
	Item = 'item',
	Origin = 'origin',
	Feat = 'feat',
	Specie = 'specie',
	Spell = 'spell',
	Class = 'class',
	SubClass = 'subClass',
	AdventureMap = 'adventureMap',
}

registerEnumType(ImageTarget, {name: 'ImageTarget'});

type Link = {entity: Function; link: Function; column: string};

const LINKS: Record<ImageTarget, Link> = {
	[ImageTarget.Monster]: {entity: Monster, link: MonsterImage, column: 'monsterId'},
	[ImageTarget.Item]: {entity: Item, link: ItemImage, column: 'itemId'},
	[ImageTarget.Origin]: {entity: Origin, link: OriginImage, column: 'originId'},
	[ImageTarget.Feat]: {entity: Feat, link: FeatImage, column: 'featId'},
	[ImageTarget.Specie]: {entity: Specie, link: SpecieImage, column: 'specieId'},
	[ImageTarget.Spell]: {entity: Spell, link: SpellImage, column: 'spellId'},
	[ImageTarget.Class]: {entity: Class, link: ClassImage, column: 'classId'},
	[ImageTarget.SubClass]: {entity: SubClass, link: SubClassImage, column: 'subClassId'},
	[ImageTarget.AdventureMap]: {entity: AdventureMap, link: AdventureMapImage, column: 'adventureMapId'},
};

const IMAGE_PATH = /^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9._-]*\.webp$/i;

@Resolver(() => Image)
@Service()
export class ImageResolver {
	/** Добавляет в конец галереи сущности картинку, файл которой уже лежит в хранилище картинок */
	@Authorized('admin')
	@Mutation(() => Image)
	async addEntityImage(
		@Arg('target', () => ImageTarget) target: ImageTarget,
		@Arg('targetId') targetId: string,
		@Arg('path') path: string,
		@Arg('width', () => Int) width: number,
		@Arg('height', () => Int) height: number,
		@Arg('credits', () => String, {nullable: true}) credits?: string | null,
		@Arg('description', () => String, {nullable: true}) description?: string | null,
	): Promise<Image> {
		const {entity, link, column} = LINKS[target];
		if (!IMAGE_PATH.test(path)) throw new Error('Недопустимый путь к картинке');
		if (!(await AppDataSource.getRepository(entity).existsBy({id: targetId}))) throw new Error('Сущность не найдена');

		return AppDataSource.transaction(async (manager) => {
			const image = await manager.save(
				manager.create(Image, {
					path,
					width,
					height,
					credits: credits?.trim() || (null as unknown as string),
					description: description?.trim() || null,
				}),
			);

			const last = await manager
				.getRepository(link)
				.createQueryBuilder('link')
				.select('MAX(link.sortOrder)', 'max')
				.where(`link.${column} = :targetId`, {targetId})
				.getRawOne<{max: number | null}>();

			await manager
				.getRepository(link)
				.insert({[column]: targetId, imageId: image.id, sortOrder: (last?.max ?? -1) + 1} as never);
			return image;
		});
	}

	/** Меняет автора и подписи картинки; если она стоит в галереях нескольких сущностей, изменится у всех */
	@Authorized('admin')
	@Mutation(() => Image)
	async updateImage(
		@Arg('id') id: string,
		@Arg('credits', () => String, {nullable: true}) credits?: string | null,
		@Arg('description', () => String, {nullable: true}) description?: string | null,
		@Arg('originDescription', () => String, {nullable: true}) originDescription?: string | null,
	): Promise<Image> {
		const image = await Image.findOneBy({id});
		if (!image) throw new Error('Картинка не найдена');
		if (credits !== undefined) image.credits = credits?.trim() || (null as unknown as string);
		if (description !== undefined) image.description = description?.trim() || null;
		if (originDescription !== undefined) image.originDescription = originDescription?.trim() || null;
		return image.save();
	}

	/**
	 * Убирает картинку из галереи сущности. Саму запись удаляем, только когда картинка нигде больше не стоит,
	 * и тогда возвращаем путь её файла: файлы стирает сайт, у API доступа к папке картинок нет.
	 */
	@Authorized('admin')
	@Mutation(() => String, {nullable: true})
	async deleteEntityImage(
		@Arg('target', () => ImageTarget) target: ImageTarget,
		@Arg('targetId') targetId: string,
		@Arg('imageId') imageId: string,
	): Promise<string | null> {
		const {link, column} = LINKS[target];

		return AppDataSource.transaction(async (manager) => {
			const removed = await manager.getRepository(link).delete({[column]: targetId, imageId} as never);
			if (!removed.affected) throw new Error('Картинки нет в галерее этой сущности');

			for (const {link: other} of Object.values(LINKS)) {
				if ((await manager.getRepository(other).count({where: {imageId} as never})) > 0) return null;
			}

			const image = await manager.findOneBy(Image, {id: imageId});
			if (!image) return null;
			await manager.delete(Image, {id: imageId});
			const sharedFile = await manager.countBy(Image, {path: image.path});
			return sharedFile > 0 ? null : image.path;
		});
	}

	/** Порядок галереи: imageIds — все картинки сущности в новом порядке */
	@Authorized('admin')
	@Mutation(() => Boolean)
	async reorderEntityImages(
		@Arg('target', () => ImageTarget) target: ImageTarget,
		@Arg('targetId') targetId: string,
		@Arg('imageIds', () => [String]) imageIds: string[],
	): Promise<boolean> {
		const {link, column} = LINKS[target];

		await AppDataSource.transaction(async (manager) => {
			const repository = manager.getRepository(link);
			const current = (await repository.find({where: {[column]: targetId} as never})) as unknown as Array<{imageId: string}>;
			const known = new Set(current.map((item) => item.imageId));
			if (imageIds.length !== known.size || imageIds.some((id) => !known.has(id)) || new Set(imageIds).size !== imageIds.length) {
				throw new Error('Список картинок не совпадает с галереей: обновите страницу');
			}
			for (const [index, imageId] of imageIds.entries()) {
				await repository.update({[column]: targetId, imageId} as never, {sortOrder: index} as never);
			}
		});
		return true;
	}
}
