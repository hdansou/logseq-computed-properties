# Worked examples

Six small cases that together use every function. Each line is a formula on the page of the property named on the left. All of them were computed by the plugin in Logseq-DB: the first five on 2026-11-29 (graph `computed-demo`), the subscription case on 2026-12-12 (graph `computed-ui`). The results shown are the stored values on that day.

For what each function does, see [functions.md](functions.md).

## Order: arithmetic, a rollup, a choice

Items are tagged `Item` and point at their order through a Node property `Order`.

| Property (type) | Formula | Example result |
|---|---|---|
| Total (Number) | `= Quantity * Unit price` | 10 × 4.5 → 45 |
| Size (Text) | `= if(Total > 30, "Large", "Small")` | Large |
| Label (Text) | `= name() + " (" + Quantity + ")"` | Notebook (10) |
| Order total (Number) | `= sum(Item.Total via Order)` | 45 + 39 + 25 → 109 |
| Folder link (URL) | `= "http://mypc:8000/" + encode(name())` | http://mypc:8000/Website%20redesign (checked 2026-12-12 on a node named Website redesign) |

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

## Subscriptions: months, weeks and codes

Inputs: `Code` and `Seats` (Text), `Started` (Date), `Monthly fee` and `Fee in two years` (Number). The example row is `SUB-0042`, started 31 January 2026, with 3 seats at 12.5 a month and an expected fee of 13.78 in two years.

| Property (type) | Formula | Example result |
|---|---|---|
| Renewal (Date) | `= addmonths(Started, 12)` | Jan 31st, 2027 |
| First invoice (Date) | `= addmonths(Started, 1)` | Feb 28th, 2026 |
| Months active (Number) | `= monthsbetween(Started, today())` | 10 |
| Years active (Number) | `= yearsbetween(Started, today())` | 0 |
| Start week (Text) | `= "W" + week(Started) + ", day " + weekday(Started)` | W5, day 6 |
| Minutes today (Number) | `= hour(now()) * 60 + minute(now()) + 0 * [Monthly fee]` | 310 (at 05:10) |
| Sequence (Number) | `= number(slice(Code, 4))` | 42 |
| Is subscription (Checkbox) | `= startswith(Code, "SUB") && !endswith(Code, "X")` | checked |
| Yearly cost (Number) | `= [Monthly fee] * 12 * number(Seats)` | 450 |
| Three-year cost (Number) | `= round(sum([Yearly cost], [Yearly cost] * 1.05, [Yearly cost] * pow(1.05, 2)), 2)` | 1418.63 |
| Typical year (Number) | `= round(avg([Yearly cost], [Yearly cost] * 1.05, [Yearly cost] * pow(1.05, 2)), 2)` | 472.88 |
| Plan (Text) | `= ifs([Monthly fee] >= 50, "Team", [Monthly fee] >= 10, "Plus", "Free")` | Plus |
| Yearly rise (Number) | `= round((sqrt([Fee in two years] / [Monthly fee]) - 1) * 100, 1)` | 5 |

`Minutes today` multiplies an input by zero because a formula on a property needs at least one input property to know which nodes it applies to.

## Things the examples show

- A formula on a property applies to every node that has one of its inputs. `Has email` names `Full name` as well so that a contact without an email still gets an unchecked box instead of nothing.
- An unchecked Checkbox can be missing rather than false; `default(Done, false)` covers both.
- Property names that Logseq already uses (`Deadline`, `Due`, the tag `Task`) belong to Logseq. The examples use `Due date` and `Milestone` to stay clear of them.
