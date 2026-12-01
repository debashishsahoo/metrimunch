"""What each section of the GYG guide describes.

The guide repeats one pattern for build-your-own items: a row per filling
("Mild Grilled Chicken", ...), then change rows ("For spicy add",
"Swap White Rice for Brown Rice"). Mini sizes have their own sections.
Extras tables list the add-ons for a group of items. Everything else is a
simple item per row.

Sections not listed here are reported as review issues instead of being
guessed at, so a new menu section is noticed rather than silently dropped.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class FillingItem:
    """A build-your-own item: one row per filling."""

    slug: str
    name: str
    category: tuple[str, str]
    size: str = "Regular"


@dataclass(frozen=True)
class SimpleItems:
    """Each row is its own item. "Small/Medium/Large X" rows become sizes of one item."""

    category: tuple[str, str]
    name_prefix: str = ""


@dataclass(frozen=True)
class Extras:
    """Add-ons that apply to the named items at one size."""

    item_slugs: tuple[str, ...]
    size: str


BURRITOS = ("burritos", "Burritos")
BOWLS = ("bowls", "Bowls and salads")
NACHOS = ("nachos", "Nachos and fries")
TACOS = ("tacos", "Tacos")
QUESADILLAS = ("quesadillas", "Quesadillas and enchiladas")
KIDS = ("little-gs", "Little G's")
BREKKIE = ("brekkie", "Brekkie")
SIDES = ("sides", "Sides")
SAUCES = ("sauces", "Sauces and dips")
DESSERTS = ("desserts", "Desserts")
CHICKEN = ("crispy-chicken", "Crispy chicken")

SECTIONS: dict[str, FillingItem | SimpleItems | Extras] = {
    "BURRITO": FillingItem("burrito", "Burrito", BURRITOS),
    "MINI BURRITO": FillingItem("burrito", "Burrito", BURRITOS, "Mini"),
    "BOWL": FillingItem("bowl", "Burrito Bowl", BOWLS),
    "MINI BOWL": FillingItem("bowl", "Burrito Bowl", BOWLS, "Mini"),
    "CAESAR BURRITO": FillingItem("caesar-burrito", "Caesar Burrito", BURRITOS),
    "MINI CAESAR BURRITO": FillingItem("caesar-burrito", "Caesar Burrito", BURRITOS, "Mini"),
    "CALI BURRITO": FillingItem("cali-burrito", "Cali Burrito", BURRITOS),
    "MINI CALI BURRITO": FillingItem("cali-burrito", "Cali Burrito", BURRITOS, "Mini"),
    "CAESAR CALI BURRITO": FillingItem("caesar-cali-burrito", "Caesar Cali Burrito", BURRITOS),
    "MINI CAESAR CALI BURRITO": FillingItem(
        "caesar-cali-burrito", "Caesar Cali Burrito", BURRITOS, "Mini"
    ),
    "MINI CRISPY CHICKEN TENDER CALI BURRITO": FillingItem(
        "crispy-chicken-tender-cali-burrito", "Crispy Chicken Tender Cali Burrito", BURRITOS, "Mini"
    ),
    "ENCHILADA WITH CHEESE & QUESO": FillingItem(
        "enchilada", "Enchilada with Cheese and Queso", QUESADILLAS
    ),
    "MINI ENCHILADA WITH CHEESE & QUESO": FillingItem(
        "enchilada", "Enchilada with Cheese and Queso", QUESADILLAS, "Mini"
    ),
    "NACHOS": FillingItem("nachos", "Nachos", NACHOS),
    "MINI NACHOS": FillingItem("nachos", "Nachos", NACHOS, "Mini"),
    "NACHO FRIES": FillingItem("nacho-fries", "Nacho Fries", NACHOS),
    "MINI NACHO FRIES": FillingItem("nacho-fries", "Nacho Fries", NACHOS, "Mini"),
    "QUESADILLA": FillingItem("quesadilla", "Quesadilla", QUESADILLAS),
    "QUESADILLA PLUS": FillingItem("quesadilla-plus", "Quesadilla Plus", QUESADILLAS),
    "CAESAR SALAD": FillingItem("caesar-salad", "Caesar Salad", BOWLS),
    "MINI CAESAR SALAD": FillingItem("caesar-salad", "Caesar Salad", BOWLS, "Mini"),
    "SOFT FLOUR TACOS (1 TACO)": FillingItem("soft-taco", "Soft Flour Taco", TACOS, "1 taco"),
    "HARD TACOS (1 TACO)": FillingItem("hard-taco", "Hard Taco", TACOS, "1 taco"),
    # These two publish whole items rather than fillings plus changes.
    "$3 TACO": SimpleItems(TACOS, "$3 Taco, "),
    "CRISPY CHICKEN TENDER TACO (1 TACO)": SimpleItems(TACOS),
    "LITTLE G'S BURRITO": FillingItem("little-gs-burrito", "Little G's Burrito", KIDS),
    "LITTLE G'S BOWL": FillingItem("little-gs-bowl", "Little G's Bowl", KIDS),
    "LITTLE G'S NACHOS": FillingItem("little-gs-nachos", "Little G's Nachos", KIDS),
    "BREKKIE BURRITO": FillingItem("brekkie-burrito", "Brekkie Burrito", BREKKIE),
    "BIG BREKKIE BURRITO": FillingItem("big-brekkie-burrito", "Big Brekkie Burrito", BREKKIE),
    "BREKKIE BOWL": FillingItem("brekkie-bowl", "Brekkie Bowl", BREKKIE),
    "BREKKIE QUESADILLA": FillingItem("brekkie-quesadilla", "Brekkie Quesadilla", BREKKIE),
    "BREKKIE QUESADILLA PLUS": FillingItem(
        "brekkie-quesadilla-plus", "Brekkie Quesadilla Plus", BREKKIE
    ),
    "BREKKIE TACO": FillingItem("brekkie-taco", "Brekkie Taco", BREKKIE, "1 taco"),
    "EXTRAS - REG BURRITOS, BOWLS & SALADS": Extras(
        (
            "burrito",
            "bowl",
            "caesar-burrito",
            "cali-burrito",
            "caesar-cali-burrito",
            "caesar-salad",
        ),
        "Regular",
    ),
    "EXTRAS - MINIS": Extras(
        (
            "burrito",
            "bowl",
            "caesar-burrito",
            "cali-burrito",
            "caesar-cali-burrito",
            "caesar-salad",
        ),
        "Mini",
    ),
    "EXTRAS - BREKKIE": Extras(
        (
            "brekkie-burrito",
            "big-brekkie-burrito",
            "brekkie-bowl",
            "brekkie-quesadilla",
            "brekkie-quesadilla-plus",
            "brekkie-taco",
        ),
        "Regular",
    ),
    "FRIES": SimpleItems(SIDES, "Fries, "),
    "QUESO FRIES": SimpleItems(SIDES, "Queso Fries, "),
    "SIDES": SimpleItems(SIDES),
    "LITTLE G'S SIDES": SimpleItems(KIDS, "Little G's "),
    "CORN CHIPS WITH SALSA, QUESO OR GUACAMOLE": SimpleItems(SIDES),
    "DIPPING SAUCES": SimpleItems(SAUCES),
    "CRISPY CHICKEN TENDERS": SimpleItems(CHICKEN, "Crispy Chicken Tenders, "),
    "DESSERTS": SimpleItems(DESSERTS),
    "CHURROS": SimpleItems(BREKKIE, "Churros, "),
    "TOAST (1 SLICE)": SimpleItems(BREKKIE, "Toast, "),
}
