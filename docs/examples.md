# Worked examples

Five small cases that together use every function. Each line is a formula on the page of the property named on the left. All of them were computed by the plugin in Logseq-DB on 2026-11-29 (graph `computed-demo`); the results shown are the stored values on that day.

For what each function does, see [functions.md](functions.md).

## Order: arithmetic, a rollup, a choice

Items are tagged `Item` and point at their order through a Node property `Order`.

| Property (type) | Formula | Example result |
|---|---|---|
| Total (Number) | `= Quantity * Unit price` | 10 × 4.5 → 45 |
| Size (Text) | `= if(Total > 30, "Large", "Small")` | Large |
| Label (Text) | `= name() + " (" + Quantity + ")"` | Notebook (10) |
| Order total (Number) | `= sum(Item.Total via Order)` | 45 + 39 + 25 → 109 |

## Milestones: dates and numbers

Inputs: `Due date` (Date), `Done` (Checkbox), `Estimate` and `Spent` (Number, hours). The example row is due 5 December 2026 with 26 of 40 hours spent.

| Property (type) | Formula | Example result |
|---|---|---|
| Days left (Number) | `= Due date - today()` | 6 |
| Overdue (Checkbox) | `= !default(Done, false) && Due date < today()` | unchecked |
| Due in (Text) | `= relative(Due date)` | in 6 days |
| Deadline label (Text) | `= format(Due date, "ddd D MMM YYYY")` | Sat 5 Dec 2026 |
| Remaining (Number) | `= max(Estimate - default(Spent, 0), 0)` | 14 |
| Progress (Number) | `= min(round(default(Spent, 0) / Estimate * 100), 100)` | 65 |
| Workdays (Number) | `= ceil(Estimate / 8)` | 5 |
| Review on (Date) | `= Due date + 7` | 12 December 2026 |
| Quarter (Text) | `= year(Due date) + "-Q" + ceil(month(Due date) / 3)` | 2026-Q4 |
| Day of month (Number) | `= day(Due date)` | 5 |
| Year end (Date) | `= date(year(Due date) + "-12-31")` | 31 December 2026 |
| Checked (Text) | `= if(default(Done, false), "closed", "open, checked at " + time(now()))` | open, checked at 18:53 |

## Contacts: text

Inputs: `Full name` and `Email` (Text). The example row has the name `  ada lovelace ` (with stray spaces) and the email `ada@example.org`.

| Property (type) | Formula | Example result |
|---|---|---|
| Display name (Text) | `= title(trim(Full name))` | Ada Lovelace |
| Handle (Text) | `= lower(replace(trim(Full name), " ", "."))` | ada.lovelace |
| Domain (Text) | `= last(split(Email, "@"))` | example.org |
| Initials (Text) | `= join(map(split(trim(Full name), " "), upper(first(split(value, "")))), "")` | AL |
| Name length (Number) | `= length(trim(Full name))` | 12 |
| Has email (Checkbox) | `= !empty(Email) && !empty(Full name)` | checked |
| Work email (Checkbox) | `= !contains(Email, "gmail.com")` | checked |

## Articles: lists

Inputs: `Keywords` (Text, many values) and `Scores` (Number, many values). The example row has the keywords ink, fountain pen, paper, beginners and the scores 72, 35, 90.

| Property (type) | Formula | Example result |
|---|---|---|
| Keyword count (Number) | `= length(Keywords)` | 4 |
| Keyword list (Text) | `= join(sort(unique(Keywords)), ", ")` | beginners, fountain pen, ink, paper |
| Reversed (Text) | `= join(reverse(sort(Keywords)), " > ")` | paper > ink > fountain pen > beginners |
| Long keywords (Text, many values) | `= filter(Keywords, length(value) > 5)` | fountain pen, beginners |
| Shouting (Text, many values) | `= map(Keywords, upper(value))` | INK, FOUNTAIN PEN, PAPER, BEGINNERS |
| Score total (Number) | `= sum(Scores)` | 197 |
| Score average (Number) | `= round(avg(Scores), 1)` | 65.7 |

A many-valued property stores a set: two equal scores count once.

## Products: numbers and tiers

Inputs: `Price` and `Cost` (Number). The example row costs 21 and sells for 39.

| Property (type) | Formula | Example result |
|---|---|---|
| Price label (Text) | `= "$" + tofixed(Price, 2)` | $39.00 |
| Margin (Number) | `= round((Price - Cost) / Price * 100, 1)` | 46.2 |
| Whole price (Number) | `= floor(Price)` | 39 |
| Difference (Number) | `= abs(Cost - Price)` | 18 |
| Tier (Text) | `= if(Price >= 100, "Premium", if(Price >= 20, "Standard", "Budget"))` | Standard |

## Things the examples show

- A formula on a property applies to every node that has one of its inputs. `Has email` names `Full name` as well so that a contact without an email still gets an unchecked box instead of nothing.
- An unchecked Checkbox can be missing rather than false; `default(Done, false)` covers both.
- Property names that Logseq already uses (`Deadline`, `Due`, the tag `Task`) belong to Logseq. The examples use `Due date` and `Milestone` to stay clear of them.
