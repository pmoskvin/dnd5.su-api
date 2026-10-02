import {Arg, Authorized, Ctx, Field, Mutation, ObjectType, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {MoreThan} from 'typeorm';

import {AppDataSource} from '../data-source';
import {Comment, CommentTargetType} from '../entity/Comment';
import {User} from '../entity/User';
import {Context} from '../lib/context.interface';
import {Book} from '../entity/Book';
import {Class} from '../entity/class/Class';
import {SubClass} from '../entity/class/SubClass';
import {Feat} from '../entity/feat/Feat';
import {GlossaryItem} from '../entity/GlossaryItem';
import {Item} from '../entity/item/Item';
import {Monster} from '../entity/monster/Monster';
import {Origin} from '../entity/origin/Origin';
import {Specie} from '../entity/specie/Specie';
import {Spell} from '../entity/spell/Spell';

const MAX_LENGTH = 3000;
const MIN_INTERVAL = 10 * 1000;
const EDIT_WINDOW = 2 * 60 * 60 * 1000;
/** комментарий попадает в lastmod страницы не сразу, а когда у администратора было время его удалить */
const MODERATION_DELAY = 60 * 60 * 1000;

const TARGETS: Record<CommentTargetType, Function> = {
	[CommentTargetType.Class]: Class,
	[CommentTargetType.SubClass]: SubClass,
	[CommentTargetType.Specie]: Specie,
	[CommentTargetType.Feat]: Feat,
	[CommentTargetType.Origin]: Origin,
	[CommentTargetType.Spell]: Spell,
	[CommentTargetType.Item]: Item,
	[CommentTargetType.Monster]: Monster,
	[CommentTargetType.Glossary]: GlossaryItem,
	[CommentTargetType.Book]: Book,
};

const withAuthor = () =>
	Comment.createQueryBuilder('comment')
		.leftJoin('comment.author', 'author')
		.addSelect(['author.id', 'author.nickname']);

function toView(comment: Comment): Comment {
	comment.authorName = comment.author?.nickname || 'Пользователь';
	if (comment.isDeleted) comment.text = '';
	return comment;
}

function cleanText(text: string) {
	const clean = (text || '')
		.replace(/\r\n/g, '\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
	if (!clean) throw new Error('Напишите текст комментария');
	if (clean.length > MAX_LENGTH) throw new Error(`Комментарий не длиннее ${MAX_LENGTH} символов`);
	return clean;
}

@ObjectType()
class CommentActivity {
	@Field(() => CommentTargetType)
	targetType: CommentTargetType;

	@Field()
	targetId: string;

	/** время последнего неудалённого комментария, прошедшего окно модерации */
	@Field(() => Date)
	lastCommentAt: Date;
}

@Resolver(() => Comment)
@Service()
export class CommentResolver {
	@Query(() => [Comment])
	async comments(
		@Arg('targetType', () => CommentTargetType) targetType: CommentTargetType,
		@Arg('targetId') targetId: string,
	) {
		const comments = await withAuthor()
			.where('comment.targetType = :targetType AND comment.targetId = :targetId', {targetType, targetId})
			.orderBy('comment.createdAt', 'ASC')
			.getMany();
		return comments.map(toView);
	}

	/** по каждой странице дата последнего комментария: из неё строится lastmod для карты сайта и IndexNow */
	@Query(() => [CommentActivity])
	async commentActivity() {
		const rows = await Comment.createQueryBuilder('comment')
			.select('comment.targetType', 'targetType')
			.addSelect('comment.targetId', 'targetId')
			.addSelect('MAX(comment.createdAt)', 'lastCommentAt')
			.where('comment.isDeleted = 0')
			.andWhere('comment.createdAt < :before', {before: new Date(Date.now() - MODERATION_DELAY)})
			.groupBy('comment.targetType')
			.addGroupBy('comment.targetId')
			.getRawMany<CommentActivity>();
		return rows.map((row) => ({...row, lastCommentAt: new Date(row.lastCommentAt)}));
	}

	/** кто из авторов страницы лишён права писать: нужно администратору, чтобы показать «разблокировать» */
	@Authorized('admin')
	@Query(() => [String])
	async blockedCommentAuthors(
		@Arg('targetType', () => CommentTargetType) targetType: CommentTargetType,
		@Arg('targetId') targetId: string,
	) {
		const rows = await User.createQueryBuilder('user')
			.innerJoin(Comment, 'comment', 'comment.authorId = user.id')
			.select('DISTINCT user.id', 'id')
			.where('user.isCommentsBlocked = 1')
			.andWhere('comment.targetType = :targetType AND comment.targetId = :targetId', {targetType, targetId})
			.getRawMany<{id: string}>();
		return rows.map((row) => row.id);
	}

	@Authorized()
	@Mutation(() => Comment)
	async createComment(
		@Arg('targetType', () => CommentTargetType) targetType: CommentTargetType,
		@Arg('targetId') targetId: string,
		@Arg('text') text: string,
		@Ctx() {user}: Context,
		@Arg('parentId', () => String, {nullable: true}) parentId?: string | null,
	) {
		if (user!.isCommentsBlocked) throw new Error('Администратор запретил вам писать комментарии');
		const clean = cleanText(text);

		const entity = TARGETS[targetType];
		if (!entity || !(await AppDataSource.getRepository(entity).existsBy({id: targetId}))) {
			throw new Error('Страница, к которой вы пишете комментарий, не найдена');
		}

		if (parentId) {
			const parent = await Comment.findOneBy({id: parentId});
			if (!parent || parent.targetType !== targetType || parent.targetId !== targetId) {
				throw new Error('Комментарий, на который вы отвечаете, не найден');
			}
			if (parent.isDeleted) throw new Error('На удалённый комментарий нельзя ответить');
		}

		const tooFast = await Comment.existsBy({
			authorId: user!.id,
			createdAt: MoreThan(new Date(Date.now() - MIN_INTERVAL)),
		});
		if (tooFast) throw new Error('Не так быстро: следующий комментарий можно отправить через несколько секунд');

		const {id} = await Comment.create({
			targetType,
			targetId,
			parentId: parentId || null,
			authorId: user!.id,
			text: clean,
		}).save();
		return toView(await withAuthor().where('comment.id = :id', {id}).getOneOrFail());
	}

	@Authorized()
	@Mutation(() => Comment)
	async updateComment(@Arg('id') id: string, @Arg('text') text: string, @Ctx() {user}: Context) {
		const comment = await Comment.findOneBy({id});
		if (!comment) throw new Error('Комментарий не найден');
		if (!user!.isAdmin) {
			if (comment.authorId !== user!.id) throw new Error('Чужие комментарии править нельзя');
			if (user!.isCommentsBlocked) throw new Error('Администратор запретил вам писать комментарии');
			if (comment.isDeleted) throw new Error('Комментарий удалён');
			if (Date.now() - comment.createdAt.getTime() > EDIT_WINDOW) {
				throw new Error('Комментарий можно править только в течение 2 часов после публикации');
			}
		}
		comment.text = cleanText(text);
		comment.editedBy = user!.isAdmin ? 'admin' : 'user';
		comment.editedAt = new Date();
		await comment.save();
		return toView(await withAuthor().where('comment.id = :id', {id}).getOneOrFail());
	}

	/** Строка остаётся в таблице, чтобы не потерять ветку ответов: при выдаче текст пустой */
	@Authorized('admin')
	@Mutation(() => Boolean)
	async deleteComment(@Arg('id') id: string) {
		const result = await Comment.update({id}, {isDeleted: true});
		if (!result.affected) throw new Error('Комментарий не найден');
		return true;
	}

	@Authorized('admin')
	@Mutation(() => Boolean)
	async setCommentsBlocked(@Arg('userId') userId: string, @Arg('blocked') blocked: boolean) {
		const target = await User.findOneBy({id: userId});
		if (!target) throw new Error('Пользователь не найден');
		if (target.isAdmin) throw new Error('Администратора заблокировать нельзя');
		await User.update({id: userId}, {isCommentsBlocked: blocked});
		return blocked;
	}
}
