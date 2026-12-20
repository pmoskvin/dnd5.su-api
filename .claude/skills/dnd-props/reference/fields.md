# Поля props и choose

Пересказ `pages/sheets/character/model/types.ts`. Если поля здесь нет, смотреть там.

## Умения, защиты, чувства

| Поле | Значение | Пример |
|---|---|---|
| `abilityIncrease` | повышение характеристик, `cap` — предел | `{"Strength": 1, "cap": 20}` |
| `abilityMinimum` | характеристика не ниже | `{"Strength": 19}` (Рукавицы мощи огра) |
| `savingThrowProficiency`, `skillProficiencies`, `armorProficiencies`, `weaponProficiencies`, `toolsProficiencies`, `musicalInstrumentProficiencies`, `languages` | списки id | `["Constitution"]`, `["Stealth"]` |
| `savingThrowAdvantage` | отметка о преимуществе к испытаниям в сводке защит; сам бросок не меняет — для механики нужен `rollMode` | `["Strength"]` |
| `savingThrowConditionAdvantage` | преимущество против состояний | `["frightened"]` |
| `savingThrowSourceAdvantage` | против `spell` или `magic` | `["magic"]` |
| `resists`, `immunities`, `vulnerabilities` | типы урона | `["fire"]`, `["{draconic-ancestry}"]` |
| `resistsSource` | `spell`, `rangedWeaponAttack` | |
| `conditionImmunities` | состояния | `["charmed"]` |
| `darkvision`, `blindsight`, `tremorsense`, `truesight` | дальность, берётся максимум | `60` |
| `darkvisionBonus` | прибавка к имеющемуся Ночному зрению | `60` |
| `sheetNotes` | строки «Особое» в блоках, когда полем не выразить | `{"defenses": "…", "senses": "…", "proficiencies": "…"}` |

Навыки: `Athletics, Acrobatics, SleightOfHand, Stealth, Arcana, History, Investigation, Nature, Religion, AnimalHandling, Insight, Medicine, Perception, Survival, Deception, Intimidation, Performance, Persuasion`.

## Скорость, КБ, ПЗ

- **Скорость:**
  - `speed` — базовая скорость «не ниже»: берётся большая из скорости вида и `speed` (Ботинки бега и прыжков);
  - `speedBonus` — прибавка к ходьбе;
  - `allSpeedsBonus` — ко всем имеющимся скоростям;
  - `flySpeed`, `swimSpeed`, `climbSpeed`, `burrowSpeed` (`"{speed}"` — равна скорости ходьбы);
  - `speedMultiplier` — множитель, пока действует эффект.
- **КБ:**
  - `acBonus`;
  - `armoredAcBonus` — только в доспехе;
  - `unarmoredAcBonus` — только без доспеха и щита (Наручи защиты);
  - `unarmoredDefense: {base, abilities, withoutShield?}`.
- **ПЗ:**
  - `hpMax`, `hpIncrementEveryLevel`;
  - `tempHP` — заметка; у эффекта действия выдаётся при включении;
  - `temporaryHitPointsBonus: {value, condition?}`.
- `carryingSizeBonus` — грузоподъёмность.

## Броски

- **Бонусы:** `savingThrowBonus`, `abilityCheckBonus`, `spellAttackBonus`, `spellSaveDcBonus`, `proficiencyBonus`, `rangedAttackBonus`.
- **`initiativeBonus`** — прибавка к Инициативе: Бдительный `{proficiency}`, Грозный налётчик `{Wis}`. Не `abilityCheckBonus`: тот действует на все проверки.
- **`rollBonus`:** `[{kind, dice, ability?, skill?}]` — кость, которая добавляется всегда (Благословение, Наставление).
  - `kind`: `attack | save | check | initiative | deathSave`.
  - **Только кости.** Бланк берёт из `dice` лишь кости: число (`"10"`, `"5"`) пропадает, формулы (`max(1, {Cha})`) не вычисляются. Плоский бонус к навыку или Инициативе сейчас не выражается, в отчёт.
- **`rollMode`:** `[{kind, mode: 'advantage'|'disadvantage', ability?, skill?, condition?}]`. С `condition` бланк только подсказывает.
- **`rollOption`:** что игрок может сделать с d20.
  - `timing: 'before'` — окно перед броском; `'after'` — окно результата.
  - `kind?` — список видов бросков; без него любой Тест D20; `damage` — бросок урона.
  - `ability?`, `skill?`, `title?`, `condition?`; `onD20?` — только если на d20 выпало это число. `spellOnly?` — только к атакам заклинаниями (Ищущее заклинание).
  - Действие, одно из:
    - `addDie` — кость или `'resource'`; формула вычисляется, но в бросок идут только кости, поэтому `{proficiency}` или `"2"` ничего не добавят;
    - `reroll` с `rerollBonus?`;
    - `advantage`;
    - `setD20` — число или `'portent'`;
    - `minimumTotal`;
    - `rerollDamage` (с `kind: ['damage']`): `keepHigher` — перебросить урон и оставить лучший (Свирепый атакующий), `lowestDie` — перебросить худшую кость (Прокол).
  - `spend: {resource?, cost?, action?: <вид действия особенности> | 'uses', heroicInspiration?}`.
- `portentDice` — сколько d20 Знамения бросается после Долгого отдыха; от разных источников складываются.

## Урон и атаки

- **`critRange`** — с какого значения d20 атака критическая (Чемпион); **`unarmedDamageDie`** — кость Безоружного удара; оба применяются.
- **`tempHP`** в props действия (`bonusAction.props.tempHP`) выдаётся при включении эффекта (Прилив адреналина); формула с костями (`{dice:1d8} + max(1, {Wis})`) бросается в окне при включении (Неутомимый). В props самой особенности — только заметка, бланк его не выдаёт.
- **`damageBonus` не использовать:** бланк его не применял. Бонус к урону — это `extraDice` с числом или формулой в `dice` (Ярость, Дуэлянт, Мастер большого оружия, Сильные заклинания); все прежние `damageBonus` переведены 2026-11-18.
- `extraAttack` — сколько дополнительных атак; `unarmedDexterity`.
- `martialArts: true` — Боевые искусства монаха: монашеское оружие (простое рукопашное и воинское рукопашное Лёгкое) бьёт Ловкостью и костью Безоружного удара, если она больше; СЛ Захвата и Толчка от Ловкости. Только у `monk-martial-arts`.
- `twoHandedDamageDieMin` — Бой большим оружием.
- `weaponAbility: {ability, proficientOnly?, weapons?, meleeOnly?, damageDie?, damageTypes?}` — характеристика для атаки и урона оружием вместо Силы/Ловкости, если выше. `ability: 'spellcasting'` — лучшая заклинательная. `weapons` — id базового оружия или ссылка на выбор (`{pact-weapon}`), `damageDie` заменяет кость, `damageTypes` — вид урона на выбор. Песнь клинка — Интеллект, `proficientOnly`; Шиллейла (props заклинания с `onCaster`, кость через `levels`) — `weapons: [club, quarterstaff]`; Договор клинка — выбор `pact-weapon` типа weapon с `change: 'effect'`.
- `weaponEffect: {attackBonus?, damageBonus?, extraDamage?, damageTypes?, nonmagical?, melee?, bySlot?}` — эффект на одно выбранное оружие в руках (выбор в окне применения или в «Эффектах», одно подходящее берётся само). Священное оружие — в `free.props` с `duration`; Волшебное и Стихийное оружие — props заклинания с `onCaster: true`, рост по ячейке — `bySlot` (накопительно), тип доп. урона — ссылка на выбор заклинания (`{damage-type}`).
- `weaponAttack` (только у заклинаний, рядом с `dice`/`onCaster`): сотворение — атака выбранным оружием: `{ability: 'spellcasting', damageTypes, extraDamage: {уровень: кости}, extraDamageType}` — Верный удар.
- `oneHandedAttacks: true` — пока действует, оружием двумя руками не атакуют: Двуручное оружие на карточках заблокировано, Полуторное только одной рукой (Песнь клинка).
- `weapon: {attackBonus?, damageBonus?, extraDamage?: [{dice, type?, condition?}]}` — атаки самим предметом.
- `unarmedStrike` — то же для Безоружного удара.
- **`extraDice`:** кости, которые игрок добавляет перед броском урона или лечения.
  - `on`: `weaponDamage | unarmedDamage | beastDamage | spellDamage | spellHealing`; `title?`.
  - `dice` — формула или `'resource'`. Число и модификатор допустимы (`"{Int}"`, `"2"`): в отличие от `rollBonus`, они попадают в бросок урона.
  - `on` — всегда массив, даже из одного значения.
  - Тип урона:
    - `damageType?` — без него берётся тип оружия;
    - `damageTypes?` — выбор при броске.
  - `weapon?: {properties?: ['Finesse'…], ranged?, melee?}` — какое оружие подходит.
  - `ability?` — атака связана с этой характеристикой: Урон от Ярости — `'Strength'`.
  - `spell?: {level?, id?, damageTypes?}` — какое заклинание подходит: `level: 0` — только фокусы (Сильные заклинания), `id` — заклинание или ссылка на выбор (`'{agonizing-blast-spell}'`), `damageTypes` — вид урона заклинания, можно ссылкой на выбор (Связь со стихиями).
  - `condition?`; `oncePerTurn?` — напоминание.
  - `withAdvantage?` — галочка стоит сама, если атаку бросили с Преимуществом.
  - `byDefault?` — галочка стоит всегда.
  - `spend?`.
- **`extraDiceRider`:** `[{feature, title, cost, note?}]` — эффект за `cost` костей чужого `extraDice` (Хитроумный удар).
- **`extraDiceCondition`:** `[{feature, condition}]` — дописывает условие к чужому `extraDice`.

## Ресурсы и действия

- **`resources`:** `[{id, max, min?, die?, recharge, regainsOnShortRest?, regain?, title?}]`.
  - `recharge`: `shortRest | longRest | shortOrLongRest | dawn | dusk | midnight`.
- **`usage`, `usageMin`, `recharge`** — у самой особенности, без отдельного действия.
- **Действия** `action | attack | bonusAction | reaction | magicAction | free | afterShortRest` — объект `ActionProps`:
  - **использования:**
    - `title?`, `usage?`, `min?`, `recharge?`, `regainsOnShortRest?`;
    - `resource?` — тратит ресурс по id.
  - **эффект:**
    - `props?` — эффект, пока он включён; `{}` — эффект без полей, от которого зависят `whileActive`;
    - `duration?: {amount, unit: round|minute|hour, upTo?}`.
  - **бросок и урон:**
    - `attackRoll?: {ability}` — `ability` можно списком, берётся лучшая: Фехтовальный Психический клинок `["Strength", "Dexterity"]`;
    - `damage?`, `damageType?`, `extraDamage?`;
    - `save?: {ability, dc}`;
    - `area?` — только область или дальность («Конус 30 футов»), не заметка; `healing?`;
    - `rollsResourceDie?` — применение бросает кость ресурса.
  - **прочее:**
    - `grantDie?: {kind, title, die: 'resource' | формула, rolls?}` — кость другому персонажу;
    - `procedure?` — окно по кнопке «Применить» (`model/procedures.ts`);
    - `coating?: {item?, damageTypes?, effect?, halfOnSave?, self?}` (`self` — только своё оружие: Ядовитый кинжал) — нанесение яда на оружие: в окне выбирается оружие, `damage`/`damageType`/`save` действия добавляются к следующему попаданию им и предлагаются в окне урона (как кары). `item` — доза, которую тратит действие особенности (черта Отравитель → `poisoners-poison`); `damageTypes` — с каким уроном оружия действует (Обычный яд: piercing, slashing); `effect` — что ещё при провале; `halfOnSave` — половина при успехе.
- `whileActive: '<id особенности>'` — props действуют, только пока включён эффект этой особенности.
  - вариант выбора, который «выбирается каждый раз при включении» (Ярость дикой природы, Небесное откровение), — `whileActive` в props варианта и `change: 'effect'` у группы: выбор меняется прямо в эффекте на бланке.
- `noSpellcasting` и `allowsSpellcasting` — запрет сотворения (Дикий облик) и отмена запрета (Заклинания зверя).
- Облик Животного (Дикий облик):
  - `beastForms: {known?, maxCr?, fly?}` — сколько обликов знать, предельный КО (`'1/4'` или формула с округлением вниз — `'{level}/3'` у Круга луны), можно ли с полётом. Из всех особенностей берётся самое щедрое; таблицу по уровням задают через `levels`.
  - `beastShape: true` — в props эффекта действия: пока эффект включён, персонаж в выбранном облике (КБ, скорости, Сила/Ловкость/Выносливость, размер, атаки — из блока параметров чудовища; доспех, щит, оружие и то, что держат в руке, не действуют).
  - `beastShapeArmorClass` — КБ в облике, если больше КБ облика (`'13+{Wis}'`).
  - `beastShapeTemporaryHitPoints` — Временные ПЗ при принятии облика вместо обычных, если больше (`'{level}*3'`).
  - `beastAttackDamageTypes: ['radiant']` — вид урона, который атаки облика наносят вместо своего на выбор при попадании (Лунное сияние). Вместе с `whileActive: 'druid-wild-shape'`.
  - Известные облики выбираются в choose особенности: `{key: 'beastForms', type: 'beast', multiple: true, change: 'longRest', changeLimit: 1}` — варианты отбираются по `beastForms`, без `max` их число берётся из `beastForms.known`.
  - доп. кости на атаки облика — `extraDice.on: ['beastDamage']` (Удар природы — `['weaponDamage', 'beastDamage']`, Лунный облик).
- Превращение заклинанием: `shape: {mode, form}` в props заклинания, `form` — ключ его choose с id существа. Режим задаёт, что сохраняется (правила в `SHAPE_RULES` бланка):
  - `polymorph` — всё из блока параметров, кроме ПЗ и Костей здоровья; особенности, черты и снаряжение не действуют; Временные ПЗ по ПЗ формы, без них заклинание заканчивается. Вместе с `noSpellcasting: true`.
  - `truePolymorph` — то же, но без досрочного конца.
  - `shapechange` — Интеллект, Мудрость, Харизма, владения и особенность Заклинания свои, снаряжение действует; Временные ПЗ по ПЗ первой формы.
  - Выбор формы: `{key: 'polymorph-form', type: 'beast', filters: {crUpToLevel: true}}`; любое существо — `type: 'creature'`, исключить типы — `filters.excludeCreatureType: ['construct', 'undead']`.
- Спутник: `companion: {monster, hp?, ac?}` — блок параметров чудовища, ПЗ и КБ формулами (`{slotLevel}` — круг ячейки, `{level}` — уровень класса, `{Wis}`); без формулы — из блока параметров. Атаки берутся из английского текста блока: «Bonus equals your spell attack modifier», «+ the spell’s level», «plus your Wisdom modifier».
  - У заклинания — в props (`'summon-dragon'`) или в props вариантов choose, если от варианта зависят ПЗ или КБ (Воздух/Земля/Вода у `summon-beast`). Призывается при сотворении, уходит с концом Концентрации или при 0 ПЗ.
  - У особенности — в props особенности или варианта (`beast-master-primal-companion`: земной, морской, небесный зверь); призывается кнопкой в блоке «Спутники» вкладки «Действия».
  - `variant` — вариант как в английской пометке блока параметров («Air» для «Flyby (Air Only)»): черты других вариантов скрыты, вид урона «Radiant (Celestial)» берётся по варианту.
  - `count` — сколько существ (`'1+2*({slotLevel}-3)'`, `'{spellcasting}/2'` — модификатор заклинательной характеристики), `stacks: true` — повторное сотворение добавляет, а не заменяет (Оживление мертвецов).
  - `damageType` + `casterResistance: true` — вид урона, выбранный при сотворении (дыхание Духа дракона), и Устойчивость к нему у заклинателя, пока дух призван.
  - `upcastDie: {die: 4, above: 5}` — кость урона атак за каждый круг выше 5-го (Живой предмет).
  - Действия существ: атаки, испытания («DC equals your spell save DC», «Failure: 2d6 … damage», «Success: Half damage») и лечение («regains Hit Points equal to 2d8 + the spell’s level») разбираются из английского текста; Мультиатака с «половиной круга» считается.
- `abilitySavingThrowBonus: {Constitution: '{Wis}'}` — бонус к испытаниям одной характеристики (Улучшенные формы круга друидов).
- `skillBonus: {Arcana: 'max(1, {Wis})'}` — прибавка к проверкам отдельных навыков, видна в числе навыка и пассивном Внимании (Волхв).
- `afterLongRest: {heroicInspiration: 1}`.

## Заклинания у особенностей и предметов

- **`spells`:** `[{spell, level?, prepared?, usage?, min?, recharge?, ability?, resource?, orSlot?, ritualOnly?, cost?, saveDc?, attackBonus?, slotLevel?}]`. `level` бланк не читает, это справка. `slotLevel` — заклинание появляется, когда у персонажа есть ячейки этого круга, Магия договора считается (черты «Адепт <школы>»). `saveDc` нужен каждому предмету, у которого в описании своя СЛ, иначе бланк берёт СЛ персонажа; `cost` — расход зарядов, если не 1; `cost: 0` — без траты зарядов. Заклинания предмета не творятся ячейками персонажа: без `usage` и `resource` они неограниченны. `ritualOnly: true` — «но только как Ритуал»: на бланке только карточка ритуала (Говорящий с животными). `orSlot: true` — вместо ресурса можно потратить ячейку (Дикий спутник: Дикий облик или ячейка), одна карточка с выбором оплаты; отдельное действие за ресурс тогда не нужно.
- **`spellcasting`:** `{mode: prepared|spellbook|known, class, ability, table?}` — только у классов и подклассов-заклинателей.

## Свойства предмета (`ItemProps`)

```json
{"equipped": {...}, "attuned": {...}, "used": {...}, "use": {"kind": "action", "damage": "{dice:2d6}", "keepsItem": false}, "fixedDamage": false}
```

- **`used` работает только вместе с `use`:** применение (`use`) тратит предмет и включает `used` эффектом в «Эффектах» (снимается вручную или Долгим отдыхом); `used.spells` становятся действующими заклинаниями, их props попадают в лист. Без `use` предмета нет в «Действиях». `use.upgrade: {weapon, ammunition, ammunitionCount, damageTypes, meleeOnly}` — применение превращает немагическое оружие/боеприпасы в магические с основой (Масло остроты → weapon-3, 20 шт. ammunition-3). Зелья — `use: {kind: 'bonusAction'}`, масла на 1–10 минут — `kind: 'free'`. `used.weapon` не работает: бонус не привязывается к оружию — используйте `use.upgrade` или `coating`.
- **Яды** (`type = 'PO'`): `poisonType = 'Injury'` и Обычный яд — `use.coating` с Бонусным действием и `damageTypes: ["piercing", "slashing"]` (оружейный яд действует только с колющим или режущим уроном); Contact/Ingested/Inhaled — `use: {kind: 'action', save, damage?}`.
- Предмет с настройкой — `attuned`, даже если в тексте написано «пока вы носите».
- **Родитель с вариантами** (Броня устойчивости, Кольцо устойчивости, Зелье устойчивости, Камень Иун) props не получает: их получают дочерние предметы (`parentId`).
- Именной предмет (Хью, Светоносец, Драконий зуб) получает `baseItemId`, а общий `choose` с baseItem у него убирается.
- В `magicAction` и других действиях по одному объекту: второе действие того же вида у предмета не выразить, в отчёт.
- **Инструмент** (`type` AT, T, INS, GS) — `tool: {ability, utilize: [{title, dc?}]}`: характеристика из строки «Характеристика» и варианты из строки «Использование» описания (СЛ — из «(СЛ N)»; без СЛ — без `dc`). Бланк показывает карточку «Использование» во вкладке «Действия»: проверка характеристики, Бонус умения — если персонаж владеет инструментом; в бою тратит действие. Изготовление (строка «Изготовление») бланк не считает.
- **Свиток заклинания** — `spellScroll: {saveDc, attackBonus}` по таблице круга и `choose: [[{key: "spell", type: "spell", label: "Заклинание", filters: {spellLevel: [N]}}]]`: заклинание выбирается при добавлении, свиток попадает во вкладку «Действия» и тратится сотворением.

## Свойства заклинания

```json
{"dice": {"kind": "damage|healing|temporaryHitPoints", "base": "8d6", "perSlot": "1d6", "addsModifier": false, "byCharacterLevel": {"5": "2d10"}},
 "targets": {"count": 3, "perSlot": 1}, "rollBonus": [...], "acBonus": 2}
```

- Всё, кроме `dice` и `targets`, действует на цель.
- `dice.typeChoice: true` — вид урона выбирает заклинатель из `damage` заклинания (Хроматический шар, Призрачные стражи): выбор обязателен в окне сотворения и пишется в журнал. Если несколько видов наносятся сразу (Ледяной нож, Огненный столп), флаг не ставится.
- `kind: 'temporaryHitPoints'` — Временные ПЗ заклинателю: после сотворения бланк открывает окно «бросить или вписать» (Ложная жизнь `2d4+4`, `perSlot: "5"`; Броня Агафиса `5`, `perSlot: "5"`).
- Без `targets` у заклинания одна цель.
- `onHit: 'melee' | 'ranged' | 'any'` — сотворяется при попадании и добавляет свои кости к урону атаки: кары, Опутывающий удар, Град шипов. Бланк предлагает их в шаге урона с выбором ячейки.
- `onCaster: true` — props действуют на заклинателя, хотя дистанция не «На себя»: Метка охотника, Сглаз, Божественное благоволение. Урон у них через `extraDice`, а `dice` нет: иначе сотворение откроет бросок урона.
- Урон каждого хода (Призыв молнии, Лунный луч) отдельно не заполняется: у действующего заклинания в «Эффектах» есть кнопка «Урон».
- Урон, который наносится не при сотворении, а при входе в область (Страж веры), в `dice` не писать: сотворение откроет бросок урона.
- `sheetNotes` у заклинания показываются в листе цели, пока заклинание на ней действует. Подходит для защит без поля: Размытый образ, Дубовая кора.
- Props заклинания — это эффект на цели. Призывы, превращения, утилиты, штрафы врагам и бафы только союзникам в props не идут.
- `combat.direct.effects` с `kind: 'extraAction'` — дополнительное Действие цели в бою, когда заклинание сотворил другой персонаж через цели боя (Ускорение): бланк цели считает его в экономике действий. Верхнеуровневый `extraActionEachTurn` действует, только когда заклинание лежит в `activeSpells` цели (сам заклинатель или цель, выбранная в окне сотворения); direct-эффект закрывает боевой путь. Оба не складываются.
- **`combat.onEnd`** — последствия окончания эффекта на его цели: `{conditions: [{condition: 'Incapacitated'}], effects: [{kind: 'speed', set: 0}]}`. Бой накладывает их, когда таймер состояния или эффекта кончается по любой причине: срок вышел, снята Концентрация заклинателя, эффект снят вручную, успешное повторное испытание или освобождение. Длительность писать не нужно: сервер сам ставит конец следующего хода цели (если ход цели уже идёт — конец следующего за ним). Внутренние `effects` — обычные объекты `TargetEffect`, но без `ends`; внутренний `onEnd` не поддерживается, чтобы не было цепочек. Таймер бланка получает `onEnd` только у заклинания, сотворённого самим владельцем бланка: полученное от другого заклинателя или данное предметом действие его не наследует. Пример у Ускорения: Выход из строя и Скорость 0 после окончания.

## choose

- **props вариантов у предметов и заклинаний** применяются, как у особенностей: выбранный вариант записи снаряжения (`entry.choices`) или действующего заклинания (`activeSpells[].choices`) добавляет свои props (Огненный щит: `resists` в варианте «Тёплый/Морозный», Иной облик). Подстановка `{ключ-выбора}` тоже работает (Сонгал). У заклинания, у которого в props только `dice`, действие на заклинателя берётся из вариантов.

Формат в базе: `[[группа, группа…]]`.

```json
{"key": "draconic-ancestry", "type": "option", "label": "Дракон-предок", "max": 1,
 "change": "levelUp|longRest|eachLevel|effect", "params": {...}, "filters": {...},
 "options": [[{"key": "fire", "label": "Огонь", "props": {"resists": ["fire"]}, "choose": [...]}]]}
```

- **Тип группы (`type`):** `ability, skill, expertise, tool, instrument, gamingSet, language, weapon, spell, feat, feature, subClass, proficiency, option, item`.
  - Без `options` варианты берутся из справочника по типу и `filters`.
- **Варианты** писать объектами `{key, label}`: строка `"fire"` превращается в вариант без подписи.
- **Ссылки на выбор:** в props варианта или особенности — `"{key}"`, например `"resists": ["{draconic-ancestry}"]`.
  - `params.spellcastingAbility` и `filters.class` тоже принимают ссылку на выбор соседней особенности той же черты: `"{magic-initiate-spellcasting-ability}"`.
  - `spells[].spell` ссылку не раскрывает: выбранное игроком заклинание предмета (заговорённое оружие, свиток) пока не выражается.
- **Props вариантов поддерживают `levels`**, как props особенности: так улучшения на 14-м уровне дописываются в вариант (Божественный удар 2d8).
- **`levels` у самой группы** — поправки `label`, `max`, `filters`, `params` по уровню, на котором получена особенность, накопительно; `filters` и `params` сливаются с основными. Нужны особенностям, которые повторяются на нескольких уровнях (в колонке `levels` их несколько): Мистический арканум `{"13": {"filters": {"spellLevel": [7]}}}`, Знаток школы (3, 5 … 17) `{"5": {"max": 1, "filters": {"spellLevel": [1, 2, 3]}}}`. Если особенность становится повторяющейся, ключи выборов меняются на `…@<уровень>#0` — старые нужно перенести в `state-migrations.ts`.
- **`change: "eachLevel"`** умножает `max` на число уровней класса после получения. С `max` формулой (`{proficiency}`) его не ставить: выйдет «0 из 0» (Ритуальный заклинатель).
- **`params`:**
  - `increase`, `cap` — для характеристик;
  - `prepared`, `usage`, `recharge`, `spellcastingAbility` — для выбранных заклинаний;
  - `unique` — значение при повторном взятии черты должно отличаться.
- **`filters`:**
  - `class`, `spellLevel`, `school`, `ritual`;
  - `featCategory`, `featureType` (`Maneuver, Invocation, Metamagic, ArcaneShot, WildMagic`);
  - `weaponCategory`, `itemType`, `armorKind`, `itemSubType`;
  - `language`, `artisan`, `skillProficient`.
- **Основа магического предмета:** `{"key": "baseItem", "type": "item", "label": "Оружие", "filters": {"itemType": ["Weapon"]}}`.
