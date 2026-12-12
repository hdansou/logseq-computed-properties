# Formula reference

<!-- Generated from src/reference.ts by `bun run docs`. Do not edit by hand. -->

A formula reads properties of the same node by their titles and combines them with operators and 53 functions. Every example on this page is run by the test suite. The examples assume the current time is Tuesday 17 November 2026, 09:00.

## Rules that apply everywhere

- **Property names.** Write the title as it is: `Unit price`. Put it in brackets when it contains an operator character or parentheses: `[Net-price]`, `[Total (EUR)]`.
- **Literals.** Numbers `12.5`, text `"in quotes"`, `true` and `false`.
- **Numbers.** Results keep 15 significant digits, so `0.1 + 0.2` is `0.3` and large amounts stay exact. Dividing by zero gives no result.
- **Text.** Length and splitting count visible characters, so an emoji is one. `contains` and `==` are case-sensitive.
- **Size.** A formula can have at most 5000 characters, and a text result at most 100000.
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
| `date - date` | The number of days between two dates: whole calendar days, unless both sides have a time, then elapsed time (1.5 for 36 hours; multiply by 24 for hours). | `Deadline - today()` | Deadline = 2026-12-24 | `37` |
| `== !=` | Equal, not equal. Both sides must be the same kind: numbers, text, dates or true/false. Text is case-sensitive. | `Status == "Done"` | Status = Doing | `false` |
| `< <= > >=` | Compares two numbers, two dates, or two texts in dictionary order (`item 9` before `item 10`). Different kinds give an error: write `date("2026-12-01")` to compare with a date. | `Deadline < today()` | Deadline = 2026-12-24 | `false` |
| `&& \|\| !` | And, or, not. Each side must be true/false. A side that settles the answer wins even when the other is missing: `false && Missing` is false. | `!Done && Deadline < today()` | Done = false, Deadline = 2026-11-01 | `true` |
| `( )` | Parentheses set the order. Without them * / % come before + -. | `(Price - Cost) / Price` | Price = 10, Cost = 6 | `0.4` |

## General functions

| Function | Description | Example | With | Result |
|---|---|---|---|---|
| `if(condition, then, else)` | Gives `then` when the condition is true, `else` when it is false. Only the chosen side is evaluated. | `if(Amount < 0, "Expense", "Income")` | Amount = -18.9 | `Expense` |
| `ifs(condition, value, …, else)` | Gives the value after the first condition that is true, or the last value when none is. Any number of condition, value pairs. | `ifs(Score >= 90, "A", Score >= 75, "B", "C")` | Score = 80 | `B` |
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
| `pow(number, power)` | The number raised to a power. | `round(Capital * pow(1 + Rate, Years), 2)` | Capital = 1000, Rate = 0.05, Years = 3 | `1157.63` |
| `sqrt(number)` | The square root. A negative number is an error. | `sqrt(Area)` | Area = 144 | `12` |
| `number(text)` | Reads text such as `12.5` or `-3` as a number. Text that is not a plain number is an error. | `number(Code) + 1` | Code = 204 | `205` |

## Text functions

| Function | Description | Example | With | Result |
|---|---|---|---|---|
| `contains(text, part) or contains(list, item)` | True when the text contains the part, or the list contains the item. | `contains(Email, "@example.org")` | Email = ada@example.org | `true` |
| `slice(text, start, end) or slice(list, start, end)` | The part from position `start` up to, not including, `end`. Positions start at 0; a negative one counts from the end. Without `end`, to the end. | `upper(slice(Name, 0, 3))` | Name = Ada Lovelace | `ADA` |
| `startswith(text, part)` | True when the text starts with the part. | `startswith(Code, "INV")` | Code = INV-204 | `true` |
| `endswith(text, part)` | True when the text ends with the part. | `endswith(File, ".pdf")` | File = report.pdf | `true` |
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
| `hour(date)` | The hour, 0 to 23. | `hour(Starts)` | Starts = 2026-11-20 14:30 | `14` |
| `minute(date)` | The minute, 0 to 59. | `minute(Starts)` | Starts = 2026-11-20 14:30 | `30` |
| `weekday(date)` | The day of the week as a number: 1 for Monday to 7 for Sunday. | `weekday(Deadline) > 5` | Deadline = 2026-12-24 | `false` |
| `week(date)` | The ISO week number, 1 to 53: weeks start on Monday and week 1 holds the first Thursday of the year. | `"W" + week(Deadline)` | Deadline = 2026-12-24 | `W52` |
| `addmonths(date, months)` | Moves a date by whole months; a negative number goes back, 12 is a year. A day the new month lacks becomes its last day. | `addmonths(Started, 1)` | Started = 2026-01-31 | `2026-02-28` |
| `monthsbetween(from, to)` | The completed months from the first date to the second; negative when the second is earlier. | `monthsbetween(Started, today())` | Started = 2026-01-31 | `9` |
| `yearsbetween(from, to)` | The completed years from the first date to the second, as for an age. | `yearsbetween(Born, today())` | Born = 1815-12-10 | `210` |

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
| `sum(a, b, …) or sum(list)` | Adds the numbers. | `sum(map(Lines, length(value)))` | Lines = ink, paper | `8` |
| `avg(a, b, …) or avg(list)` | The average of the numbers. | `avg(map(Lines, length(value)))` | Lines = ink, paper | `4` |

## Rollups

A rollup computes a value from the nodes that link to a node. It is the whole formula, not part of one.

| Rollup | Result |
|---|---|
| `sum(Item.Total via Order)` | The sum of `Total` over the `Item` nodes whose `Order` property points at the node |
| `avg(Item.Total via Order)` | Their average |
| `min(Item.Total via Order)`, `max(Item.Total via Order)` | The smallest and the largest |
| `count(Item via Order)` | How many `Item` nodes point at the node |

`Order` must be a Node property on the source nodes, and the result property must be a Number.

To roll up only some of the nodes, compute the filtered value on the source first: give `Item` a property `Paid total` with the formula `= if(default(Paid, false), Total, 0)`, then use `sum(Item.Paid total via Order)`.
