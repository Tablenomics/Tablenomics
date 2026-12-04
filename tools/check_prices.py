"""Safety checks before new prices go live.  Usage: python3 check_prices.py NEW_prices.js [OLD_prices.js]
Exits 1 (and prints why) if anything looks wrong, so nothing is published."""
import json, re, sys

def load(path):
    t = open(path, encoding='utf8').read()
    return json.loads(t.split('\nwindow.TN_PRICES=', 1)[1].rstrip().rstrip(';'))

new = load(sys.argv[1])
old = load(sys.argv[2]) if len(sys.argv) > 2 else None
problems = []

# 1. every ingredient the dinners use has a price
html = open('index.html', encoding='utf8').read()
needed = set(re.findall(r"\['([A-Za-z]+)',[\d.]+\]", html.split('const R = [', 1)[1].split('];', 1)[0]))
ids = {p['id'] for p in new['P']}
for i in sorted(needed - ids):
    problems.append(f'dinner ingredient "{i}" has no price')

# 2. prices are numbers in a believable range
for p in new['P']:
    if not isinstance(p.get('price'), (int, float)) or not (0.10 <= p['price'] <= 60):
        problems.append(f'{p["id"]}: price {p.get("price")!r} looks wrong')
    if p.get('reg') is not None and p['reg'] < p['price']:
        problems.append(f'{p["id"]}: regular price {p["reg"]} is below sale price {p["price"]}')
for store, items in new['OV'].items():
    for i, o in items.items():
        if not isinstance(o.get('price'), (int, float)) or not (0.10 <= o['price'] <= 60):
            problems.append(f'{store}/{i}: price {o.get("price")!r} looks wrong')

# 3. nothing moved wildly since last week
if old:
    before = {p['id']: p['price'] for p in old['P']}
    for p in new['P']:
        b = before.get(p['id'])
        if b and not (b / 3 <= p['price'] <= b * 3):
            problems.append(f'{p["id"]}: price jumped from {b} to {p["price"]}')
    for store, items in new['OV'].items():
        for i, o in items.items():
            b = old['OV'].get(store, {}).get(i, {}).get('price')
            if b and not (b / 3 <= o['price'] <= b * 3):
                problems.append(f'{store}/{i}: price jumped from {b} to {o["price"]}')

# 4. dates make sense
ad = new['STAMP']['ss'].get('ad', [])
if len(ad) != 2 or ad[0] > ad[1]:
    problems.append(f'Stop & Shop ad dates look wrong: {ad}')

if problems:
    print('NOT PUBLISHED. Problems found:'); [print(' -', x) for x in problems]; sys.exit(1)
print(f'OK: {len(new["P"])} Stop & Shop items, {sum(len(v) for v in new["OV"].values())} other-store prices, every dinner ingredient priced.')
