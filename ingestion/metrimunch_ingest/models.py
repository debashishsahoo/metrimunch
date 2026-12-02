"""The shapes every adapter produces.

Adapters turn a source document into these records; validation, staging and
promotion only ever see these, never a source's own layout. Field names match
the database columns so promotion is a straight mapping.
"""

from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Slug = str
Basis = Literal["per_serving", "per_100g", "per_100ml", "delta"]
ServingUnit = Literal["g", "ml", "each"]
VerificationStatus = Literal[
    "official",
    "official_derived",
    "third_party",
    "manually_collected",
    "manually_verified",
    "estimated",
    "unverified",
]
# How a run was started: the daily schedule, someone at the command line, or an admin's request.
Trigger = Literal["schedule", "manual", "admin_request"]
ComponentClass = Literal[
    "base",
    "protein",
    "vegetable",
    "legume",
    "sauce",
    "cheese",
    "topping",
    "bread",
    "side",
    "other",
]


class Record(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")


class Nutrients(Record):
    """Core nutrients. None means the source did not publish the value."""

    energy_kj: float | None = None
    energy_kcal: float | None = None
    protein_g: float | None = None
    carbohydrate_g: float | None = None
    sugars_g: float | None = None
    fat_total_g: float | None = None
    fat_saturated_g: float | None = None
    fibre_g: float | None = None
    sodium_mg: float | None = None


class NutritionFact(Record):
    """One set of nutrient values on one basis, with where it was read."""

    basis: Basis
    nutrients: Nutrients
    serving_quantity: float | None = None
    serving_unit: ServingUnit | None = None
    source_locator: str
    # Exactly as printed, before any parsing, for audit.
    source_values: dict[str, str] = Field(default_factory=dict)
    verification_status: VerificationStatus = "official"
    derivation: dict[str, str] | None = None
    # True when kcal wasn't published and was calculated from kJ (÷ 4.184).
    energy_kcal_is_derived: bool = False


class Component(Record):
    slug: Slug
    name: str
    component_class: ComponentClass


class Option(Record):
    slug: Slug
    label: str
    action: Literal["select", "add", "remove", "swap"]
    is_default: bool = False
    max_quantity: int = 1
    component_slug: Slug | None = None
    replaces_component_slug: Slug | None = None
    delta: NutritionFact | None = None


class OptionGroup(Record):
    slug: Slug
    name: str
    min_select: int
    max_select: int | None
    options: tuple[Option, ...]


class Configuration(Record):
    """A build the source publishes nutrition for, e.g. "Bowl, mild, grilled chicken"."""

    label: str
    option_slugs: tuple[Slug, ...]
    is_standard: bool
    facts: tuple[NutritionFact, ...]


class Variant(Record):
    slug: Slug
    size_label: str
    is_default: bool
    groups: tuple[OptionGroup, ...] = ()
    configurations: tuple[Configuration, ...] = ()


class MenuItem(Record):
    slug: Slug
    name: str
    category_slug: Slug
    category_name: str
    description: str | None = None
    variants: tuple[Variant, ...]


class DocumentInfo(Record):
    """The source document a run read."""

    url: str | None
    title: str
    effective_date: date | None
    sha256: str
    page_count: int | None


class MenuDocument(Record):
    """Everything an official restaurant nutrition guide yields."""

    vendor_slug: Slug
    vendor_name: str
    document: DocumentInfo
    components: tuple[Component, ...]
    items: tuple[MenuItem, ...]


class PriceRow(Record):
    """One manually collected price, as entered in a price CSV."""

    vendor_slug: Slug
    location_external_id: str
    subject_kind: Literal["menu_item_variant", "modifier_option", "product_variant"]
    # menu_item_variant: "<item>/<size>"; modifier_option: "<item>/<size>/<group>/<option>";
    # product_variant: "<variant slug>"
    subject_path: str
    channel: Literal["in_store", "online_pickup", "online_delivery", "website_listing"]
    price_cents: int
    is_promotion: bool = False
    promotion_label: str | None = None
    observed_on: date
    source_url: str | None = None
    note: str | None = None
