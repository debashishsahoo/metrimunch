"""The shape of a menu snapshot captured from GYG's ordering site.

`capture/gyg-ordering.js` writes it from what the ordering page has loaded for
one store. Only the fields the price mapping needs are read; prices are in
dollars, as the site gives them.
"""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class _Model(BaseModel):
    model_config = ConfigDict(frozen=True, extra="ignore")


class Product(_Model):
    id: int
    name: str
    price: float | None
    # What can be changed on this product, by modifier id: taken out, doubled, or added.
    remove_modifier: list[int] = Field(default_factory=list, alias="removeModifier")
    extra_modifier: list[int] = Field(default_factory=list, alias="extraModifier")
    add_filling: list[int] = Field(default_factory=list, alias="addFilling")
    add_modifier: list[int] = Field(default_factory=list, alias="addModifier")


class Modifier(_Model):
    id: int
    name: str
    price: float | None
    # Energy of the portion used in this category's items, as the menu shows it.
    kj: float | None = Field(default=None, alias="kJ")


class Category(_Model):
    name: str
    products: list[Product]
    modifiers: list[Modifier]
    # "Filling:Grilled Chicken;Spice Level:Mild;" -> product id
    tag_mapper: dict[str, int] = Field(default_factory=dict, alias="tagMapper")

    def modifier(self, modifier_id: int) -> Modifier | None:
        return next((m for m in self.modifiers if m.id == modifier_id), None)

    def product_tags(self) -> dict[int, dict[str, str]]:
        """Each product's choices, e.g. {161: {"Filling": "Grilled Chicken", "Spice Level": "Mild"}}."""
        tags: dict[int, dict[str, str]] = {}
        for key, product_id in self.tag_mapper.items():
            pairs = (part.split(":", 1) for part in key.split(";") if ":" in part)
            tags[product_id] = {name.strip(): value.strip() for name, value in pairs}
        return tags


class Section(_Model):
    title: str
    products: list[Product] = Field(default_factory=list)
    categories: list[Category] = Field(default_factory=list)


class MenuSnapshot(_Model):
    chain: str
    store: str
    store_id: int = Field(alias="storeId")
    suburb: str | None = None
    state: str | None = None
    postcode: str | None = None
    menu: str
    captured_at: datetime = Field(alias="capturedAt")
    source_url: str = Field(alias="sourceUrl")
    sections: list[Section]

    def category(self, name: str) -> Category | None:
        for section in self.sections:
            for category in section.categories:
                if category.name.strip().lower() == name.strip().lower():
                    return category
        return None

    def standalone(self, name: str) -> Product | None:
        """A product listed on its own, outside any category (sides, drinks)."""
        for section in self.sections:
            for product in section.products:
                if product.name.strip().lower() == name.strip().lower():
                    return product
        return None
