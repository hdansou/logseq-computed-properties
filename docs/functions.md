# Formula reference

<!-- Generated from src/reference.ts by `bun run docs`. Do not edit by hand. -->

A formula reads properties of the same node by their titles and combines them with operators and 39 functions. Every example on this page is run by the test suite. The examples assume the current time is Tuesday 17 November 2026, 09:00.

## Rules that apply everywhere

- **Property names.** Write the title as it is: `Unit price`. Put it in brackets when it contains an operator character or parentheses: `[Net-price]`, `[Total (EUR)]`.
- **Literals.** Numbers `12.5`, text `"in quotes"`, `true` and `false`.
- **Numbers.** Results keep 15 significant digits, so `0.1 + 0.2` is `0.3` and large amounts stay exact. Dividing by zero gives no result.
- **Text.** Length and splitting count visible characters, so an emoji is one. `contains` and `==` are case-sensitive.
- **Missing values.** When an input is missing, the result is empty and the stored value is removed. `default()`, `empty()` and `if()` let you handle a missing input.
- **Types.** A function given the wrong type of value reports an error for that formula; the other formulas still run.
- **Result type.** The result must fit the property that stores it: Number, Text, URL, Checkbox (true/false), Date, DateTime, or a many-valued Text property for a list.

## Operators

| Operator | Description | Example | With | Result |
|---|---|---|---|---|
| `+ - * /` | Arithmetic on numbers. Dividing by zero gives no result. | `Quantity * Unit price` | Quantity = 3, Unit price = 4.5 | `13.5` |
| `%` | The remainder of a division. Works on decimals; the sign follows the left side (`-7 % 3` is `-1`). | `Minutes % 60` | Minutes = 155 | `35` |
| `+ with text` | Joins text. A number or date next to text is turned into text. | `"Q" + Quarter` | Quarter = 4 | `Q4` |
| `date + number` | Moves a date by a number of days. Use - to go back. Half a day adds 12 hours and gives a date with a time. | `Deadline + 7` | Deadline = 2026-12-24 | `2026-12-31` |
| `date - date` | The number of days between two dates: whole calendar days, unless both sides have a time, then elapsed time (1.5 for 36 hours). | `Deadline - today()` | Deadline = 2026-12-24 | `37` |
| `== !=` | Equal, not equal. Both sides must be the same kind: numbers, text, dates or true/false. Text is case-sensitive. | `Status == "Done"` | Status = Doing | `false` |
| `< <= > >=` | Compares two numbers, two dates, or two texts in dictionary order (`item 9` before `item 10`). Different kinds give an error: write `date("2026-12-01")` to compare with a date. | `Deadline < today()` | Deadline = 2026-12-24 | `false` |
| `&& \|\| !` | And, or, not. Each side must be true/false. A side that settles the answer wins even when the other is missing: `false && Missing` is false. | `!Done && Deadline < today()` | Done = false, Deadline = 2026-11-01 | `true` |
| `( )` | Parentheses set the order. Without them * / % come before + -. | `(Price - Cost) / Price` | Price = 10, Cost = 6 | `0.4` |

## General functions

| Function | Description | Example | With | Result |
|---|---|---|---|---|
| `if(condition, then, else)` | Gives `then` when the condition is true, `else` when it is false. Only the chosen side is evaluated. | `if(Amount < 0, "Expense", "Income")` | Amount = -18.9 | `Expense` |
| `default(value, fallback)` | Gives the value, or the fallback when the value is missing. | `Price * (1 - default(Discount, 0))` | Price = 20 | `20` |
| `empty(value)` | True when the value is missing, empty text or an empty list. | `empty(Notes)` | - | `true` |
| `now()` | The current date and time, to the minute. | `now()` | - | `2026-11-17 09:00` |
| `today()` | The current date without a time. | `today()` | - | `2026-11-17` |
| `name()` | The name of the node: the text of a block or the title of a page. | `name() + " (" + Quantity + ")"` | node name = Notebook, Quantity = 3 | `Notebook (3)` |
| `max(a, b, …) or max(list)` | The largest number. | `max(Estimate - Spent, 0)` | Estimate = 5, Spent = 8 | `0` |
| `min(a, b, …) or min(list)` | The smallest number. | `min(Stock, 10)` | Stock = 25 | `10` |

## Number functions

| Function | Description | Example | With | Result |
|---|---|---|---|---|
| `round(number, digits)` | Rounds to the given number of decimals; halves go away from zero (`2.5` to `3`, `-2.5` to `-3`). Without `digits`, to a whole number; `-2` rounds to hundreds. | `round(Price * 1.2, 2)` | Price = 12.345 | `14.81` |
| `ceil(number)` | Rounds up to a whole number. | `ceil(Hours / 8)` | Hours = 20 | `3` |
| `floor(number)` | Rounds down to a whole number. | `floor(Points / 10)` | Points = 47 | `4` |
| `abs(number)` | The number without its sign. | `abs(Amount)` | Amount = -18.9 | `18.9` |
| `tofixed(number, digits)` | The number as text with a fixed number of decimals. | `"$" + tofixed(Price, 2)` | Price = 4.5 | `$4.50` |

## Text functions

| Function | Description | Example | With | Result |
|---|---|---|---|---|
| `contains(text, part) or contains(list, item)` | True when the text contains the part, or the list contains the item. | `contains(Email, "@example.org")` | Email = ada@example.org | `true` |
| `replace(text, from, to)` | Replaces every occurrence of `from` with `to`. | `replace(Name, " ", "-")` | Name = Ada Lovelace | `Ada-Lovelace` |
| `split(text, separator)` | Cuts text into a list. | `split(Email, "@")` | Email = ada@example.org | `ada, example.org` |
| `lower(text)` | Lower case. | `lower(Name)` | Name = Ada Lovelace | `ada lovelace` |
| `upper(text)` | Upper case. | `upper(Code)` | Code = ab-12 | `AB-12` |
| `title(text)` | Capitalises the first letter of each word. | `title(Name)` | Name = ada lovelace | `Ada Lovelace` |
| `trim(text)` | Removes spaces at both ends. | `trim(Name)` | Name =   Ada  | `Ada` |
| `encode(text)` | Makes text safe to put inside a web address: a space becomes `%20`. | `"http://mypc:8000/" + encode(name())` | node name = Website redesign | `http://mypc:8000/Website%20redesign` |
| `length(text) or length(list)` | The number of characters, or of items. | `length(Name)` | Name = Ada Lovelace | `12` |

## Date functions

A Date property gives a date; a DateTime property gives a date with a time. Dates and times are in the time zone of the device. Patterns for `format`: `YYYY YY MMMM MMM MM M DD D dddd ddd HH H mm ss`, in English and case-sensitive. Other words are kept as written (`Due: D MMM`); put text in brackets when it is itself a pattern letter (`[D] D`).

| Function | Description | Example | With | Result |
|---|---|---|---|---|
| `date(text) or date(date)` | Reads `YYYY-MM-DD` or `YYYY-MM-DD HH:mm` as a date (with the time when the text has one). A date that does not exist is an error. Given a date, removes its time. | `date(Year + "-12-31")` | Year = 2026 | `2026-12-31` |
| `time(date)` | The time of day as text, `HH:mm`. | `time(Starts)` | Starts = 2026-11-20 14:30 | `14:30` |
| `format(date, pattern)` | The date as text in the given pattern. | `format(Deadline, "ddd D MMM YYYY")` | Deadline = 2026-12-24 | `Thu 24 Dec 2026` |
| `relative(date)` | The distance from today in words. | `relative(Deadline)` | Deadline = 2026-12-24 | `in 1 month` |
| `year(date)` | The year as a number. | `year(Deadline)` | Deadline = 2026-12-24 | `2026` |
| `month(date)` | The month as a number, 1 to 12. | `ceil(month(Deadline) / 3)` | Deadline = 2026-12-24 | `4` |
| `day(date)` | The day of the month. | `day(Deadline)` | Deadline = 2026-12-24 | `24` |

## List functions

A property that holds many values gives a list, in no fixed order: sort it before you rely on the order. Inside `filter` and `map`, `value` is the current item and `index` its position, starting at 0. A list result can be stored only in a many-valued Text property; use `join` to store it as one text.

| Function | Description | Example | With | Result |
|---|---|---|---|---|
| `filter(list, condition)` | Keeps the items for which the condition is true. | `filter(Keywords, length(value) > 3)` | Keywords = pen, paper, ink | `paper` |
| `map(list, formula)` | Computes a new item from each item. | `map(Keywords, upper(value))` | Keywords = ink, paper | `INK, PAPER` |
| `sort(list)` | Smallest first: numbers by value, dates by time, text in dictionary order. All items must be the same kind. | `sort(Keywords)` | Keywords = pen, ink, paper | `ink, paper, pen` |
| `reverse(list)` | The list in the opposite order. | `reverse(sort(Keywords))` | Keywords = pen, ink, paper | `pen, paper, ink` |
| `unique(list)` | Removes repeated items. | `unique(Keywords)` | Keywords = pen, ink, pen | `pen, ink` |
| `join(list, separator)` | Joins the items into one text. | `join(sort(Keywords), " / ")` | Keywords = pen, ink | `ink / pen` |
| `first(list)` | The first item. | `first(split(Name, " "))` | Name = Ada Lovelace | `Ada` |
| `last(list)` | The last item. | `last(split(Email, "@"))` | Email = ada@example.org | `example.org` |
| `sum(list)` | Adds the numbers of a list. | `sum(map(Lines, length(value)))` | Lines = ink, paper | `8` |
| `avg(list)` | The average of the numbers of a list. | `avg(map(Lines, length(value)))` | Lines = ink, paper | `4` |

## Rollups

A rollup computes a value from the nodes that link to a node. It is the whole formula, not part of one.

| Rollup | Result |
|---|---|
| `sum(Item.Total via Order)` | The sum of `Total` over the `Item` nodes whose `Order` property points at the node |
| `avg(Item.Total via Order)` | Their average |
| `min(Item.Total via Order)`, `max(Item.Total via Order)` | The smallest and the largest |
| `count(Item via Order)` | How many `Item` nodes point at the node |

`Order` must be a Node property on the source nodes, and the result property must be a Number.
