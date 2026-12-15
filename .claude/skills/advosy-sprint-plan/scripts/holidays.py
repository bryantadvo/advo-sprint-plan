#!/usr/bin/env python3
"""Company holidays, from the Advosy handbook's 7.3 Holiday Policy (advosy.app/kb/handbook/holiday-policy).

Usage:
  python3 holidays.py [<first year> <last year>]    rewrites data/holidays.json (default: this year and the next two)

The policy's paid holidays: New Year's Day, Presidents' Day, Memorial Day, Independence Day, Labor Day, Veterans Day,
Thanksgiving Day and the Friday after, Christmas Eve (half day) and Christmas Day. "When a holiday falls on a weekend,
the nearest weekday is observed": Saturday moves to the Friday before, Sunday to the Monday after.

data/holidays.json is what sprint.js and checkin.py read: {"source": ..., "days": {"yyyy-mm-dd": "<name>"}}. When the
policy changes, change HOLIDAYS below and run this again.
"""
import json, os, sys
from datetime import date, timedelta


def nth(year, month, weekday, n):
    """The nth weekday (Mon=0) of a month; n=-1 is the last."""
    if n > 0:
        d = date(year, month, 1)
        d += timedelta(days=(weekday - d.weekday()) % 7)
        return d + timedelta(weeks=n - 1)
    d = date(year, month + 1, 1) - timedelta(days=1) if month < 12 else date(year, 12, 31)
    return d - timedelta(days=(d.weekday() - weekday) % 7)


def observed(d):
    return d - timedelta(days=1) if d.weekday() == 5 else d + timedelta(days=1) if d.weekday() == 6 else d


def year_days(y):
    thanks = nth(y, 11, 3, 4)
    days = {
        observed(date(y, 1, 1)): "New Year's Day",
        nth(y, 2, 0, 3): "Presidents' Day",
        nth(y, 5, 0, -1): 'Memorial Day',
        observed(date(y, 7, 4)): 'Independence Day',
        nth(y, 9, 0, 1): 'Labor Day',
        observed(date(y, 11, 11)): 'Veterans Day',
        thanks: 'Thanksgiving Day',
        thanks + timedelta(days=1): 'Day after Thanksgiving',
        observed(date(y, 12, 25)): 'Christmas Day',
    }
    eve = observed(date(y, 12, 24))
    if eve not in days:   # Christmas Eve on a Saturday or Sunday can land on Christmas's own observed day
        days[eve] = 'Christmas Eve (half day)'
    return days


def main():
    a = sys.argv[1:]
    from datetime import datetime
    y0 = int(a[0]) if a else datetime.now().year
    y1 = int(a[1]) if len(a) > 1 else y0 + 2
    days = {}
    for y in range(y0, y1 + 1):
        days.update({d.isoformat(): n for d, n in year_days(y).items()})
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'holidays.json')
    json.dump({'source': 'https://advosy.app/kb/handbook/holiday-policy (7.3 Holiday Policy)',
               'days': dict(sorted(days.items()))}, open(out, 'w'), indent=1)
    print(f'wrote {len(days)} holidays, {y0} to {y1}, to data/holidays.json')


if __name__ == '__main__':
    main()
