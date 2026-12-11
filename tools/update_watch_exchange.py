"""Update the watchlist from one completed hour of official PoE2 exchange data."""
import json
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen


WATCHLIST = Path(__file__).resolve().parents[1] / "unique-prices" / "data.json"
CURRENCY_NAMES = {
    "CurrencyAddModToRare": "高貴なオーブ",
    "CurrencyModValues": "神のオーブ",
    "CurrencyUpgradeToRare": "錬金術のオーブ",
    "CurrencyUpgradeMagicToRare": "王者のオーブ",
    "CurrencyRerollRare": "混沌のオーブ",
}


def exchange_quote(markets, gem):
    candidates = []
    for market in markets:
        pair = market["market_pair"]
        gem_id = next((key for key in pair if key.rsplit("/", 1)[-1] == gem), None)
        if gem_id is None or len(pair) != 2:
            continue
        currency = next(key for key in pair if key != gem_id)
        if not currency.startswith("Metadata/Items/Currency/"):
            continue
        volume = market["volume_traded"]
        units, paid = volume[gem_id], volume[currency]
        if units > 0 and paid > 0:
            code = currency.rsplit("/", 1)[-1]
            candidates.append((code == "CurrencyAddModToRare", units, code, paid))
    if candidates:
        _, units, code, paid = max(candidates)
        return {"amount": paid / units, "currency": CURRENCY_NAMES.get(code, code),
                "itemVolume": units, "currencyVolume": paid}


def main():
    hour = (int(time.time()) // 3600 - 1) * 3600
    end = datetime.fromtimestamp(hour + 3600, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    url = f"https://web.poecdn.com/api/currency-exchange/poe2/{hour}"
    data = json.loads(WATCHLIST.read_text(encoding="utf-8"))
    pending = [item for item in data["items"] if item.get("exchangeItem")
               and item.get("lastCheck", {}).get("at", "") < end]
    if not pending:
        return
    with urlopen(Request(url, headers={"User-Agent": "poe2-1-0-guide-ja price watch"}), timeout=30) as response:
        result = json.load(response)
    if result["next_change_id"] != hour + 3600:
        raise ValueError("Exchange hour not yet confirmed")
    markets = [m for m in result["markets"] if m["league"] == data["league"]]
    if not markets:
        raise ValueError("No aggregate available for the selected league")
    for item in pending:
        quote = exchange_quote(markets, item["exchangeItem"])
        if quote and not any(p["observedAt"] == end for p in item["observations"]):
            item["observations"].append({"observedAt": end, **quote, "sourceUrl": url})
        item["exchangeUrl"] = url
        item["lastCheck"] = {"at": end, "status": "priced" if quote else "no_trades"}
    temp = WATCHLIST.with_suffix(".json.tmp")
    temp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temp.replace(WATCHLIST)


if __name__ == "__main__":
    main()
