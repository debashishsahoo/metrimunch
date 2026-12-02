"""The changes Zambrero's ordering app offers on a burrito, bowl or nachos.

Zambrero's guide gives whole items without sauce, every sauce and guacamole
(per serve, by item size), but nothing for the other ingredients. So:

- the sauce is a choice (none, as the guide's figures are, or one of seven),
  using Zambrero's published serve: official;
- guacamole uses Zambrero's published serve: official (taking it away is
  exact arithmetic on that figure);
- leaving out or doubling rice, beans, cheese, sour cream, lettuce, salsa or
  jalapeños uses Mad Mex's published serve of the same ingredient, because
  Zambrero publishes none: estimated, and labelled as such.

The standard ingredients come from Zambrero's own item descriptions on its
ordering menu.
"""

from __future__ import annotations

from metrimunch_ingest.adapters.zambrero.sauces import SauceTable
from metrimunch_ingest.models import (
    Component,
    ComponentClass,
    Nutrients,
    NutritionFact,
    Option,
    OptionGroup,
)
from metrimunch_ingest.slugs import slugify

# Mad Mex's Nutritional Calculator, per serve (regular, small), 1 Dec 2026: the nearest published portions.
MAD_MEX: dict[str, tuple[str, Nutrients, Nutrients]] = {
    "rice": (
        "brown rice",
        Nutrients(
            energy_kj=885.3,
            energy_kcal=211.9,
            protein_g=3.64,
            fat_total_g=3.51,
            fat_saturated_g=0.78,
            carbohydrate_g=40.04,
            sugars_g=0.52,
            sodium_mg=344.5,
        ),
        Nutrients(
            energy_kj=612.9,
            energy_kcal=146.7,
            protein_g=2.52,
            fat_total_g=2.43,
            fat_saturated_g=0.54,
            carbohydrate_g=27.72,
            sugars_g=0.36,
            sodium_mg=238.5,
        ),
    ),
    "beans": (
        "black beans",
        Nutrients(
            energy_kj=355.46,
            energy_kcal=85.5,
            protein_g=4.96,
            fat_total_g=0,
            fat_saturated_g=0,
            carbohydrate_g=15.57,
            sugars_g=3.6,
            sodium_mg=240.3,
        ),
        Nutrients(
            energy_kj=197.48,
            energy_kcal=47.5,
            protein_g=1.76,
            fat_total_g=0,
            fat_saturated_g=0,
            carbohydrate_g=8.65,
            sugars_g=2,
            sodium_mg=133.5,
        ),
    ),
    "cheese": (
        "shredded cheese",
        Nutrients(
            energy_kj=330,
            energy_kcal=79,
            protein_g=4.76,
            fat_total_g=6.66,
            fat_saturated_g=4,
            carbohydrate_g=0.1,
            sugars_g=0.08,
            sodium_mg=142.4,
        ),
        Nutrients(
            energy_kj=247.5,
            energy_kcal=59.25,
            protein_g=3.57,
            fat_total_g=5,
            fat_saturated_g=3,
            carbohydrate_g=0.08,
            sugars_g=0.06,
            sodium_mg=106.8,
        ),
    ),
    "sour cream": (
        "sour cream",
        Nutrients(
            energy_kj=196.5,
            energy_kcal=47.01,
            protein_g=0.75,
            fat_total_g=3.15,
            fat_saturated_g=3,
            carbohydrate_g=0.99,
            sugars_g=0.99,
            sodium_mg=10.2,
        ),
        Nutrients(
            energy_kj=98.25,
            energy_kcal=23.5,
            protein_g=0.38,
            fat_total_g=1.58,
            fat_saturated_g=1.5,
            carbohydrate_g=0.5,
            sugars_g=0.5,
            sodium_mg=5.1,
        ),
    ),
    "lettuce": (
        "lettuce",
        Nutrients(
            energy_kj=9.75,
            energy_kcal=2.25,
            protein_g=0.23,
            fat_total_g=0.03,
            fat_saturated_g=0,
            carbohydrate_g=0.1,
            sugars_g=0.1,
            sodium_mg=5.75,
        ),
        Nutrients(
            energy_kj=5.85,
            energy_kcal=1.35,
            protein_g=0.14,
            fat_total_g=0.02,
            fat_saturated_g=0,
            carbohydrate_g=0.06,
            sugars_g=0.06,
            sodium_mg=3.45,
        ),
    ),
    "salsa": (
        "pico de gallo",
        Nutrients(
            energy_kj=105,
            energy_kcal=25.1,
            protein_g=1.2,
            fat_total_g=0.2,
            fat_saturated_g=0.1,
            carbohydrate_g=3.9,
            sugars_g=2.5,
            sodium_mg=345,
        ),
        Nutrients(
            energy_kj=26.25,
            energy_kcal=6.28,
            protein_g=0.3,
            fat_total_g=0.05,
            fat_saturated_g=0.03,
            carbohydrate_g=0.98,
            sugars_g=0.63,
            sodium_mg=86.25,
        ),
    ),
    "jalapenos": (
        "sliced jalapeños",
        Nutrients(
            energy_kj=10.5,
            energy_kcal=2.5,
            protein_g=0.13,
            fat_total_g=0.03,
            fat_saturated_g=0,
            carbohydrate_g=0.4,
            sugars_g=0.13,
            sodium_mg=208.25,
        ),
        Nutrients(
            energy_kj=10.5,
            energy_kcal=2.5,
            protein_g=0.13,
            fat_total_g=0.03,
            fat_saturated_g=0,
            carbohydrate_g=0.4,
            sugars_g=0.13,
            sodium_mg=208.25,
        ),
    ),
}

LABELS = {
    "rice": "Rice",
    "beans": "Beans",
    "cheese": "Cheese",
    "sour cream": "Sour cream",
    "lettuce": "Lettuce",
    "salsa": "Salsa",
    "jalapenos": "Jalapeños",
    "guacamole": "Guacamole",
}
CLASSES: dict[str, ComponentClass] = {
    "rice": "base",
    "beans": "legume",
    "cheese": "cheese",
    "sour cream": "sauce",
    "lettuce": "vegetable",
    "salsa": "vegetable",
    "jalapenos": "vegetable",
    "guacamole": "topping",
}

# Standard ingredients by item, from the ordering menu's descriptions ("Protein, rice, beans...").
CLASSIC = ("rice", "beans", "cheese", "lettuce", "sour cream", "salsa", "jalapenos")
SIGNATURE = ("rice", "beans", "cheese", "sour cream", "guacamole", "lettuce", "salsa", "jalapenos")
STANDARD: dict[str, tuple[str, ...]] = {
    "classic-burrito": CLASSIC,
    "classic-bowl": CLASSIC,
    "toasted-burrito": ("rice", "beans", "cheese", "sour cream", "salsa", "jalapenos"),
    "signature-burrito": SIGNATURE,
    "signature-bowl": SIGNATURE,
    "cali-burrito": ("beans", "cheese", "guacamole", "sour cream", "salsa", "jalapenos"),
    "nachos": ("cheese", "sour cream", "guacamole", "salsa", "jalapenos"),
}
EXTRAS = ("cheese", "sour cream")
# Add-ons Zambrero's app sells that its guide gives no figures for: offered with their price only.
PRICE_ONLY = (
    "Extra protein",
    "Kale slaw",
    "Fire roasted capsicum & onion",
    "Signature salsa",
    "Pickled red onion",
)
TACOS = {"soft-taco", "dos-capas", "fat-taco"}


def _offered(label: str, item_slug: str, size_label: str) -> bool:
    """Whether the app offers a price-only add-on on this item: Big sizes have no extra
    protein, Signature items already include kale slaw, and the quesadilla has no capsicum."""
    if label == "Extra protein":
        return size_label != "Big"
    if label == "Kale slaw":
        return not item_slug.startswith("signature-")
    if label == "Fire roasted capsicum & onion":
        return item_slug != "quesadilla"
    return True


def _negated(nutrients: Nutrients) -> Nutrients:
    return Nutrients(**{k: None if v is None else -v for k, v in nutrients.model_dump().items()})


class ZambreroChanges:
    def __init__(self, sauces: SauceTable) -> None:
        self.sauces = sauces
        self.components: dict[str, Component] = {}

    def _component(self, key: str) -> str:
        slug = slugify(LABELS.get(key, key))
        self.components.setdefault(
            slug,
            Component(
                slug=slug, name=LABELS.get(key, key), component_class=CLASSES.get(key, "sauce")
            ),
        )
        return slug

    def _estimate(self, key: str, small: bool, sign: int) -> NutritionFact:
        name, regular, small_serve = MAD_MEX[key]
        nutrients = small_serve if small else regular
        return NutritionFact(
            basis="delta",
            nutrients=nutrients if sign > 0 else _negated(nutrients),
            source_locator=f"Mad Mex Nutritional Calculator: {name}, {'small' if small else 'regular'} serve",
            verification_status="estimated",
            derivation={
                "method": f"Zambrero publishes no figure for its {LABELS[key].lower()}; Mad Mex's "
                f"published {'small' if small else 'regular'} serve of {name} used instead"
            },
        )

    def _guacamole(self, taco: bool, sign: int) -> NutritionFact | None:
        serve = self.sauces.guacamole.get("taco" if taco else "other")
        if serve is None:
            return None
        return NutritionFact(
            basis="delta",
            nutrients=serve.nutrients if sign > 0 else _negated(serve.nutrients),
            source_locator=serve.locator,
            verification_status="official" if sign > 0 else "official_derived",
            derivation=None if sign > 0 else {"method": "published serve, taken away"},
        )

    def groups(self, item_slug: str, size_label: str, excludes_sauce: bool) -> list[OptionGroup]:
        taco = item_slug in TACOS
        small = size_label == "Small" or taco
        groups: list[OptionGroup] = []

        if excludes_sauce and self.sauces.sauces:
            options = [Option(slug="no-sauce", label="No sauce", action="select", is_default=True)]
            for name, serves in self.sauces.sauces.items():
                serve = serves["small" if small else "regular"]
                options.append(
                    Option(
                        slug=slugify(name),
                        label=name,
                        action="select",
                        component_slug=self._component(name),
                        delta=NutritionFact(
                            basis="delta", nutrients=serve.nutrients, source_locator=serve.locator
                        ),
                    )
                )
            groups.append(
                OptionGroup(
                    slug="sauce", name="Sauce", min_select=1, max_select=1, options=tuple(options)
                )
            )

        standard = STANDARD.get(item_slug, ())
        leave_out = [
            Option(
                slug=f"no-{slugify(LABELS[key])}",
                label=f"No {LABELS[key].lower()}",
                action="remove",
                component_slug=self._component(key),
                delta=self._guacamole(taco, -1)
                if key == "guacamole"
                else self._estimate(key, small, -1),
            )
            for key in standard
        ]
        if leave_out:
            groups.append(
                OptionGroup(
                    slug="leave-out",
                    name="Leave out",
                    min_select=0,
                    max_select=None,
                    options=tuple(leave_out),
                )
            )

        add = []
        if not item_slug.startswith("kids-"):
            guacamole = self._guacamole(taco, 1)
            add.append(
                Option(
                    slug="add-guacamole",
                    label="Extra guacamole" if "guacamole" in standard else "Guacamole",
                    action="add",
                    component_slug=self._component("guacamole"),
                    delta=guacamole,
                )
            )
            add += [
                Option(
                    slug=f"extra-{slugify(LABELS[key])}",
                    label=f"Extra {LABELS[key].lower()}",
                    action="add",
                    component_slug=self._component(key),
                    delta=self._estimate(key, small, 1),
                )
                for key in EXTRAS
                if key in standard
            ]
            add += [
                Option(
                    slug=f"add-{slugify(label)}",
                    label=label,
                    action="add",
                    component_slug=self._component(label),
                )
                for label in PRICE_ONLY
                if _offered(label, item_slug, size_label)
            ]
        if add:
            groups.append(
                OptionGroup(
                    slug="add", name="Add", min_select=0, max_select=None, options=tuple(add)
                )
            )
        return groups
