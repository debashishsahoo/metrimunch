"""Mad Mex: builds menu items from a snapshot of its Nutritional Calculator.

Mad Mex doesn't publish whole-item figures. Its calculator lists each menu
item's standard ingredients and every ingredient's per-serve values, and adds
up whatever you choose. We do the same sum, so every total here is "official,
derived": exact arithmetic on Mad Mex's own numbers.

Each item is its standard ingredients plus a filling (one published build per
filling; chicken is the standard). From there you can change the salsa, add
guacamole or extras, or leave ingredients off; each change is the ingredient's
published value, added or taken away.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import date
from pathlib import Path

from pydantic import ValidationError

from metrimunch_ingest.adapters.base import MenuReadResult, NotThisSourceError, sha256_of
from metrimunch_ingest.adapters.madmex.snapshot import CalculatorSnapshot, Ingredient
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
from metrimunch_ingest.sources import MAD_MEX_CALCULATOR, SourceDefinition
from metrimunch_ingest.validate.nutrition_rules import Issue

SMALL_SUFFIX = " (SML)"
# Standard ingredients the ordering app sells a second serve of.
EXTRA_SERVES = {"Cheese Shredded", "Black Beans", "Queso (Cheese)"}
DEFAULT_FILLING = "Chicken Chipotle"
SUMMED = "sum of the calculator's per-serve values for each ingredient"


@dataclass(frozen=True)
class Placement:
    item_slug: str
    item_name: str
    category: str
    size: str  # "regular" or "small"


# The calculator's product names -> our items and sizes.
PRODUCTS: dict[str, Placement] = {
    "BURRITO": Placement("burrito", "Burrito", "burritos", "regular"),
    "SMALL BURRITO": Placement("burrito", "Burrito", "burritos", "small"),
    "NAKED BURRITO": Placement("naked-burrito", "Naked Burrito", "burritos", "regular"),
    "SMALL NAKED BURRITO": Placement("naked-burrito", "Naked Burrito", "burritos", "small"),
    "BAJA BURRITO": Placement("baja-burrito", "Baja Burrito", "burritos", "regular"),
    "SMALL BAJA BURRITO": Placement("baja-burrito", "Baja Burrito", "burritos", "small"),
    "NACHOS": Placement("nachos", "Nachos", "nachos", "regular"),
    "SMALL NACHOS": Placement("nachos", "Nachos", "nachos", "small"),
    "NACHO FRIES": Placement("nacho-fries", "Nacho Fries", "nachos", "regular"),
    "SMALL NACHO FRIES": Placement("nacho-fries", "Nacho Fries", "nachos", "small"),
    "QUESADILLA": Placement("quesadilla", "Quesadilla", "quesadillas", "regular"),
    "GRANDE MELT": Placement("grande-melt", "Grande Melt", "quesadillas", "regular"),
    "CRISPY CORN TACOS": Placement("crispy-corn-tacos", "Crispy Corn Tacos", "tacos", "regular"),
    "SOFT TACOS": Placement("soft-tacos", "Soft Tacos", "tacos", "regular"),
}

# Sides and desserts sold on their own: calculator name -> our item and size.
SIDES: dict[str, Placement] = {
    "Baja Fries REG": Placement("baja-fries", "Baja Fries", "sides", "regular"),
    "Baja Fries SML": Placement("baja-fries", "Baja Fries", "sides", "small"),
    "Corn Chips": Placement("corn-chips", "Corn Chips", "sides", "regular"),
    "Corn Chips (SML)": Placement("corn-chips", "Corn Chips", "sides", "small"),
    "Churros (3)": Placement("churros", "Churros (3)", "sides", "regular"),
}
# Toppings offered on churros.
CHURRO_TOPPINGS = ("Chocolate Sauce", "Dulce de Leche")

CATEGORY_NAMES = {
    "burritos": "Burritos",
    "nachos": "Nachos",
    "quesadillas": "Quesadillas",
    "tacos": "Tacos",
    "sides": "Sides and desserts",
}
SIZE_LABELS = {"regular": "Regular", "small": "Small"}

# The part that holds the meal together; it can't be left off.
BASES = {
    "Tortilla",
    "Corn Chips",
    "Crispy Taco Shell",
    "Soft Flour Taco Tortilla",
    "Baja Fries REG",
    "Baja Fries SML",
    "80g Baja Fries serving",
    "60g Baja Fries serving",
}

CLASSES: dict[str, ComponentClass] = {
    "Brown Rice": "base",
    "Black Beans": "legume",
    "Cheese Shredded": "cheese",
    "Vegan Cheese": "cheese",
    "Queso (Cheese)": "cheese",
    "Sour Cream": "sauce",
    "Guacamole": "topping",
    "Lettuce": "vegetable",
    "Pico De Gallo": "vegetable",
    "Fajita Mix": "vegetable",
    "Jalapenos Sliced": "vegetable",
    "Veggie Veracruz": "vegetable",
}


def base_name(name: str) -> str:
    """ "Brown Rice (SML)" -> "Brown Rice"."""
    return name.removesuffix(SMALL_SUFFIX)


def display_name(name: str) -> str:
    return base_name(name).replace(" (Limited Time)", "")


def _component(ingredient: Ingredient) -> Component:
    name = base_name(ingredient.name)
    if ingredient.category == "fillings":
        component_class: ComponentClass = CLASSES.get(name, "protein")
    elif ingredient.category == "ingredients":
        component_class = CLASSES.get(name, "sauce")
    elif name in BASES:
        component_class = "bread" if "Tortilla" in name or "Shell" in name else "side"
    else:
        component_class = CLASSES.get(name, "other")
    small = " (small serve)" if ingredient.name.endswith(SMALL_SUFFIX) else ""
    return Component(
        slug=slugify(ingredient.name),
        name=f"{display_name(ingredient.name)}{small}",
        component_class=component_class,
    )


def _sum(ingredients: list[Ingredient]) -> Nutrients:
    totals: dict[str, float] = {}
    for ingredient in ingredients:
        values = ingredient.values()
        assert values is not None
        for key, value in values.items():
            totals[key] = round(totals.get(key, 0) + value, 2)
    return Nutrients(**totals)


def _grams(ingredients: list[Ingredient]) -> float | None:
    weights = [ingredient.grams() for ingredient in ingredients]
    if any(weight is None for weight in weights):
        return None
    return round(sum(w for w in weights if w is not None))


def _summed_fact(menu: Menu, ingredients: list[Ingredient], locator: str) -> NutritionFact:
    grams = _grams(ingredients)
    return NutritionFact(
        basis="per_serving",
        nutrients=_sum(ingredients),
        serving_quantity=grams,
        serving_unit="g" if grams is not None else None,
        source_locator=locator,
        source_values={"ingredients": ", ".join(i.name for i in ingredients)},
        verification_status="official_derived",
        derivation=menu.derivation(ingredients, SUMMED),
    )


def _delta(
    values: dict[str, float], locator: str, derivation: dict[str, str] | None
) -> NutritionFact:
    return NutritionFact(
        basis="delta",
        nutrients=Nutrients(**values),
        source_locator=locator,
        source_values={key: f"{value:g}" for key, value in values.items()},
        verification_status="official" if derivation is None else "official_derived",
        derivation=derivation,
    )


def _values(ingredient: Ingredient) -> dict[str, float]:
    values = ingredient.values()
    assert values is not None, f"{ingredient.name} has no usable values"
    return values


def _added(menu: Menu, ingredient: Ingredient) -> NutritionFact:
    """Adding an ingredient adds its published values."""
    corrected = ingredient.name in menu.corrections
    return _delta(
        _values(ingredient),
        f"Nutritional Calculator: {ingredient.name}",
        menu.derivation([ingredient], "published values") if corrected else None,
    )


def _left_off(ingredient: Ingredient) -> NutritionFact:
    values = {key: -value for key, value in _values(ingredient).items()}
    return _delta(
        values,
        f"Nutritional Calculator: {ingredient.name}, taken away",
        {"method": "published values, subtracted"},
    )


def _swapped(chosen: Ingredient, default: Ingredient) -> NutritionFact:
    default_values = _values(default)
    values = {key: round(v - default_values[key], 2) for key, v in _values(chosen).items()}
    return _delta(
        values,
        f"Nutritional Calculator: {chosen.name} minus {default.name}",
        {"method": "difference between two published ingredients"},
    )


def _single_facts(ingredient: Ingredient) -> tuple[NutritionFact, ...]:
    grams = ingredient.grams()
    facts = [
        NutritionFact(
            basis="per_serving",
            nutrients=Nutrients(**(ingredient.values() or {})),
            serving_quantity=round(grams) if grams is not None else None,
            serving_unit="g" if grams is not None else None,
            source_locator=f"Nutritional Calculator: {ingredient.name}",
            source_values={k: v or "" for k, v in ingredient.per_serving.items()},
        )
    ]
    hundred = ingredient.values(per_100g=True)
    if hundred is not None:
        facts.append(
            NutritionFact(
                basis="per_100g",
                nutrients=Nutrients(**hundred),
                source_locator=f"Nutritional Calculator: {ingredient.name}, per 100 g",
                source_values={k: v or "" for k, v in ingredient.per_100g.items()},
            )
        )
    return tuple(facts)


# A published kcal this far from its own kJ (÷ 4.184) is a typo, not rounding.
KCAL_TYPO_GAP = 0.5


def _is_small(ingredient: Ingredient) -> bool:
    return ingredient.name.endswith(SMALL_SUFFIX)


class Menu:
    """The calculator's usable ingredients, with helpers for a size."""

    def __init__(self, snapshot: CalculatorSnapshot) -> None:
        self.issues: list[Issue] = []
        # Ingredient name -> how its published values were corrected, if they were.
        self.corrections: dict[str, str] = {}
        self.usable: dict[str, Ingredient] = {}
        for ingredient in snapshot.ingredients:
            if ingredient.values() is not None:
                self.usable[ingredient.name] = self._checked(ingredient)
        self.components: dict[str, Component] = {}

    def _checked(self, ingredient: Ingredient) -> Ingredient:
        """Replaces a kcal that contradicts the ingredient's own kJ, and says so."""
        values = ingredient.values()
        assert values is not None
        from_kj = values["energy_kj"] / 4.184
        if not from_kj or abs(values["energy_kcal"] - from_kj) / from_kj <= KCAL_TYPO_GAP:
            return ingredient
        note = (
            f"{ingredient.name}: the calculator gives {values['energy_kcal']:g} Cal for "
            f"{values['energy_kj']:g} kJ; Calories taken as kJ ÷ 4.184 ({from_kj:.1f})"
        )
        self.corrections[ingredient.name] = note
        self.issues.append(Issue("source_kcal_replaced", "warning", note))
        per_serving = {**ingredient.per_serving, "calories": f"{from_kj:.1f}"}
        return ingredient.model_copy(update={"per_serving": per_serving})

    def derivation(self, ingredients: list[Ingredient], method: str) -> dict[str, str]:
        notes = [self.corrections[i.name] for i in ingredients if i.name in self.corrections]
        return {"method": method, **({"corrections": "; ".join(notes)} if notes else {})}

    def use(self, ingredient: Ingredient) -> str:
        component = _component(ingredient)
        self.components.setdefault(component.slug, component)
        return component.slug

    def sized(self, name: str, size: str) -> Ingredient | None:
        """The ingredient at this size: the small serve for small items when there is one."""
        matches = [i for i in self.usable.values() if display_name(i.name) == display_name(name)]
        small = [i for i in matches if _is_small(i)]
        regular = [i for i in matches if not _is_small(i)]
        preferred = (small or regular) if size == "small" else (regular or small)
        return preferred[0] if preferred else None

    def in_category(self, category: str, size: str) -> list[Ingredient]:
        names = dict.fromkeys(
            display_name(i.name) for i in self.usable.values() if i.category == category
        )
        found = (self.sized(name, size) for name in names)
        return [ingredient for ingredient in found if ingredient is not None]


def build_variant(menu: Menu, product_name: str, standard: list[Ingredient], size: str) -> Variant:
    fillings = menu.in_category("fillings", size)
    salsas = [i for i in menu.in_category("ingredients", size) if base_name(i.name) != "Guacamole"]
    default_salsa = next((s for s in salsas if s in standard), None)
    extras = [
        i
        for i in menu.in_category("extras", size)
        if base_name(i.name) not in BASES and i not in standard
    ]
    guacamole = menu.sized("Guacamole", size)
    if guacamole is not None:
        extras.insert(0, guacamole)

    groups = [
        OptionGroup(
            slug="filling",
            name="Filling",
            min_select=1,
            max_select=1,
            options=tuple(
                Option(
                    slug=slugify(display_name(f.name)),
                    label=display_name(f.name),
                    action="select",
                    is_default=base_name(f.name) == DEFAULT_FILLING,
                    component_slug=menu.use(f),
                )
                for f in fillings
            ),
        )
    ]
    if default_salsa is not None:
        groups.append(
            OptionGroup(
                slug="salsa",
                name="Salsa",
                min_select=1,
                max_select=1,
                options=tuple(
                    Option(
                        slug=slugify(display_name(s.name)),
                        label=display_name(s.name),
                        action="select",
                        is_default=s is default_salsa,
                        component_slug=menu.use(s),
                        delta=None if s is default_salsa else _swapped(s, default_salsa),
                    )
                    for s in salsas
                ),
            )
        )
    groups.append(
        OptionGroup(
            slug="extras",
            name="Add",
            min_select=0,
            max_select=None,
            options=tuple(
                Option(
                    slug=f"add-{slugify(display_name(e.name))}",
                    label=display_name(e.name),
                    action="add",
                    component_slug=menu.use(e),
                    delta=_added(menu, e),
                )
                for e in extras
            ),
        )
    )
    # Mad Mex's app also sells a second serve of the filling and of standard ingredients.
    groups.append(
        OptionGroup(
            slug="extra-protein",
            name="Double your protein",
            min_select=0,
            max_select=None,
            options=tuple(
                Option(
                    slug=f"extra-{slugify(display_name(f.name))}",
                    label=f"Extra {display_name(f.name).lower()}",
                    action="add",
                    component_slug=menu.use(f),
                    delta=_added(menu, f),
                )
                for f in fillings
            ),
        )
    )
    doubled = [i for i in standard if base_name(i.name) not in BASES and i is not default_salsa]
    if doubled:
        groups.append(
            OptionGroup(
                slug="extra-serve",
                name="Extra serve",
                min_select=0,
                max_select=None,
                options=tuple(
                    Option(
                        slug=f"extra-{slugify(display_name(i.name))}",
                        label=f"Extra {display_name(i.name).lower()}",
                        action="add",
                        component_slug=menu.use(i),
                        delta=_added(menu, i),
                    )
                    for i in doubled
                ),
            )
        )
    removable = [i for i in standard if base_name(i.name) not in BASES and i is not default_salsa]
    groups.append(
        OptionGroup(
            slug="leave-off",
            name="Leave off",
            min_select=0,
            max_select=None,
            options=tuple(
                Option(
                    slug=f"no-{slugify(display_name(i.name))}",
                    label=f"No {display_name(i.name).lower()}",
                    action="remove",
                    component_slug=menu.use(i),
                    delta=_left_off(i),
                )
                for i in removable
            ),
        )
    )
    for ingredient in standard:
        menu.use(ingredient)

    salsa_slugs = (slugify(display_name(default_salsa.name)),) if default_salsa else ()
    configurations = tuple(
        Configuration(
            label=f"With {display_name(f.name).lower()}",
            option_slugs=(slugify(display_name(f.name)), *salsa_slugs),
            is_standard=base_name(f.name) == DEFAULT_FILLING,
            facts=(
                _summed_fact(
                    menu, [*standard, f], f"Nutritional Calculator: {product_name} + {f.name}"
                ),
            ),
        )
        for f in fillings
    )
    return Variant(
        slug=size,
        size_label=SIZE_LABELS[size],
        is_default=size == "regular",
        groups=tuple(groups),
        configurations=configurations,
    )


class MadMexCalculatorAdapter:
    source: SourceDefinition = MAD_MEX_CALCULATOR

    def _snapshot(self, path: Path) -> CalculatorSnapshot | None:
        try:
            snapshot = CalculatorSnapshot.model_validate_json(path.read_text(encoding="utf-8"))
        except (ValidationError, UnicodeDecodeError, json.JSONDecodeError):
            return None
        return snapshot if snapshot.chain == "mad-mex" else None

    def effective_date(self, pdf_path: Path) -> date | None:
        snapshot = self._snapshot(pdf_path)
        return snapshot.captured_at.date() if snapshot else None

    def read(self, pdf_path: Path, url: str | None) -> MenuReadResult:
        snapshot = self._snapshot(pdf_path)
        if snapshot is None:
            raise NotThisSourceError(f"{pdf_path.name} isn't a Mad Mex calculator snapshot.")
        menu = Menu(snapshot)
        issues: list[Issue] = list(menu.issues)
        variants: dict[str, list[Variant]] = {}
        placements: dict[str, Placement] = {}

        for product in snapshot.products:
            placement = PRODUCTS.get(product.name.upper())
            if placement is None:
                issues.append(Issue("unknown_product", "warning", f"New product: {product.name}"))
                continue
            standard = [menu.usable.get(name) for name in product.ingredients]
            if any(i is None for i in standard):
                missing = [
                    n for n, i in zip(product.ingredients, standard, strict=True) if i is None
                ]
                issues.append(
                    Issue(
                        "ingredient_unreadable",
                        "warning",
                        f"{product.name}: no usable values for {', '.join(missing)}; left out.",
                    )
                )
                continue
            variant = build_variant(
                menu, product.name, [i for i in standard if i is not None], placement.size
            )
            variants.setdefault(placement.item_slug, []).append(variant)
            placements[placement.item_slug] = placement

        for name, placement in SIDES.items():
            ingredient = menu.usable.get(name)
            if ingredient is None:
                continue
            toppings = [menu.usable[t] for t in CHURRO_TOPPINGS if t in menu.usable]
            groups = (
                (
                    OptionGroup(
                        slug="toppings",
                        name="Add",
                        min_select=0,
                        max_select=None,
                        options=tuple(
                            Option(
                                slug=f"add-{slugify(t.name)}",
                                label=t.name,
                                action="add",
                                component_slug=menu.use(t),
                                delta=_added(menu, t),
                            )
                            for t in toppings
                        ),
                    ),
                )
                if placement.item_slug == "churros"
                else ()
            )
            menu.use(ingredient)
            variants.setdefault(placement.item_slug, []).append(
                Variant(
                    slug=placement.size,
                    size_label=SIZE_LABELS[placement.size],
                    is_default=placement.size == "regular",
                    groups=groups,
                    configurations=(
                        Configuration(
                            label="As standard",
                            option_slugs=(),
                            is_standard=True,
                            facts=_single_facts(ingredient),
                        ),
                    ),
                )
            )
            placements[placement.item_slug] = placement

        items = []
        for slug, item_variants in variants.items():
            placement = placements[slug]
            regular = next(
                (
                    p
                    for p in snapshot.products
                    if (found := PRODUCTS.get(p.name.upper()))
                    and found.item_slug == slug
                    and found.size == "regular"
                ),
                None,
            )
            items.append(
                MenuItem(
                    slug=slug,
                    name=placement.item_name,
                    category_slug=placement.category,
                    category_name=CATEGORY_NAMES[placement.category],
                    description=", ".join(display_name(n) for n in regular.ingredients)
                    if regular
                    else None,
                    variants=tuple(item_variants),
                )
            )

        document = MenuDocument(
            vendor_slug="mad-mex",
            vendor_name="Mad Mex",
            document=DocumentInfo(
                url=url or snapshot.source_url,
                title=f"Mad Mex Nutritional Calculator, {snapshot.captured_at.date().isoformat()}",
                effective_date=snapshot.captured_at.date(),
                sha256=sha256_of(pdf_path),
                page_count=None,
            ),
            components=tuple(menu.components.values()),
            items=tuple(items),
        )
        return MenuReadResult(document=document, issues=issues)
