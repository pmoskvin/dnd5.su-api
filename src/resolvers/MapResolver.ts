import {Arg, Authorized, FieldResolver, Int, Mutation, Query, Resolver, Root} from 'type-graphql';
import {Service} from 'typedi';
import {GameMap} from '../entity/map/GameMap';
import {MapLabel} from '../entity/map/MapLabel';
import {MapPath} from '../entity/map/MapPath';
import {WikiArticle} from '../entity/WikiArticle';
import {MapLabelCreateInput, MapLabelGeometryInput, MapLabelInput, MapPathGeometryInput} from '../inputs/MapLabelInput';
import {AppDataSource} from '../data-source';

@Resolver(() => GameMap)
@Service()
export class MapResolver {
	@Query(() => [GameMap])
	async gameMaps() {
		return GameMap.find({order: {order: 'ASC', title: 'ASC'}});
	}

	@Query(() => GameMap, {nullable: true})
	async gameMap(@Arg('id') id: string) {
		return GameMap.findOneBy({id});
	}

	@FieldResolver(() => [MapLabel])
	async labels(@Root() map: GameMap) {
		return MapLabel.find({where: {mapId: map.id}, order: {id: 'ASC'}});
	}

	@FieldResolver(() => [MapPath])
	async paths(@Root() map: GameMap) {
		return MapPath.find({where: {mapId: map.id}, order: {id: 'ASC'}});
	}

	@Mutation(() => MapLabel)
	@Authorized('admin')
	async updateMapLabel(@Arg('id', () => Int) id: number, @Arg('label') input: MapLabelInput) {
		const label = await MapLabel.findOneBy({id});
		if (!label) throw new Error('Подпись не найдена');
		if (input.wikiArticleId === '') input.wikiArticleId = null;
		if (input.marker === '') input.marker = null;
		if (input.marker !== undefined) {
			if (!input.marker) {
				label.markerX = null;
				label.markerY = null;
			} else if (label.markerX == null || label.markerY == null) {
				label.markerX = label.x;
				label.markerY = label.y;
			}
		}
		if (input.wikiArticleId && !(await WikiArticle.existsBy({id: input.wikiArticleId}))) {
			throw new Error(`Статьи «${input.wikiArticleId}» нет`);
		}
		Object.assign(label, input);
		await label.save();
		return MapLabel.findOneBy({id});
	}

	@Mutation(() => MapLabel)
	@Authorized('admin')
	async createMapLabel(@Arg('mapId') mapId: string, @Arg('label') input: MapLabelCreateInput) {
		if (!(await GameMap.existsBy({id: mapId}))) throw new Error(`Карты ${mapId} нет`);
		const label = Object.assign(new MapLabel(), {
			mapId,
			layer: input.layer || 'surface',
			title: input.title,
			originalTitle: input.originalTitle || '',
			kind: input.kind,
			marker: input.marker || null,
			x: input.x,
			y: input.y,
			align: 'center',
			angle: 0,
			size: input.size || 12,
			lines: 1,
			markerX: input.marker ? input.x : null,
			markerY: input.marker ? input.y : null,
		});
		await label.save();
		return MapLabel.findOneBy({id: label.id});
	}

	@Mutation(() => Boolean)
	@Authorized('admin')
	async deleteMapLabel(@Arg('id', () => Int) id: number) {
		const result = await MapLabel.delete({id});
		if (!result.affected) throw new Error('Подпись не найдена');
		return true;
	}

	@Mutation(() => Boolean)
	@Authorized('admin')
	async updateMapGeometry(
		@Arg('mapId') mapId: string,
		@Arg('labels', () => [MapLabelGeometryInput], {nullable: true}) labels: MapLabelGeometryInput[] | null,
		@Arg('paths', () => [MapPathGeometryInput], {nullable: true}) paths: MapPathGeometryInput[] | null,
	) {
		await AppDataSource.transaction(async (manager) => {
			for (const item of labels || []) {
				const {id, ...fields} = item;
				const patch = Object.fromEntries(Object.entries(fields).filter(([, value]) => value != null));
				if (!Object.keys(patch).length) continue;
				const result = await manager.update(MapLabel, {id, mapId}, patch);
				if (!result.affected) throw new Error(`Подписи ${item.id} на карте ${mapId} нет`);
			}
			for (const item of paths || []) {
				const result = await manager.update(MapPath, {id: item.id, mapId}, {points: item.points});
				if (!result.affected) throw new Error(`Линии ${item.id} на карте ${mapId} нет`);
			}
		});
		return true;
	}
}

