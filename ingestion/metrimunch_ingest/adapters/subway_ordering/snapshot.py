"""The shape of a menu snapshot captured from Subway's ordering site.

`capture/subway-ordering.js` writes it: each product with its sizes and, per
add-on group, each add-on's price for each size. Sizes are identified by the
site's build id ("1" = 6-inch sub, "54" = regular wrap, ...).
"""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class _Model(BaseModel):
    model_config = ConfigDict(frozen=True, extra="ignore")


class Size(_Model):
    build: str
    label: str
    price: float


class AddOn(_Model):
    name: str
    # Build id -> price in dollars, for the sizes this entry applies to.
    prices: dict[str, float]


class Product(_Model):
    name: str
    path: str
    sizes: list[Size]
    groups: dict[str, list[AddOn]]

    @property
    def kind(self) -> str:
        """The ordering site's product type, from its path: "sub", "wrap", "salad", "rice-bowl"."""
        parts = self.path.strip("/").split("/")
        return parts[-2] if len(parts) >= 2 else ""

    def size(self, label: str) -> Size | None:
        return next((s for s in self.sizes if s.label == label), None)

    def add_on_price(self, group: str, name: str, build: str) -> float | None:
        """The add-on's price for this size, or None if it isn't offered at that size."""
        for add_on in self.groups.get(group, []):
            if add_on.name == name and build in add_on.prices:
                return add_on.prices[build]
        return None

    def add_ons(self, group: str, build: str) -> dict[str, float]:
        return {
            add_on.name: add_on.prices[build]
            for add_on in self.groups.get(group, [])
            if build in add_on.prices
        }


class MenuSnapshot(_Model):
    chain: str
    store: str
    suburb: str | None = None
    state: str | None = None
    postcode: str | None = None
    captured_at: datetime = Field(alias="capturedAt")
    source_url: str = Field(alias="sourceUrl")
    products: list[Product]
