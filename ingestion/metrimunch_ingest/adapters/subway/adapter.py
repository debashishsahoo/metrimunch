"""Subway Australia: builds menu items and their options from the nutrition guide.

Subway publishes every signature item as built, and every part separately
(breads, wraps, proteins, cheeses, salad, sauces) at the amount used on a
6-inch sub, regular wrap or regular salad. So for those sizes a change is
exact: add a part's published values, take them away, or swap one bread for
another (the difference between two published breads).

That only holds if a recipe really is the sum of its parts. Each one is
checked: the parts read from its recipe must add up to Subway's own figure
for the item (within 3% of energy). If they don't, the item keeps its
published figures but offers no changes, and the mismatch is raised for review.
"""

from __future__ import annotations

import re
from datetime import date, datetime
from pathlib import Path

from metrimunch_ingest.adapters.base import MenuReadResult, NotThisSourceError, sha256_of
from metrimunch_ingest.adapters.subway.tables import Row, read_rows, recipe_items
from metrimunch_ingest.extract.pdf_lines import read_lines
from metrimunch_ingest.models import (
    Component,
    ComponentClass,
    Configuration,
    DocumentInfo,
    MenuDocument,
    MenuItem,
    Nutrients,
    NutritionFact,
    Option,
    OptionGroup,
    Variant,
)
from metrimunch_ingest.slugs import slugify
from metrimunch_ingest.sources import SUBWAY_NUTRITION, SourceDefinition
from metrimunch_ingest.validate.nutrition_rules import Issue

ENERGY_TOLERANCE = 0.03

# The protein in each signature, by the name printed for it. Recipes often
# leave the protein out of the bracketed list ("Chicken Classic"), so it's
# named here rather than guessed.
PROTEINS: dict[str, tuple[str, ...]] = {
    "bbq southern-style chicken": ("Southern Style Chicken Bites",),
    "bbq southern style chicken": ("Southern Style Chicken Bites",),
    "chicken & bacon ranch": ("Chicken Strips", "Bacon, Smoky"),
    "chicken classic": ("Chicken Classic",),
    "chicken schnitzel": ("Chicken Schnitzel",),
    "chicken strips": ("Chicken Strips",),
    "chipotle steak melt": ("Steak, Diced",),
    "honey mustard leg ham": ("Leg Ham",),
    "italian b.m.t.®": ("Italian B.M.T. ® Meats (salami, pepperoni, leg ham)",),
    "italian meatball": ("Meatball (beef) with Marinara Sauce",),
    "philly-style three-cheese steak": ("Steak, Diced",),
    "pizza melt": ("Pizza Melt Meats (salami, pepperoni)",),
    "rotisserie-style chicken": ("Rotisserie-Style Chicken",),
    "seafood sensation (i)": ("Seafood Sensation (with Mayonnaise) (I)",),
    "smashed falafel": ("Smashed Falafel",),
    "sweet onion chicken teriyaki": ("Chicken Teriyaki",),
    "tuna mayo (i)": ("Tuna & Mayo (with Mayonnaise) (I)",),
    "turkey on rye": ("Turkey, Sliced",),
    "turkey": ("Turkey, Sliced",),
    "veggie delite® with avo": (),
    "veggie patty": ("Veggie Patty",),
}

# Recipe wording -> the part's name in the guide's part tables.
CHEESES = {
    "natural cheddar cheese": "Natural Cheddar Cheese (slices)",
    "cheddar cheese": "Natural Cheddar Cheese (slices)",
    "old english-style processed cheese": "Old English-Style Processed Cheese (slices)",
    "old english-style cheese": "Old English-Style Processed Cheese (slices)",
    "mozzarella cheese": "Mozzarella Cheese (shredded)",
}
SAUCES = {
    "mayonnaise": "Mayonnaise",
    "garlic aioli": "Garlic Aioli",
    "smoky bbq sauce": "Smoky BBQ Sauce",
    "chipotle southwest sauce": "Chipotle Southwest Sauce",
    "chipotle southewest sauce": "Chipotle Southwest Sauce",  # as misprinted in the guide
    "honey mustard": "Honey Mustard",
    "ranch dressing": "Ranch Dressing",
    "sweet onion sauce": "Sweet Onion Sauce",
    "sweet chilli sauce": "Sweet Chilli Sauce",
    "sweet chilli": "Sweet Chilli Sauce",
    "marinara sauce": "Marinara Sauce",
    "tomato sauce": "Tomato Sauce",
    "mexican salsa": "Mexican Salsa",
    "spicy mayonnaise": "Spicy Mayonnaise",
    "habanero hot sauce": "Habanero Hot Sauce",
    "thousand island dressing": "Thousand Island Dressing",
}
VEGETABLES = {
    "lettuce": "Lettuce",
    "spinach": "Spinach",
    "tomato": "Tomato (3 wheels)",
    "cucumber": "Cucumber (3 slices)",
    "onion": "Onion",
    "carrot": "Carrot",
    "capsicum": "Capsicum (3 strips)",
    "olive": "Olive (3 rings)",
    "pickle": "Pickle (3 wheels)",
    "jalapeno pepper": "Jalapeno Pepper (3 rings)",
    "avocado": "Avocado",
    "beetroot": "Beetroot (Selected Locations Only)",
    "pineapple": "Pineapple (Selected Locations Only)",
}
# Meats the ordering app lets you add to any sub, wrap or salad.
ADD_MEATS = ("Bacon, Smoky", "Pepperoni")
BREADS = {
    "wheat bread": "Subway 6-Inch® Wheat Bread",
    "white bread": "Subway 6-Inch® White Bread",
    "malted rye bread": "Subway 6-Inch® Malted Rye Bread",
    "italian herbs & cheese bread": "Subway 6-Inch® Italian Herbs & Cheese Bread",
}
WRAPS = {
    "regular flour wrap": "Wrap, Flour (regular)",
    "multigrain wrap": "Wrap, Multigrain Flour",
    "gluten free wrap": "Wrap, Gluten Free *",
}
# Parts of a protein's own description, already counted with the protein.
PROTEIN_WORDS = {
    "chicken strips",
    "bacon",
    "southern-style chicken bites",
    "sourthern-style chicken bites",
    "diced steak",
    "salami",
    "pepperoni",
    "leg ham",
    "beef meatballs in marinara sauce",
    "seafood in mayonnaise",
    "tuna in mayonnaise",
    "chicken strips in teriyaki glaze",
}
# The salad every Subway salad is built on, from the section heading.
SALAD_BASE = ("lettuce", "spinach", "tomato", "cucumber", "capsicum", "onion", "carrot", "olive")

FORMATS: dict[str, tuple[str, str, str]] = {
    # section: (item suffix, category slug, size label)
    "subs": ("Sub", "subs", "6-inch"),
    "wraps-regular": ("Wrap", "wraps", "Regular"),
    "wraps-large": ("Wrap", "wraps", "Large"),
    "salads-regular": ("Salad", "salads", "Regular"),
    "salads-large": ("Salad", "salads", "Large"),
    "mini-subs": ("Mini Sub", "mini-subs", "Mini"),
    "breakfast-subs": ("", "breakfast", "6-inch sub"),
    "breakfast-wraps": ("", "breakfast", "Wrap"),
    "sides": ("", "sides", "Regular"),
    "cookies": ("", "cookies", "Regular"),
    "smoothies": ("", "smoothies", "Regular"),
}
CATEGORY_NAMES = {
    "subs": "Subs",
    "wraps": "Wraps",
    "salads": "Salads",
    "mini-subs": "Mini subs",
    "breakfast": "Breakfast",
    "sides": "Sides and snacks",
    "cookies": "Cookies",
    "smoothies": "Smoothies",
}
# Only these sizes use the published part amounts, so only they can be changed.
CUSTOMISABLE = {"subs", "wraps-regular", "salads-regular"}
PART_SECTIONS = {
    "breads": "bread",
    "proteins": "protein",
    "cheeses": "cheese",
    "vegetables": "vegetable",
    "sauces": "sauce",
}
_NUTRIENT_KEYS = (
    "energy_kj",
    "energy_kcal",
    "protein_g",
    "fat_total_g",
    "fat_saturated_g",
    "carbohydrate_g",
    "sugars_g",
    "fibre_g",
    "sodium_mg",
)


def _key(name: str) -> str:
    return name.strip().lower()


def _display_name(name: str) -> str:
    """ "Tuna Mayo (I)" -> "Tuna Mayo"; the (I) marks imported seafood and goes in the description."""
    return re.sub(r"\s*\((I|A|M)\)\s*$", "", name).replace("®", "").replace("  ", " ").strip()


def _nutrients(row: Row, factor: float = 1) -> Nutrients:
    return Nutrients(**{key: row.values[key] * factor for key in _NUTRIENT_KEYS})


def _fact(row: Row, basis: str, status: str = "official") -> NutritionFact:
    return NutritionFact(
        basis=basis,  # type: ignore[arg-type]
        nutrients=_nutrients(row),
        serving_quantity=row.values["serving_g"] if basis == "per_serving" else None,
        serving_unit="g" if basis == "per_serving" else None,
        source_locator=row.locator,
        source_values={key: f"{row.values[key]:g}" for key in row.values},
        verification_status=status,  # type: ignore[arg-type]
    )


class Parts:
    """The guide's part tables (per serve), looked up by printed name."""

    def __init__(self, rows: list[Row]) -> None:
        self.rows = {
            _key(row.name): row
            for row in rows
            if row.basis == "per_serving" and row.section in PART_SECTIONS
        }

    def get(self, name: str) -> Row | None:
        return self.rows.get(_key(name))

    def component_by_slug(self, slug: str) -> Component:
        row = next(row for row in self.rows.values() if slugify(row.name) == slug)
        component_class: ComponentClass = PART_SECTIONS[row.section]  # type: ignore[assignment]
        return Component(slug=slug, name=_display_name(row.name), component_class=component_class)


class Recipe:
    """An item's parts, read from its recipe, or the first phrase that couldn't be read."""

    def __init__(self) -> None:
        self.base: str | None = None
        self.proteins: list[str] = []
        self.cheeses: list[str] = []
        self.vegetables: list[str] = []
        self.sauces: list[str] = []
        self.unread: str | None = None

    def all_parts(self) -> list[str]:
        base = [self.base] if self.base else []
        return [*base, *self.proteins, *self.cheeses, *self.vegetables, *self.sauces]


def read_recipe(row: Row) -> Recipe:
    recipe = Recipe()
    recipe.proteins = list(PROTEINS.get(_key(row.name), ()))
    if _key(row.name) not in PROTEINS:
        recipe.unread = f"no protein listed for {row.name}"
    if row.section.startswith("salads"):
        recipe.vegetables = [VEGETABLES[veg] for veg in SALAD_BASE]

    for part in recipe_items(row.description):
        phrases = [part]
        # "mayonnaise on wheat bread", "garlic aioli, toasted on white bread"
        if " on " in part:
            before, _, bread = part.partition(" on ")
            phrases = [before.removesuffix(" toasted").strip(), bread.strip()]
        for phrase in phrases:
            phrase = phrase.removeprefix("toasted").strip()
            if not phrase:
                continue
            if phrase in BREADS:
                recipe.base = BREADS[phrase]
            elif phrase in CHEESES:
                recipe.cheeses.append(CHEESES[phrase])
            elif phrase in SAUCES:
                recipe.sauces.append(SAUCES[phrase])
            elif phrase in VEGETABLES:
                if VEGETABLES[phrase] not in recipe.vegetables:
                    recipe.vegetables.append(VEGETABLES[phrase])
            elif phrase in PROTEIN_WORDS:
                continue
            elif all(word in VEGETABLES for word in phrase.split()):
                # A missing comma in the guide: "lettuce tomato".
                for word in phrase.split():
                    if VEGETABLES[word] not in recipe.vegetables:
                        recipe.vegetables.append(VEGETABLES[word])
            elif recipe.unread is None:
                recipe.unread = phrase
    if row.section == "wraps-regular":
        recipe.base = WRAPS["regular flour wrap"]
    # "Veggie Delite with Avo" names the avocado only in its title.
    if _key(row.name).endswith("with avo") and VEGETABLES["avocado"] not in recipe.vegetables:
        recipe.vegetables.append(VEGETABLES["avocado"])
    return recipe


def recipe_matches(row: Row, recipe: Recipe, parts: Parts) -> tuple[bool, float]:
    """Whether the recipe's parts add up to the item's published energy, and the sum they give."""
    rows = [parts.get(name) for name in recipe.all_parts()]
    if any(part is None for part in rows):
        return False, 0.0
    total = sum(part.values["energy_kj"] for part in rows if part is not None)
    published = row.values["energy_kj"]
    return abs(total - published) <= published * ENERGY_TOLERANCE, total


def _delta(part: Row, sign: int, status: str, derivation: dict[str, str] | None) -> NutritionFact:
    return NutritionFact(
        basis="delta",
        nutrients=_nutrients(part, sign),
        source_locator=part.locator,
        source_values={key: f"{part.values[key]:g}" for key in part.values},
        verification_status=status,  # type: ignore[arg-type]
        derivation=derivation,
    )


def _swap_delta(chosen: Row, default: Row) -> NutritionFact:
    nutrients = Nutrients(
        **{key: chosen.values[key] - default.values[key] for key in _NUTRIENT_KEYS}
    )
    return NutritionFact(
        basis="delta",
        nutrients=nutrients,
        source_locator=f"{chosen.locator} minus {default.locator}",
        verification_status="official_derived",
        derivation={"method": "difference between two published parts"},
    )


def build_groups(recipe: Recipe, section: str, parts: Parts) -> tuple[OptionGroup, ...]:
    groups: list[OptionGroup] = []

    bases = BREADS if section == "subs" else WRAPS if section == "wraps-regular" else {}
    if bases and recipe.base:
        default = parts.get(recipe.base)
        assert default is not None
        options = []
        for name in bases.values():
            row = parts.get(name)
            if row is None:
                continue
            is_default = name == recipe.base
            options.append(
                Option(
                    slug=slugify(_display_name(name)),
                    label=_display_name(name).replace("Subway 6-Inch ", ""),
                    action="select",
                    is_default=is_default,
                    component_slug=slugify(name),
                    delta=None if is_default else _swap_delta(row, default),
                )
            )
        groups.append(
            OptionGroup(
                slug="bread" if section == "subs" else "wrap",
                name="Bread" if section == "subs" else "Wrap",
                min_select=1,
                max_select=1,
                options=tuple(options),
            )
        )

    removal = {"method": "the published amount of this part, taken away"}
    if recipe.proteins:
        groups.append(
            OptionGroup(
                slug="extra-protein",
                name="Extra protein",
                min_select=0,
                max_select=None,
                options=tuple(
                    Option(
                        slug=f"extra-{slugify(name)}",
                        label=f"Extra {_display_name(name).split(' (')[0].lower()}",
                        action="add",
                        component_slug=slugify(name),
                        delta=_delta(row, 1, "official", None),
                    )
                    for name in recipe.proteins
                    if (row := parts.get(name)) is not None
                ),
            )
        )

    add_meats = [name for name in ADD_MEATS if name not in recipe.proteins and parts.get(name)]
    if add_meats:
        groups.append(
            OptionGroup(
                slug="add-meat",
                name="Add meat",
                min_select=0,
                max_select=None,
                options=tuple(
                    Option(
                        slug=f"add-{slugify(name)}",
                        label=_display_name(name).split(",")[0],
                        action="add",
                        component_slug=slugify(name),
                        delta=_delta(row, 1, "official", None),
                    )
                    for name in add_meats
                    if (row := parts.get(name)) is not None
                ),
            )
        )

    for slug, title, chosen, catalogue in (
        ("cheese", "Cheese", recipe.cheeses, sorted(set(CHEESES.values()))),
        ("salad", "Salad", recipe.vegetables, list(dict.fromkeys(VEGETABLES.values()))),
        ("sauces", "Sauces", recipe.sauces, list(dict.fromkeys(SAUCES.values()))),
    ):
        options = []
        for name in catalogue:
            row = parts.get(name)
            if row is None:
                continue
            short = _display_name(name).split(" (")[0]
            if name in chosen:
                options.append(
                    Option(
                        slug=f"no-{slugify(short)}",
                        label=f"No {short.lower()}",
                        action="remove",
                        component_slug=slugify(name),
                        delta=_delta(row, -1, "official_derived", removal),
                    )
                )
            else:
                options.append(
                    Option(
                        slug=f"add-{slugify(short)}",
                        label=short,
                        action="add",
                        component_slug=slugify(name),
                        delta=_delta(row, 1, "official", None),
                    )
                )
        groups.append(
            OptionGroup(
                slug=slug, name=title, min_select=0, max_select=None, options=tuple(options)
            )
        )
    return tuple(groups)


def _parse_date(text: str | None) -> date | None:
    if not text:
        return None
    try:
        return datetime.strptime(text, "%B %Y").date()
    except ValueError:
        return None


class SubwayNutritionAdapter:
    source: SourceDefinition = SUBWAY_NUTRITION

    def effective_date(self, pdf_path: Path) -> date | None:
        lines = read_lines(pdf_path, range(1, 2))
        if not any("AUSTRALIA NUTRITION INFORMATION" in line.text for line in lines):
            return None
        month = next(
            (
                line.text.strip()
                for line in lines
                if re.fullmatch(r"[A-Z][a-z]+ 20\d{2}", line.text.strip())
            ),
            None,
        )
        return _parse_date(month)

    def read(self, pdf_path: Path, url: str | None) -> MenuReadResult:
        rows, effective_text = read_rows(pdf_path)
        if not rows:
            raise NotThisSourceError(f"{pdf_path.name} has no Subway nutrition rows.")
        parts = Parts(rows)
        per_100 = {(row.section, _key(row.name)): row for row in rows if row.basis == "per_100g"}
        issues: list[Issue] = []
        components: dict[str, Component] = {}
        items: dict[str, MenuItem] = {}

        for row in (r for r in rows if r.basis == "per_serving" and r.section in FORMATS):
            suffix, category, size = FORMATS[row.section]
            name = f"{_display_name(row.name)} {suffix}".strip()
            item_slug = slugify(name)
            groups: tuple[OptionGroup, ...] = ()
            if row.section in CUSTOMISABLE:
                recipe = read_recipe(row)
                matches, total = recipe_matches(row, recipe, parts)
                if recipe.unread is None and matches:
                    groups = build_groups(recipe, row.section, parts)
                    used = {slugify(name) for name in recipe.all_parts()} | {
                        option.component_slug
                        for group in groups
                        for option in group.options
                        if option.component_slug
                    }
                    for slug in used:
                        components.setdefault(slug, parts.component_by_slug(slug))
                else:
                    issues.append(
                        Issue(
                            "recipe_unmatched",
                            "warning",
                            "This item's parts don't add up to its published figure, so it's offered as published, without changes."
                            if recipe.unread is None
                            else f"Couldn't read the recipe ({recipe.unread}), so it's offered as published, without changes.",
                            {
                                "at": row.locator,
                                "published_kj": f"{row.values['energy_kj']:g}",
                                "parts_kj": f"{total:g}",
                            },
                        )
                    )

            facts = [_fact(row, "per_serving")]
            hundred = per_100.get((row.section, _key(row.name)))
            if hundred is not None:
                facts.append(_fact(hundred, "per_100g"))
            default_option = next(
                (o.slug for g in groups if g.max_select == 1 for o in g.options if o.is_default),
                None,
            )
            variant = Variant(
                slug=slugify(size),
                size_label=size,
                is_default=False,
                groups=groups,
                configurations=(
                    Configuration(
                        label="As standard",
                        option_slugs=(default_option,) if default_option else (),
                        is_standard=True,
                        facts=tuple(facts),
                    ),
                ),
            )
            existing = items.get(item_slug)
            variants = (*existing.variants, variant) if existing else (variant,)
            description = re.sub(r"^\(|\)$", "", row.description.strip()) or None
            if row.name.rstrip().endswith("(I)"):
                description = (
                    f"{description}. Seafood is imported."
                    if description
                    else "Seafood is imported."
                )
            items[item_slug] = MenuItem(
                slug=item_slug,
                name=name,
                category_slug=category,
                category_name=CATEGORY_NAMES[category],
                description=existing.description if existing else description,
                variants=variants,
            )

        # The first size listed is the default (6-inch, regular).
        finished = tuple(
            item.model_copy(
                update={
                    "variants": tuple(
                        variant.model_copy(update={"is_default": index == 0})
                        for index, variant in enumerate(item.variants)
                    )
                }
            )
            for item in items.values()
        )

        effective = _parse_date(effective_text)
        assert self.source.vendor is not None
        document = MenuDocument(
            vendor_slug=self.source.vendor.slug,
            vendor_name=self.source.vendor.name,
            document=DocumentInfo(
                url=url,
                title=f"Subway Australia Nutrition Information, {effective_text}"
                if effective_text
                else "Subway Australia Nutrition Information",
                effective_date=effective,
                sha256=sha256_of(pdf_path),
                page_count=max((row.page for row in rows), default=None),
            ),
            components=tuple(sorted(components.values(), key=lambda c: c.slug)),
            items=finished,
        )
        return MenuReadResult(document=document, issues=issues)
