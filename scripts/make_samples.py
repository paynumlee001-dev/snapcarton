#!/usr/bin/env python3
"""Renders the three built-in sample photos and the demo data they map to.

Both the PNGs in public/samples/ and src/data/demoSamples.ts are produced here,
so a sample photo and its "recorded Grok Vision result" can never drift apart.
Run with:  npm run samples   (downloads fonts on first use)
"""

from __future__ import annotations

import json
import math
import urllib.request
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONT_DIR = Path(__file__).resolve().parent / "fonts"
OUT_DIR = ROOT / "public" / "samples"
DATA_FILE = ROOT / "src" / "data" / "demoSamples.ts"

FONT_URLS = {
    "NotoSansKR.ttf": "https://raw.githubusercontent.com/google/fonts/main/ofl/notosanskr/NotoSansKR%5Bwght%5D.ttf",
    "Inter.ttf": "https://raw.githubusercontent.com/google/fonts/main/ofl/inter/Inter%5Bopsz,wght%5D.ttf",
    "JetBrainsMono.ttf": "https://raw.githubusercontent.com/google/fonts/main/ofl/jetbrainsmono/JetBrainsMono%5Bwght%5D.ttf",
}

INK = (23, 26, 21)
MUTED = (110, 118, 106)
LINE = (214, 210, 198)
GREEN = (20, 83, 45)
RED = (200, 38, 30)
CREAM = (251, 247, 236)


@dataclass
class Item:
    name: str
    qty: float
    unit: str | None
    list_price: float
    discount_percent: float
    price: float


@dataclass
class Sample:
    id: str
    image: str
    currency: str
    store: str
    date: str
    items: list[Item] = field(default_factory=list)


def ensure_fonts() -> None:
    FONT_DIR.mkdir(parents=True, exist_ok=True)
    for name, url in FONT_URLS.items():
        target = FONT_DIR / name
        if target.exists() and target.stat().st_size > 10_000:
            continue
        print(f"downloading {name}…")
        urllib.request.urlretrieve(url, target)


@lru_cache(maxsize=128)
def font(kind: str, size: int, weight: int = 400, opsz: int = 16) -> ImageFont.FreeTypeFont:
    path = FONT_DIR / {"kr": "NotoSansKR.ttf", "sans": "Inter.ttf", "mono": "JetBrainsMono.ttf"}[kind]
    face = ImageFont.truetype(str(path), size)
    try:
        if kind == "sans":
            face.set_variation_by_axes([opsz, weight])
        else:
            face.set_variation_by_axes([weight])
    except Exception:  # static font fallback
        pass
    return face


def text(draw: ImageDraw.ImageDraw, xy, s: str, f: ImageFont.FreeTypeFont, fill=INK, anchor="la"):
    draw.text(xy, s, font=f, fill=fill, anchor=anchor)


def money(value: float, currency: str) -> str:
    if currency == "KRW":
        return f"{int(round(value)):,}"
    return f"{value:,.2f}"


def strike(draw: ImageDraw.ImageDraw, xy, s: str, f: ImageFont.FreeTypeFont, fill=MUTED):
    draw.text(xy, s, font=f, fill=fill, anchor="la")
    width = draw.textlength(s, font=f)
    height = f.size
    y = xy[1] + height * 0.62
    draw.line([(xy[0], y), (xy[0] + width, y)], fill=fill, width=max(1, round(f.size * 0.06)))


def add_shadow(canvas: Image.Image, mask: Image.Image, pos, blur=16, alpha=80) -> None:
    shadow = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    tinted = Image.new("RGBA", mask.size, (10, 14, 10, alpha))
    shadow.paste(tinted, pos, mask)
    shadow = shadow.filter(ImageFilter.GaussianBlur(blur))
    canvas.alpha_composite(shadow)


# --------------------------------------------------------------------------- receipt


def render_receipt(sample: Sample) -> Image.Image:
    width = 900
    margin_x = 74
    paper_w = width - margin_x * 2
    row_h = 40
    items_block = sum(1 + (1 if it.discount_percent > 0 else 0) for it in sample.items)
    height = 250 + items_block * row_h + 320

    canvas = Image.new("RGBA", (width, height), (232, 228, 214, 255))

    paper = Image.new("RGBA", (paper_w, height - 120), (253, 252, 247, 255))
    mask = Image.new("L", paper.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, paper_w - 1, height - 121], radius=6, fill=255)
    add_shadow(canvas, mask, (margin_x, 50), blur=16, alpha=70)
    canvas.alpha_composite(paper, (margin_x, 42))

    draw = ImageDraw.Draw(canvas)
    left = margin_x + 40
    right = margin_x + paper_w - 40
    y = 84

    text(draw, (left, y), sample.store.upper(), font("mono", 34, 700), INK)
    y += 46
    text(draw, (left, y), "128 Orchard Ave · Greenfield, CA 93927", font("mono", 17), MUTED)
    y += 24
    text(draw, (left, y), "(831) 555-0142", font("mono", 17), MUTED)
    y += 34
    draw.line([(left, y), (right, y)], fill=LINE, width=2)
    y += 26
    text(draw, (left, y), "12/04/2026  6:42 PM", font("mono", 18), INK)
    text(draw, (right, y), "REG 4  #2210", font("mono", 18), MUTED, anchor="ra")
    y += 30
    text(draw, (left, y), "CASHIER 07 · M. ORTEGA", font("mono", 17), MUTED)
    y += 30
    draw.line([(left, y), (right, y)], fill=LINE, width=1)
    y += 18

    for item in sample.items:
        label = item.name.upper()
        if item.qty > 1:
            label = f"{label}  {int(item.qty)} @ {money(item.price, sample.currency)}"
        text(draw, (left, y), label, font("mono", 21, 400), INK)
        text(draw, (right, y), money(item.price * item.qty, sample.currency), font("mono", 21, 400), INK, anchor="ra")
        y += row_h - 6
        if item.discount_percent > 0:
            saved = (item.list_price - item.price) * item.qty
            tag_name = "MEMBER" if item.discount_percent in (20, 15, 10) else "MANAGER"
            text(
                draw,
                (left + 14, y),
                f"{tag_name} {int(item.discount_percent)}% OFF",
                font("mono", 17, 400),
                MUTED,
            )
            text(draw, (right, y), f"-{money(saved, sample.currency)}", font("mono", 17, 400), MUTED, anchor="ra")
            y += 30

    y += 6
    draw.line([(left, y), (right, y)], fill=LINE, width=1)
    y += 20
    subtotal = sum(it.price * it.qty for it in sample.items)
    tax = round(subtotal * 0.0825, 2)
    total = round(subtotal + tax, 2)
    saved = sum((it.list_price - it.price) * it.qty for it in sample.items)

    for label, value, bold in [
        ("SUBTOTAL", subtotal, False),
        ("TAX 8.25%", tax, False),
        ("TOTAL", total, True),
    ]:
        f = font("mono", 26 if bold else 20, 700 if bold else 400)
        text(draw, (left, y), label, f, INK)
        text(draw, (right, y), money(value, sample.currency), f, INK, anchor="ra")
        y += 34 if bold else 28

    y += 6
    text(draw, (left, y), "VISA **** 4417", font("mono", 19), INK)
    text(draw, (right, y), money(total, sample.currency), font("mono", 19), INK, anchor="ra")
    y += 34
    draw.line([(left, y), (right, y)], fill=LINE, width=1)
    y += 24
    text(draw, (left, y), "ITEMS SOLD 8 · THANK YOU!", font("mono", 18), MUTED)
    y += 26
    text(draw, (left, y), f"YOU SAVED {money(saved, sample.currency)} TODAY", font("mono", 18, 700), GREEN)

    # ragged bottom edge, like cut receipt paper
    cut = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    cd = ImageDraw.Draw(cut)
    base_y = 42 + paper.size[1]
    points = [(margin_x, base_y)]
    step = 12
    for i in range(0, paper_w, step):
        points.append((margin_x + i, base_y + (7 if (i // step) % 2 == 0 else 0)))
    points.append((margin_x + paper_w, base_y))
    points.append((margin_x, base_y))
    cd.polygon(points, fill=(253, 252, 247, 255))
    canvas.alpha_composite(cut)

    return canvas.convert("RGB")


# --------------------------------------------------------------------------- korean tags


def render_tags(sample: Sample) -> Image.Image:
    width = 900
    top, card_h, gap = 118, 352, 44
    height = top + len(sample.items) * (card_h + gap) + 76
    canvas = Image.new("RGBA", (width, height), (235, 238, 229, 255))
    draw_bg = ImageDraw.Draw(canvas)
    for x in range(0, width, 30):
        draw_bg.line([(x, 0), (x - 120, height)], fill=(230, 234, 224, 255), width=1)
    text(draw_bg, (width // 2, 48), "GS마트 역삼점 · 오늘의 특가", font("kr", 30, 700), (90, 100, 86), anchor="ma")

    for index, item in enumerate(sample.items):
        angle = [-1.4, 0.9, -0.7][index % 3]
        card_w = 700
        card = Image.new("RGBA", (card_w, card_h), (255, 255, 255, 255))
        cd = ImageDraw.Draw(card)
        cd.rounded_rectangle([1, 1, card_w - 2, card_h - 2], radius=18, fill=(255, 255, 255, 255), outline=(28, 30, 26, 255), width=3)

        cd.rounded_rectangle([1, 1, card_w - 2, 62], radius=18, fill=INK)
        cd.rectangle([1, 40, card_w - 2, 62], fill=INK)
        text(cd, (28, 20), "오늘의 특가", font("kr", 26, 700), (255, 255, 255))
        text(cd, (card_w - 26, 20), "행사기간 12.04 ~ 12.10", font("kr", 18, 500), (222, 226, 214), anchor="ra")

        text(cd, (30, 78), item.name, font("kr", 37, 800), INK)
        if item.unit:
            text(cd, (30, 128), item.unit, font("kr", 22, 500), MUTED)

        # regular price, struck through
        reg = f"정상가 {money(item.list_price, sample.currency)}원"
        strike(cd, (30, 164), reg, font("kr", 25, 500), (140, 146, 132))

        price_y = 202
        price_text = money(item.price, sample.currency)
        price_w = cd.textlength(price_text, font=font("kr", 68, 900))
        text(cd, (30, price_y), price_text, font("kr", 68, 900), INK)
        text(cd, (30 + price_w + 8, price_y + 36), "원", font("kr", 28, 700), INK)

        # discount badge
        cx, cy, r = card_w - 108, 176, 58
        cd.ellipse([cx - r, cy - r, cx + r, cy + r], fill=RED)
        text(cd, (cx, cy - 12), f"{int(item.discount_percent)}%", font("kr", 40, 900), (255, 255, 255), anchor="mm")
        text(cd, (cx, cy + 26), "할인", font("kr", 20, 700), (255, 232, 228), anchor="mm")

        # barcode
        bx = 30
        for i in range(46):
            bar_w = 2 if i % 3 else 4
            if i % 5 == 0:
                bx += 5
            cd.rectangle([bx, card_h - 48, bx + bar_w, card_h - 18], fill=INK)
            bx += bar_w + 4
        text(cd, (card_w - 26, card_h - 42), f"88012345{index + 1}", font("kr", 16, 500), MUTED, anchor="ra")

        rotated = card.rotate(angle, expand=True, resample=Image.BICUBIC)
        mask = rotated.split()[3]
        x = (width - rotated.size[0]) // 2
        y = top + index * (card_h + gap)
        add_shadow(canvas, mask, (x + 4, y + 12), blur=14, alpha=90)
        canvas.alpha_composite(rotated, (x, y))

    text(draw_bg, (width // 2, height - 48), "찍어서 장바구니에 담아 보세요", font("kr", 21, 500), (116, 124, 110), anchor="ma")
    return canvas.convert("RGB")


# --------------------------------------------------------------------------- flyer


def render_flyer(sample: Sample) -> Image.Image:
    width, height = 900, 1076
    canvas = Image.new("RGBA", (width, height), CREAM + (255,))
    draw = ImageDraw.Draw(canvas)

    draw.rectangle([0, 0, width, 176], fill=GREEN)
    text(draw, (54, 40), "WEEKLY SPECIALS", font("sans", 58, 800), (255, 255, 255))
    text(draw, (56, 112), "Dec 4 – Dec 10 · Greenfield Market", font("sans", 24, 500), (206, 226, 210))
    draw.rounded_rectangle([width - 210, 52, width - 54, 124], radius=36, fill=(250, 214, 122))
    text(draw, (width - 132, 88), "SAVE 30%", font("sans", 24, 800), (58, 44, 10), anchor="mm")

    card_w, card_h = 372, 344
    gap = 24
    start_x = 54
    start_y = 216

    for index, item in enumerate(sample.items):
        col = index % 2
        row = index // 2
        x = start_x + col * (card_w + gap)
        y = start_y + row * (card_h + gap)
        draw.rounded_rectangle([x, y, x + card_w, y + card_h], radius=18, fill=(255, 255, 255), outline=(226, 220, 202), width=2)

        if item.unit:
            text(draw, (x + 26, y + 26), item.unit.upper(), font("sans", 16, 700), MUTED)
        name = item.name
        f_name = font("sans", 30, 750)
        words = name.split()
        lines, current = [], ""
        for word in words:
            candidate = f"{current} {word}".strip()
            if draw.textlength(candidate, font=f_name) > card_w - 52 and current:
                lines.append(current)
                current = word
            else:
                current = candidate
        lines.append(current)
        for i, line in enumerate(lines[:2]):
            text(draw, (x + 26, y + 52 + i * 36), line, f_name, INK)

        offset = 52 + len(lines[:2]) * 36 + 12
        was = f"was ${money(item.list_price, sample.currency)}"
        strike(draw, (x + 26, y + offset), was, font("sans", 20, 500), (146, 140, 122))

        now_f = font("sans", 58, 850)
        now = f"${money(item.price, sample.currency)}"
        text(draw, (x + 24, y + offset + 32), now, now_f, (176, 32, 24))

        saved = (item.list_price - item.price) * item.qty
        text(
            draw,
            (x + 26, y + offset + 112),
            f"save ${money(saved, sample.currency)}",
            font("sans", 19, 700),
            (146, 104, 20),
        )

        badge_text = f"{int(item.discount_percent)}% OFF"
        bw = draw.textlength(badge_text, font=font("sans", 18, 800)) + 30
        draw.rounded_rectangle(
            [x + card_w - bw - 22, y + card_h - 54, x + card_w - 22, y + card_h - 18],
            radius=18,
            fill=(253, 236, 231),
        )
        text(draw, (x + card_w - bw / 2 - 22, y + card_h - 36), badge_text, font("sans", 18, 800), (176, 32, 24), anchor="mm")

    text(draw, (54, height - 62), "Prices valid while supplies last. Member card not required.", font("sans", 18, 500), MUTED)
    text(draw, (width - 54, height - 62), "greenfield.market", font("sans", 18, 700), GREEN, anchor="ra")

    # very light photo grain so it does not look like a vector export
    noise = Image.effect_noise((width, height), 10).convert("L")
    grain = Image.merge("RGBA", [noise, noise, noise, Image.new("L", (width, height), 10)])
    canvas.alpha_composite(grain)
    return canvas.convert("RGB")


# --------------------------------------------------------------------------- data


def build_samples() -> list[Sample]:
    usd = "USD"
    krw = "KRW"
    return [
        Sample(
            id="receipt",
            image="/samples/receipt-us.png",
            currency=usd,
            store="Greenfield Market",
            date="2026-12-04",
            items=[
                Item("Organic Bananas", 1, "1 lb", 1.99, 0, 1.99),
                Item("2% Milk", 1, "1 gal", 4.49, 0, 4.49),
                Item("Sourdough Bread", 1, "24 oz", 5.99, 20, 4.79),
                Item("Free-Range Eggs", 1, "12 ct", 6.49, 0, 6.49),
                Item("Rotisserie Chicken", 1, "each", 8.99, 25, 6.74),
                Item("Baby Spinach", 1, "5 oz", 3.99, 0, 3.99),
                Item("Greek Yogurt 4-pack", 1, "4 × 5.3 oz", 5.49, 15, 4.67),
                Item("Cold Brew Coffee", 2, "32 oz", 4.29, 0, 4.29),
            ],
        ),
        Sample(
            id="tags",
            image="/samples/tags-kr.png",
            currency=krw,
            store="GS마트 역삼점",
            date="2026-12-05",
            items=[
                Item("한우 등심", 1, "100 g", 9800, 30, 6860),
                Item("제주 삼겹살", 1, "100 g", 2980, 40, 1788),
                Item("국산 딸기", 1, "1팩", 12900, 25, 9675),
            ],
        ),
        Sample(
            id="flyer",
            image="/samples/flyer-us.png",
            currency=usd,
            store="Greenfield Market",
            date="2026-12-05",
            items=[
                Item("Atlantic Salmon Fillet", 1, "1 lb", 14.99, 33, 9.99),
                Item("Hass Avocados", 1, "4 ct", 6.99, 29, 4.99),
                Item("Sparkling Water", 1, "8 × 12 oz", 7.49, 27, 5.49),
                Item("Dark Chocolate 70%", 1, "3.5 oz", 3.99, 13, 3.49),
            ],
        ),
    ]


def write_typescript(samples: list[Sample]) -> None:
    payload = []
    for sample in samples:
        payload.append(
            {
                "id": sample.id,
                "image": sample.image,
                "currency": sample.currency,
                "store": sample.store,
                "date": sample.date,
                "items": [
                    {
                        "name": item.name,
                        "qty": item.qty,
                        "unit": item.unit,
                        "listPrice": item.list_price,
                        "discountPercent": item.discount_percent,
                        "price": item.price,
                    }
                    for item in sample.items
                ],
            }
        )

    body = json.dumps(payload, ensure_ascii=False, indent=2)
    DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
    DATA_FILE.write_text(
        "/* Generated by scripts/make_samples.py — run `npm run samples` instead of editing. */\n"
        "import type { Currency, ScanItem } from '../lib/parse'\n\n"
        "export interface DemoSample {\n"
        "  id: 'receipt' | 'tags' | 'flyer'\n"
        "  image: string\n"
        "  currency: Currency\n"
        "  store: string\n"
        "  date: string\n"
        "  items: ScanItem[]\n"
        "}\n\n"
        f"export const DEMO_SAMPLES: DemoSample[] = {body}\n",
        encoding="utf-8",
    )


def main() -> None:
    ensure_fonts()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    samples = build_samples()

    for sample in samples:
        if sample.id == "receipt":
            image = render_receipt(sample)
        elif sample.id == "tags":
            image = render_tags(sample)
        else:
            image = render_flyer(sample)
        target = OUT_DIR / Path(sample.image).name
        image.save(target, "PNG", optimize=True)
        print(f"wrote {target.relative_to(ROOT)} ({image.size[0]}×{image.size[1]}, {target.stat().st_size // 1024} KB)")

    write_typescript(samples)
    print(f"wrote {DATA_FILE.relative_to(ROOT)}")

    for sample in samples:
        paid = sum(item.price * item.qty for item in sample.items)
        regular = sum(item.list_price * item.qty for item in sample.items)
        print(f"  {sample.id}: {len(sample.items)} items, paid {paid:,.2f}, regular {regular:,.2f}, saved {regular - paid:,.2f}")


if __name__ == "__main__":
    main()
