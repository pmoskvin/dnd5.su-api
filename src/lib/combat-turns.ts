import type {Campaign} from '../entity/campaign/Campaign';
import type {Encounter, EncounterCombatant} from '../entity/campaign/Encounter';
import {monsterPassives} from './monster-passives';
import {rollFormula} from './monster-stats';
import {removeFromOrder} from './encounter-engine';

/** число или кость правила: 15, «1d10», «5+3» */
export function amountOf(value: unknown): number {
	if (typeof value === 'number') return value;
	const text = String(value ?? '').replace(/\s+/g, '');
	if (/^-?\d+$/.test(text)) return Number(text);
	const sum = text.match(/^(\d+)\+(\d+)$/);
	if (sum) return Number(sum[1]) + Number(sum[2]);
	return rollFormula(text) ?? 0;
}

/** что нужно движку от боя, чтобы выполнить правило хода */
export type TurnTools = {
	log(encounter: Encounter, text: string): Promise<void>;
	title(combatant: EncounterCombatant): string;
	/** Временные ПЗ персонажу: уходят в бланк */
	giveTempHp(campaign: Campaign, target: EncounterCombatant, amount: number, title: string): Promise<void>;
};

/** существо восстановило ПЗ: отрубленные конечности отрастают, Утомление от них проходит; сколько отросло */
export function regrowLimbs(combatant: EncounterCombatant): number {
	const lost = combatant.limbsLost || 0;
	if (!lost) return 0;
	combatant.exhaustion = Math.max(0, (combatant.exhaustion || 0) - lost) || undefined;
	combatant.limbsLost = undefined;
	return lost;
}

/** правило хода существа со своим лечением: Регенерация тролля, Воля выжившего */
async function selfHeal(
	encounter: Encounter,
	campaign: Campaign,
	combatant: EncounterCombatant,
	rule: any,
	title: string,
	tools: TurnTools,
) {
	const blockedBy = (rule.blockedByDamage || []).filter((type: string) => combatant.damagedBy?.includes(type));
	const hp = combatant.hp ?? 0;
	if (blockedBy.length) {
		await tools.log(
			encounter,
			`${tools.title(combatant)}: ${title} не срабатывает — получен урон: ${blockedBy.join(', ')}`,
		);
	} else if (rule.minHp && hp < rule.minHp) {
		await tools.log(encounter, `${tools.title(combatant)}: ${title} не срабатывает — ПЗ меньше ${rule.minHp}`);
	} else {
		const amount = amountOf(rule.heal);
		if (amount > 0 && hp < (combatant.hpMax ?? Infinity)) {
			combatant.hp = Math.min(combatant.hpMax ?? Infinity, hp + amount);
			await tools.log(encounter, `${tools.title(combatant)}: ${title} — восстанавливает ${amount} ПЗ`);
			if (regrowLimbs(combatant))
				await tools.log(encounter, `${tools.title(combatant)} отращивает отрубленные конечности`);
			return true;
		}
	}
	if (rule.preventsDeath && hp === 0 && !combatant.defeated) {
		combatant.defeated = true;
		removeFromOrder(encounter, combatant.key, campaign.surpriseRule === 'skipTurn');
		await tools.log(encounter, `${tools.title(combatant)} умирает: ${title} не подняла его с 0 ПЗ`);
	}
	return false;
}

/**
 * начало или конец хода участника: правила хода его черт (регенерация, шипы, напоминания мастеру) и эффекты
 * «в начале хода» на нём (Временные ПЗ от Укрепляющего света). Урон по захваченным и рядом — мастеру строкой: карты нет
 */
export async function runTurnRules(
	encounter: Encounter,
	campaign: Campaign,
	key: string,
	edge: 'Start' | 'End',
	tools: TurnTools,
) {
	const combatant = encounter.combatants.find((candidate) => candidate.key === key);
	if (!combatant || combatant.outOfCombat) return;
	const at = edge === 'Start' ? 'turnStart' : 'turnEnd';
	if (edge === 'Start' && !combatant.defeated) {
		for (const effect of (combatant.effects || []).filter((candidate) => candidate.kind === 'tempHpEachTurn')) {
			const amount = amountOf(effect.amount);
			if (amount > 0) await tools.giveTempHp(campaign, combatant, amount, effect.title);
		}
	}
	if (combatant.kind === 'monster') {
		for (const trait of await monsterPassives(combatant)) {
			const rules: any[] = Array.isArray(trait.props.turn) ? trait.props.turn : [];
			const title = trait.title.replace(/\s*\(.*\)$/, '');
			for (const rule of rules.filter((candidate) => candidate.at === at && candidate.whose === 'self')) {
				if (combatant.defeated && !(rule.preventsDeath && (combatant.hp ?? 0) === 0)) continue;
				if (rule.heal != null) await selfHeal(encounter, campaign, combatant, rule, title, tools);
				if (rule.damage?.length) {
					const parts = rule.damage
						.map((part: any) => `${amountOf(part.formula)} ${part.type || ''}`.trim())
						.join(', ');
					const whom =
						rule.damageTargets === 'grappled'
							? 'захваченному им'
							: rule.damageTargets === 'grappler'
								? 'тому, кто его держит'
								: 'всем рядом';
					const drain =
						rule.drainHeal === true
							? '; столько же ПЗ восстанавливает сам'
							: typeof rule.drainHeal === 'number' && rule.drainHeal > 0
								? `; восстанавливает сам ${rule.drainHeal < 1 ? `${Math.round(rule.drainHeal * 100)}%` : rule.drainHeal} от нанесённого`
								: '';
					await tools.log(
						encounter,
						`${tools.title(combatant)}: ${title} — ${parts} урона ${whom}; нанесите вручную${drain}`,
					);
				}
				if (rule.manual && rule.heal == null && !rule.damage?.length) {
					await tools.log(encounter, `${tools.title(combatant)}: ${title} — ${rule.manual}`);
				}
			}
		}
	}
	for (const zone of (encounter.zones || []).filter((one) => one.sourceKey === key && one.drift?.at === at)) {
		await tools.log(
			encounter,
			`${zone.title}: зона сдвигается на ${zone.drift!.distance} футов — отметьте, кто теперь внутри`,
		);
	}
	if (edge === 'Start') combatant.damagedBy = undefined;
}

/** существо на 0 ПЗ с регенерацией, которая не даёт умереть: выбывает, только если она не сработает в начале хода */
export async function hasDeathPreventer(combatant: EncounterCombatant) {
	for (const trait of await monsterPassives(combatant)) {
		const rules: any[] = Array.isArray(trait.props.turn) ? trait.props.turn : [];
		const rule = rules.find((candidate) => candidate.preventsDeath && candidate.heal != null);
		if (!rule) continue;
		const blocked = (rule.blockedByDamage || []).some((type: string) => combatant.damagedBy?.includes(type));
		if (!blocked) return trait.title.replace(/\s*\(.*\)$/, '');
	}
	return undefined;
}
