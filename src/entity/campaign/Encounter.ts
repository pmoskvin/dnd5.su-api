import {BaseEntity, Column, CreateDateColumn, Entity, Generated, Index, PrimaryColumn, UpdateDateColumn} from 'typeorm';
import {Field, InputType, Int, ObjectType} from 'type-graphql';
import {Any} from '../../Any';
import type {CombatantEffect, EffectOnEnd} from '../../lib/combat-effects';
import type {EncounterZone} from '../../lib/combat-zones';

export type EncounterStatus = 'draft' | 'initiative' | 'active' | 'finished';
export type CombatantKind = 'character' | 'monster' | 'companion';
export type Attitude = 'hostile' | 'neutral' | 'friendly';

/** что участник потратил в свой ход; Ответное действие тоже возвращается в начале его хода */
@ObjectType()
@InputType('CombatEconomyInput')
export class CombatEconomy {
	@Field(() => Int)
	actionsUsed: number;

	/** действия сверх одного, полученные в этот ход: Порыв к действию */
	@Field(() => Int)
	extraActions: number;

	@Field()
	bonusUsed: boolean;

	@Field()
	reactionUsed: boolean;

	/** сколько атак осталось у начатого действия Атака */
	@Field(() => Int)
	attacksLeft: number;

	/** в этот ход уже сотворено заклинание с тратой ячейки */
	@Field()
	slotSpellCast: boolean;

	/** в этот ход уже сотворено заклинание 1 круга и выше: Быстрое заклинание после него нельзя */
	@Field({nullable: true})
	leveledSpellCast?: boolean;

	/** в этот ход сотворено Быстрое заклинание: заклинания 1 круга и выше после него нельзя */
	@Field({nullable: true})
	quickenedCast?: boolean;

	/** сколько действий Магия совершено в этот ход: их нельзя распределить ни на Ускорение, ни на Порыв к действию */
	@Field(() => Int, {nullable: true})
	magicActionsUsed?: number;

	/** сколько действий Рывок, Отступление, Засада и Использование совершено: их можно отнести к Ускорению */
	@Field(() => Int, {nullable: true})
	quickActionsUsed?: number;

	/** сколько действий Атака начато в этот ход */
	@Field(() => Int, {nullable: true})
	attackActionsUsed?: number;

	/** сколько действий Атака с больше чем одной атакой: их нельзя отнести к Ускорению */
	@Field(() => Int, {nullable: true})
	heavyAttackActionsUsed?: number;

	/** сколько атак уже совершено в незавершённом действии Атака */
	@Field(() => Int, {nullable: true})
	openAttackMade?: number;

	/** в этот ход начато действие Атака без ограничения одной атакой Ускорения */
	@Field({nullable: true})
	attackActionUsed?: boolean;

	/** в этот ход уже совершена дополнительная атака мастерства Быстрое */
	@Field({nullable: true})
	nickAttackUsed?: boolean;

	/** в этот ход уже применён Порыв к действию или другой эффект, дающий дополнительное действие */
	@Field({nullable: true})
	grantedActionUsed?: boolean;

	/** оружие со свойством Лёгкое, которым уже атаковали в действии Атака в этот ход */
	@Field(() => [String], {nullable: true})
	lightAttackKeys?: string[];

	/** дополнительная атака свойства Лёгкое в этот ход уже совершена — бонусным действием или мастерством Быстрое */
	@Field({nullable: true})
	lightExtraAttackUsed?: boolean;

	/** сколько атак действия Атака совершено за ход, во всех действиях Атака вместе */
	@Field(() => Int, {nullable: true})
	attacksMade?: number;

	/** номера атак хода, вместе с которыми уже достали или убрали оружие; номер следующей — достали до атаки */
	@Field(() => [Int], {nullable: true})
	weaponChangeAttacks?: number[];

	/** бесплатное взаимодействие с одним предметом за ход уже потрачено на смену оружия */
	@Field({nullable: true})
	objectInteractionUsed?: boolean;
}

export const freshEconomy = (): CombatEconomy => ({
	actionsUsed: 0,
	extraActions: 0,
	bonusUsed: false,
	reactionUsed: false,
	attacksLeft: 0,
	slotSpellCast: false,
});

/** испытание Концентрации, которое персонаж ещё не бросил после урона: пока оно есть, ход не передаётся */
@ObjectType()
export class ConcentrationCheck {
	@Field()
	id: string;

	/** заклинание, на котором держится Концентрация */
	@Field()
	spell: string;

	@Field(() => Int)
	dc: number;
}

/** способность чудовища, которая не всегда под рукой: перезарядка 5–6 или N в день */
@ObjectType()
export class SpentTrait {
	@Field()
	id: string;

	@Field()
	title: string;

	/** перезарядка: на d6 в начале хода нужно столько или больше */
	@Field(() => Int, {nullable: true})
	recharge?: number;

	@Field(() => Int, {nullable: true})
	perDay?: number;

	/** не повторить до начала своего следующего хода: Ледяная вспышка дракона */
	@Field({nullable: true})
	untilTurn?: boolean;

	@Field(() => Int)
	used: number;

	/** что выпало при перезарядке в начале хода */
	@Field({nullable: true})
	note?: string;
}

/** атака с попаданием, по которой ещё не нанесён урон: бланк возвращает к ней окно и после перезагрузки */
@ObjectType()
export class PendingAttack {
	@Field()
	id: string;

	@Field()
	title: string;

	@Field()
	targetKey: string;

	/** null — цель ещё решает, ответить ли, или её КБ неизвестен */
	@Field(() => Boolean, {nullable: true})
	hit: boolean | null;

	@Field()
	crit: boolean;

	/** как бланк соберёт окно заново: оружие, бросок, режим; серверу непрозрачно */
	@Field(() => Any)
	restore: unknown;
}

@ObjectType()
export class EncounterCombatant {
	@Field()
	key: string;

	/** character — бланк игрока, monster — существо мастера, companion — спутник компании, его ведёт игрок */
	@Field(() => String)
	kind: CombatantKind;

	@Field({nullable: true})
	sheetId?: string;

	@Field({nullable: true})
	monsterId?: string;

	/** спутник компании: его ПЗ пишутся и в сцену, и в спутника */
	@Field({nullable: true})
	companionId?: string;

	/** спутник из бланка владельца (дух из заклинания, фамильяр): ключ спутника в бланке; урон уходит в бланк */
	@Field({nullable: true})
	sheetCompanionKey?: string;

	/** бланк игрока, который ведёт спутника: он заканчивает его ход */
	@Field({nullable: true})
	ownerSheetId?: string;

	/** пачка одного вида: у всех её существ общая Инициатива */
	@Field()
	groupKey: string;

	@Field()
	name: string;

	/** номер в пачке: «Гоблин 2» */
	@Field(() => Int, {nullable: true})
	number?: number;

	/** путь картинки токена в /images */
	@Field({nullable: true})
	tokenPath?: string;

	/** скрыт от игроков: в порядке Инициативы он есть, но игроки видят знак вопроса без названия */
	@Field()
	hidden: boolean;

	/** не в бою: нет в порядке Инициативы, игроки его не видят; мастер вводит его в бой позже */
	@Field({nullable: true})
	outOfCombat?: boolean;

	@Field(() => String)
	attitude: Attitude;

	/** команда от 1 до 10: свои — одной команды; игроки и их спутники — 1, враги — 2, враждебные ко всем — 3 */
	@Field(() => Int, {nullable: true})
	team?: number;

	@Field()
	surprised: boolean;

	@Field(() => Int, {nullable: true})
	initiative?: number | null;

	@Field(() => Int)
	initiativeBonus: number;

	/** ПЗ существа мастера; игрокам не отдаются */
	@Field(() => Int, {nullable: true})
	hp?: number;

	@Field(() => Int, {nullable: true})
	hpMax?: number;

	@Field(() => Int, {nullable: true})
	ac?: number;

	/** ПЗ не больше половины: игроки видят только это */
	@Field()
	bloodied: boolean;

	/** id состояний: unconscious, prone… */
	@Field(() => [String])
	conditions: string[];

	/** ключи участников, которые держат захват; не заданы — источник захвата неизвестен */
	@Field(() => [String], {nullable: true})
	grappledBy?: string[];

	/** Захват уже отправлен в бланк персонажа, но снимок с ним ещё не вернулся на сервер */
	grapplePending?: boolean;

	@Field(() => Int, {nullable: true})
	legendaryMax?: number;

	@Field(() => Int, {nullable: true})
	legendaryLeft?: number;

	/** легендарных действий вне логова и в логове: из блока параметров; у кого логова нет — lair не задан */
	@Field(() => Int, {nullable: true})
	legendaryBase?: number;

	@Field(() => Int, {nullable: true})
	legendaryLair?: number;

	/** существо в своём логове: легендарных действий столько, сколько в логове */
	@Field({nullable: true})
	inLair?: boolean;

	/** форма после Перевоплощения: ключ из props.shape черты; не задана — истинная; игрокам не отдаётся */
	@Field({nullable: true})
	form?: string;

	/** эффекты на время: Скорость 0, помеха к атакам, −2 к КБ; поля — CombatantEffect в lib/combat-effects */
	@Field(() => Any, {nullable: true})
	effects?: CombatantEffect[];

	/** ресурсы хода: обнуляются в начале его хода */
	@Field(() => CombatEconomy, {nullable: true})
	economy?: CombatEconomy;

	/** бонусы испытаний существа мастера: из блока параметров; игрокам не отдаются */
	saveBonuses?: Record<string, number>;

	/** преимущество к испытаниям против: magic — заклинаний (Устойчивость к магии), состояния — Charmed и т. п. */
	saveAdvantages?: string[];

	@Field(() => Int, {nullable: true})
	legendaryResistanceMax?: number;

	/** сколько раз ещё можно превратить проваленное испытание в успех */
	@Field(() => Int, {nullable: true})
	legendaryResistanceLeft?: number;

	/** потраченные способности с перезарядкой или «в день»; игрокам не отдаются */
	@Field(() => [SpentTrait], {nullable: true})
	spentTraits?: SpentTrait[];

	/** проходит испытания против смерти при 0 ПЗ, а не выбывает */
	@Field()
	deathSaves: boolean;

	/** персонаж получил урон при Концентрации и ещё не бросил испытание */
	@Field(() => ConcentrationCheck, {nullable: true})
	concentrationCheck?: ConcentrationCheck;

	/** очередь ожидающих испытаний Концентрации: первое дублируется в concentrationCheck для старых бланков */
	@Field(() => [ConcentrationCheck], {nullable: true})
	concentrationChecks?: ConcentrationCheck[];

	@Field()
	turnEnded: boolean;

	/** выбыл: в трекере его нет, но в сцене он остаётся */
	@Field()
	defeated: boolean;

	/** виды урона с начала его хода: Регенерация тролля не работает после кислоты и огня; игрокам не отдаётся */
	damagedBy?: string[];

	/** урон по видам с начала текущего хода любого участника: Безобразные конечности тролля; игрокам не отдаётся */
	turnDamage?: Record<string, number>;

	/** степени Утомления существа: −2 к броскам d20 за степень, Скорость −5 футов */
	@Field(() => Int, {nullable: true})
	exhaustion?: number;

	/** отрубленные конечности: отрастают при следующем восстановлении ПЗ и уносят с собой столько же степеней Утомления */
	@Field(() => Int, {nullable: true})
	limbsLost?: number;

	/** мастеру уже предложены черты «при смерти»: Предсмертный взрыв — один раз */
	deathOffered?: boolean;

	/** брошенные атаки без урона: снимаются уроном, промахом после ответа цели, отказом и в начале его следующего хода */
	@Field(() => [PendingAttack], {nullable: true})
	pendingAttacks?: PendingAttack[];
}

/** пауза между ходами: мастер решает, совершить ли легендарное действие */
@ObjectType()
export class EncounterPause {
	@Field(() => String)
	kind: 'legendary';

	/** чей ход только что закончился */
	@Field(() => [String])
	afterKeys: string[];

	/** чудовища, которые могут совершить легендарное действие */
	@Field(() => [String])
	candidateKeys: string[];

	/** чудовище, которое уже совершает легендарное действие: игроки видят, что ходит оно */
	@Field({nullable: true})
	actingKey?: string;
}

/** когда кончается эффект: на начале или конце хода цели или того, кто его наложил */
export type TimerBoundary = 'targetTurnStart' | 'targetTurnEnd' | 'sourceTurnStart' | 'sourceTurnEnd';

/** освободиться действием: проверка характеристики (и навыка) против СЛ — Сеть, Паутина */
@InputType('EscapeInput')
@ObjectType()
export class TimerEscape {
	@Field()
	ability: string;

	@Field({nullable: true})
	skill?: string;

	/** 0 — СЛ испытания, которое наложило состояние */
	@Field(() => Int)
	dc: number;

	/** КБ предмета, который держит: Сеть — 10; уничтожить его — тоже освободиться */
	@Field(() => Int, {nullable: true})
	breakAc?: number;

	/** ПЗ этого предмета */
	@Field(() => Int, {nullable: true})
	breakHp?: number;
}

/** что происходит при втором провале испытания */
@InputType()
export class SecondFailInput {
	@Field(() => [String])
	conditions: string[];

	@Field(() => [ConditionTimerInput], {nullable: true})
	conditionTimers?: ConditionTimerInput[];
}

/** как кончается состояние от черты существа: разбирает бланк мастера по тексту */
@InputType()
export class ConditionTimerInput {
	@Field()
	condition: string;

	@Field(() => String)
	boundary: TimerBoundary;

	/** сколько таких границ хода пройти: «до конца следующего хода» — 1, «1 минута» — 10 */
	@Field(() => Int)
	turns: number;

	/** повторяет испытание в конце каждого своего хода; успех снимает эффект */
	@Field({nullable: true})
	repeatSave?: boolean;

	/** кончается, когда цель получает урон */
	@Field({nullable: true})
	endOnDamage?: boolean;

	/** кончается, когда цель сама действует: attack, castSpell, dealDamage — Невидимость */
	@Field(() => [String], {nullable: true})
	endOnAction?: string[];

	/** кончается вместе с заклинанием заклинателя: `spell:<id>` — Удержание личности снимается с концом Концентрации */
	@Field({nullable: true})
	sheetKey?: string;

	/** что цель получает, когда эффект кончается по любой причине: слабость после Ускорения */
	@Field(() => Any, {nullable: true})
	onEnd?: EffectOnEnd;

	/** кончается вместе с захватом цели: Опутанность в щупальцах держится, пока цель Захвачена */
	@Field({nullable: true})
	whileGrappled?: boolean;

	/** пока длится, цель не восстанавливает ПЗ: «Пока цель Отравлена, она не может восстанавливать ПЗ» */
	@Field({nullable: true})
	noHealing?: boolean;

	/** пока длится, цель в команде наложившего: Подчинение личности */
	@Field({nullable: true})
	switchTeam?: boolean;

	/** «Второй провал»: проваленное повторное испытание снимает эти состояния и накладывает другие — Окаменение */
	@Field(() => SecondFailInput, {nullable: true})
	secondFail?: SecondFailInput;

	/** освободиться действием: проверка против СЛ */
	@Field(() => TimerEscape, {nullable: true})
	escape?: TimerEscape;
}

/** эффект на участнике, который кончится сам: состояния от существ, заклинания и эффекты персонажа */
@ObjectType()
export class EncounterTimer {
	@Field()
	id: string;

	@Field()
	targetKey: string;

	@Field({nullable: true})
	sourceKey?: string;

	@Field()
	title: string;

	@Field(() => String)
	boundary: TimerBoundary;

	@Field(() => Int)
	turns: number;

	/** состояния, которые снимаются */
	@Field(() => [String], {nullable: true})
	conditions?: string[];

	/** эффект в бланке персонажа: `spell:<id>`, ключ включённого эффекта или предмета */
	@Field({nullable: true})
	sheetKey?: string;

	@Field({nullable: true})
	repeatSave?: boolean;

	@Field({nullable: true})
	endOnDamage?: boolean;

	/** кончается, когда цель сама атакует, сотворяет заклинание или наносит урон */
	@Field(() => [String], {nullable: true})
	endOnAction?: string[];

	/** испытание для повтора: характеристика и СЛ */
	@Field({nullable: true})
	saveAbility?: string;

	@Field(() => Int, {nullable: true})
	saveDc?: number;

	/** повтор испытания с помехой: Непреодолимое заклинание */
	saveDisadvantage?: boolean;

	/** эффекты участника, которые снимает этот таймер */
	@Field(() => [String], {nullable: true})
	effectIds?: string[];

	/** что цель получает, когда эффект кончается по любой причине */
	@Field(() => Any, {nullable: true})
	onEnd?: EffectOnEnd;

	/** какое окончание породило этот таймер последствий: повторное окончание того же эффекта их не дублирует */
	onEndOf?: string;

	/** кончается вместе с захватом цели */
	@Field({nullable: true})
	whileGrappled?: boolean;

	/** второй провал повторного испытания: состояния вместо текущих; игрокам не отдаётся */
	secondFail?: SecondFailInput;

	/** освободиться действием: проверка характеристики против СЛ */
	@Field(() => TimerEscape, {nullable: true})
	escape?: TimerEscape;
}

/** сработавший таймер: обработчик после изменения сцены снимает эффект или просит повторить испытание */
export type FiredTimer = {timer: EncounterTimer; kind: 'expire' | 'save'};

/** итог испытания одной цели из пачки, отправленной разом: мастер видит, кто бросил и что вышло */
@ObjectType()
export class SaveResult {
	@Field()
	batchId: string;

	@Field()
	targetKey: string;

	@Field()
	name: string;

	/** pending — ждём броска игрока или решения о Легендарной устойчивости */
	@Field(() => String)
	status: 'pending' | 'success' | 'fail';

	/** бросок текстом: «17 (на кости 12)», «автоматический провал» */
	@Field({nullable: true})
	rolled?: string;

	/** урон после устойчивостей; 0 — урона нет; пусто — урон ещё ждёт ответа на реакцию */
	@Field(() => Int, {nullable: true})
	damage?: number;

	/** вид урона, если он один */
	@Field({nullable: true})
	damageType?: string;

	/** кто отправил испытание: игрок видит итоги своих пачек */
	sourceKey?: string;
}

/** что сыграно: по этому решается, можно ли вернуть ход игроку */
export type EncounterUnit = {round: number; keys: string[]; side: 'players' | 'master'};

export type EncounterSnapshot = {
	round: number;
	order: string[];
	turnIndex: number;
	active: string[];
	reopened: string[];
	pause: EncounterPause | null;
	combatants: EncounterCombatant[];
	units: EncounterUnit[];
	timers?: EncounterTimer[] | null;
};

/** сцена боя: собирается заранее, мастер запускает её в нужный момент */
@Entity()
@ObjectType()
export class Encounter extends BaseEntity {
	@PrimaryColumn('uuid')
	@Generated('uuid')
	@Field()
	id: string;

	@Index()
	@Column()
	@Field()
	campaignId: string;

	@Column()
	@Field()
	title: string;

	/** draft — заготовка, initiative — бросают Инициативу, active — идёт бой, finished — закончен */
	@Column({length: 16, default: 'draft'})
	@Field(() => String)
	status: EncounterStatus;

	@Column({default: 0})
	@Field(() => Int)
	round: number;

	@Column({type: 'json'})
	@Field(() => [EncounterCombatant])
	combatants: EncounterCombatant[];

	/** ключи участников в порядке Инициативы */
	@Column({type: 'json'})
	@Field(() => [String])
	order: string[];

	/** с кого в order начинается текущий ход */
	@Column({default: 0})
	@Field(() => Int)
	turnIndex: number;

	/** кто ходит сейчас: подряд идущие персонажи ходят одновременно */
	@Column({type: 'json'})
	@Field(() => [String])
	active: string[];

	/** игроки, которым мастер вернул ход */
	@Column({type: 'json'})
	@Field(() => [String])
	reopened: string[];

	@Column({type: 'json', nullable: true})
	@Field(() => EncounterPause, {nullable: true})
	pause: EncounterPause | null;

	@Column({type: 'json'})
	units: EncounterUnit[];

	/** эффекты, которые кончатся сами; null — нет ни одного */
	@Column({type: 'json', nullable: true})
	@Field(() => [EncounterTimer], {nullable: true})
	timers: EncounterTimer[] | null;

	/** итоги последних испытаний пачками; игроку — только тех, что отправил он сам или его спутник */
	@Column({type: 'json', nullable: true})
	@Field(() => [SaveResult], {nullable: true})
	saveResults: SaveResult[] | null;

	/** сработавшие при последнем изменении таймеры: в базу не пишутся */
	fired: FiredTimer[] = [];

	/** последствия окончания, уже применённые в этой обработке: у одного эффекта бывает и таймер бланка, и таймер цели */
	onEndFired: string[] = [];

	/** зоны заклинаний: кто внутри, когда срабатывают; поля — EncounterZone в lib/combat-zones */
	@Column({type: 'json', nullable: true})
	@Field(() => Any, {nullable: true})
	zones: EncounterZone[] | null;

	/** сработавшие на границах ходов зоны: в базу не пишутся */
	zoneFired: {zoneId: string; targetKey: string}[] = [];

	/** границы ходов при последнем изменении: правила хода участников выполняются после него; в базу не пишутся */
	turnFired: {key: string; edge: 'Start' | 'End'}[] = [];

	/** состояния на начало прошлых ходов: для отката */
	@Column({type: 'json'})
	history: EncounterSnapshot[];

	/** игроки, которым мастер может вернуть ход; игрокам — пусто */
	@Field(() => [String])
	reopenable: string[] = [];

	/** можно ли откатить ход */
	@Field()
	get canRollback(): boolean {
		return (this.history?.length || 0) > 1;
	}

	@Column({default: 1})
	@Field(() => Int)
	version: number;

	@CreateDateColumn({precision: 6})
	@Field(() => Date)
	createdAt: Date;

	@UpdateDateColumn({precision: 6})
	@Field(() => Date)
	updatedAt: Date;
}
