"""End-to-end runs against the local database with a fake adapter."""

from __future__ import annotations

import hashlib
from collections.abc import Iterator
from dataclasses import dataclass, field, replace
from datetime import date
from pathlib import Path

import psycopg
import pytest
from conftest import remove_source

from metrimunch_ingest.adapters.base import MenuReadResult
from metrimunch_ingest.load.runs import RunAlreadyActiveError
from metrimunch_ingest.models import (
    Component,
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
from metrimunch_ingest.pipeline import OlderThanCurrentError, run_menu_source
from metrimunch_ingest.sources import SourceDefinition, Vendor
from metrimunch_ingest.withdraw import withdraw_source

pytestmark = pytest.mark.database

Conn = psycopg.Connection[dict[str, object]]


def bowl(protein: float = 43.8, *, slug: str = "bowl", energy_kcal: float = 659) -> MenuItem:
    fact = NutritionFact(
        basis="per_serving",
        nutrients=Nutrients(energy_kj=2760, energy_kcal=energy_kcal, protein_g=protein),
        serving_quantity=455,
        serving_unit="g",
        source_locator="p1 · BOWL",
    )
    spicy = NutritionFact(
        basis="delta",
        nutrients=Nutrients(energy_kj=70, energy_kcal=17),
        source_locator="p1 · spicy",
    )
    return MenuItem(
        slug=slug,
        name=slug.title(),
        category_slug="bowls",
        category_name="Bowls",
        variants=(
            Variant(
                slug="regular",
                size_label="Regular",
                is_default=True,
                groups=(
                    OptionGroup(slug="filling", name="Filling", min_select=1, max_select=1, options=(
                        Option(slug="chicken", label="Chicken", action="select", is_default=True,
                               component_slug="chicken"),)),
                    OptionGroup(slug="heat", name="Heat", min_select=1, max_select=1, options=(
                        Option(slug="mild", label="Mild", action="select", is_default=True),
                        Option(slug="spicy", label="Spicy", action="select", delta=spicy))),
                ),
                configurations=(
                    Configuration(label="Bowl, chicken", option_slugs=("chicken", "mild"), is_standard=True,
                                  facts=(fact,)),
                ),
            ),
        ),
    )  # fmt: skip


@dataclass
class FakeAdapter:
    source: SourceDefinition
    items: list[MenuItem] = field(default_factory=lambda: [bowl()])
    version: str = "v1"
    effective: date = date(2026, 10, 29)

    def effective_date(self, pdf_path: Path) -> date | None:
        return self.effective

    def read(self, pdf_path: Path, url: str | None) -> MenuReadResult:
        assert self.source.vendor is not None
        sha = hashlib.sha256(self.version.encode()).hexdigest()
        return MenuReadResult(
            document=MenuDocument(
                vendor_slug=self.source.vendor.slug,
                vendor_name=self.source.vendor.name,
                document=DocumentInfo(
                    url=None,
                    title=f"Test guide {self.version}",
                    effective_date=self.effective,
                    sha256=sha,
                    page_count=1,
                ),
                components=(Component(slug="chicken", name="Chicken", component_class="protein"),),
                items=tuple(self.items),
            ),
            issues=[],
        )


@pytest.fixture
def adapter(db: Conn, unique_slug: str) -> Iterator[FakeAdapter]:
    source = SourceDefinition(
        slug=unique_slug, name="Test source", source_type="official_pdf", homepage_url="",
        access_method="manual", access_allowed=True, terms_url=None, terms_reviewed_on=None,
        access_notes="test", vendor=Vendor(unique_slug, "Test Vendor", "restaurant_chain", ""),
    )  # fmt: skip
    yield FakeAdapter(source)
    remove_source(db, unique_slug, unique_slug)


def run(database_url: str, adapter: FakeAdapter, **kwargs: object):  # type: ignore[no-untyped-def]
    return run_menu_source(database_url, adapter, Path("guide.pdf"), None, **kwargs)  # type: ignore[arg-type]


def current_protein(db: Conn, vendor_slug: str, item_slug: str = "bowl") -> list[float]:
    rows = db.execute(
        """select np.protein_g from public.nutrition_profiles np
           join public.menu_configurations c on c.id = np.menu_configuration_id
           join public.menu_item_variants v on v.id = c.variant_id
           join public.menu_items i on i.id = v.menu_item_id
           join public.vendors ve on ve.id = i.vendor_id
           where ve.slug = %s and i.slug = %s and np.valid_to is null""",
        (vendor_slug, item_slug),
    ).fetchall()
    return [float(row["protein_g"]) for row in rows]  # type: ignore[arg-type]


def test_a_run_promotes_items_with_provenance(
    database_url: str, db: Conn, adapter: FakeAdapter
) -> None:
    summary = run(database_url, adapter)
    assert summary.status == "succeeded" and summary.items_promoted == 1
    assert summary.counts.new == 2  # the build and the spicy delta
    assert current_protein(db, adapter.source.slug) == [43.8]

    entry = db.execute(
        "select protein_g, nutrition_status from public.catalog_entries where vendor_slug = %s",
        (adapter.source.slug,),
    ).fetchone()
    assert (
        entry is not None
        and float(entry["protein_g"]) == 43.8
        and entry["nutrition_status"] == "official"
    )  # type: ignore[arg-type]

    document = db.execute(
        "select d.is_current, d.effective_date from public.source_documents d "
        "join public.sources s on s.id = d.source_id where s.slug = %s",
        (adapter.source.slug,),
    ).fetchone()
    assert document == {"is_current": True, "effective_date": date(2026, 10, 29)}


def test_the_same_file_is_skipped_and_forcing_it_changes_nothing(
    database_url: str, db: Conn, adapter: FakeAdapter
) -> None:
    run(database_url, adapter)
    assert run(database_url, adapter).status == "skipped_unchanged"
    forced = run(database_url, adapter, force=True)
    assert (forced.counts.new, forced.counts.changed, forced.counts.unchanged) == (0, 0, 2)
    assert current_protein(db, adapter.source.slug) == [43.8]


def test_a_changed_value_keeps_the_old_one_as_history(
    database_url: str, db: Conn, adapter: FakeAdapter
) -> None:
    run(database_url, adapter)
    newer = replace(adapter, items=[bowl(45.0)], version="v2", effective=date(2026, 12, 1))
    summary = run(database_url, newer)
    assert summary.counts.changed == 1 and summary.counts.unchanged == 1

    history = db.execute(
        """select np.protein_g, np.valid_to is null as current, d.title
           from public.nutrition_profiles np join public.source_documents d on d.id = np.source_document_id
           join public.sources s on s.id = d.source_id
           where s.slug = %s and np.menu_configuration_id is not null order by np.valid_from""",
        (adapter.source.slug,),
    ).fetchall()
    assert [(float(r["protein_g"]), r["current"], r["title"]) for r in history] == [  # type: ignore[arg-type]
        (43.8, False, "Test guide v1"),
        (45.0, True, "Test guide v2"),
    ]


def test_items_missing_from_a_new_guide_are_discontinued_not_deleted(
    database_url: str, db: Conn, adapter: FakeAdapter
) -> None:
    run(database_url, replace(adapter, items=[bowl(), bowl(slug="salad")]))
    summary = run(
        database_url, replace(adapter, items=[bowl()], version="v2", effective=date(2026, 12, 1))
    )
    assert summary.items_discontinued == 1
    statuses = db.execute(
        "select i.slug, i.status from public.menu_items i join public.vendors v on v.id = i.vendor_id "
        "where v.slug = %s order by i.slug",
        (adapter.source.slug,),
    ).fetchall()
    assert [(r["slug"], r["status"]) for r in statuses] == [
        ("bowl", "active"),
        ("salad", "discontinued"),
    ]


def test_options_a_new_guide_drops_are_discontinued_not_deleted(
    database_url: str, db: Conn, adapter: FakeAdapter
) -> None:
    run(database_url, adapter)
    without_spicy = bowl()
    variant = without_spicy.variants[0]
    heat = variant.groups[1].model_copy(update={"options": variant.groups[1].options[:1]})
    without_spicy = without_spicy.model_copy(
        update={"variants": (variant.model_copy(update={"groups": (variant.groups[0], heat)}),)}
    )
    run(
        database_url,
        replace(adapter, items=[without_spicy], version="v2", effective=date(2026, 12, 1)),
    )
    statuses = db.execute(
        """select o.slug, o.status from public.modifier_options o
           join public.modifier_groups g on g.id = o.group_id
           join public.menu_item_variants mv on mv.id = g.variant_id
           join public.menu_items i on i.id = mv.menu_item_id
           join public.vendors v on v.id = i.vendor_id
           where v.slug = %s and g.slug = 'heat' order by o.slug""",
        (adapter.source.slug,),
    ).fetchall()
    # Kept, with its history, but no longer offered.
    assert [(r["slug"], r["status"]) for r in statuses] == [
        ("mild", "active"),
        ("spicy", "discontinued"),
    ]


def test_withdrawing_a_source_hides_its_items_and_pauses_its_schedule(
    database_url: str, db: Conn, adapter: FakeAdapter
) -> None:
    run(database_url, adapter)
    result = withdraw_source(
        database_url, adapter.source.slug, "Asked to remove it", date(2026, 12, 1)
    )
    assert result.menu_items == 1
    row = db.execute(
        """select i.status, ss.enabled, ss.notes from public.menu_items i
           join public.vendors v on v.id = i.vendor_id
           join public.sources s on s.vendor_id = v.id
           join public.sync_schedules ss on ss.source_id = s.id
           where s.slug = %s""",
        (adapter.source.slug,),
    ).fetchone()
    assert row is not None
    assert (row["status"], row["enabled"]) == ("discontinued", False)
    assert "Asked to remove it" in str(row["notes"])
    # Nothing is deleted: the figures are still there for audit.
    assert current_protein(db, adapter.source.slug) == [43.8]


def test_a_bad_build_is_withheld_and_logged_for_review(
    database_url: str, db: Conn, adapter: FakeAdapter
) -> None:
    summary = run(
        database_url, replace(adapter, items=[bowl(energy_kcal=200)])
    )  # 2760 kJ is not 200 kcal
    assert summary.items_promoted == 0 and summary.items_rejected == 1
    assert current_protein(db, adapter.source.slug) == []
    issue = db.execute(
        "select q.issue_code, q.severity, q.status from public.data_quality_issues q where q.run_id = %s",
        (summary.run_id,),
    ).fetchone()
    assert issue == {"issue_code": "energy_units_disagree", "severity": "error", "status": "open"}


def test_a_failure_during_promotion_leaves_the_catalog_untouched(
    database_url: str, db: Conn, adapter: FakeAdapter
) -> None:
    run(database_url, adapter)
    # An option pointing at a component the document never defined fails mid-promotion.
    broken = bowl(50.0)
    bad_option = (
        broken.variants[0].groups[0].options[0].model_copy(update={"component_slug": "ghost"})
    )
    broken_group = broken.variants[0].groups[0].model_copy(update={"options": (bad_option,)})
    broken = broken.model_copy(
        update={
            "variants": (
                broken.variants[0].model_copy(
                    update={"groups": (broken_group, broken.variants[0].groups[1])}
                ),
            )
        }
    )
    with pytest.raises(KeyError):
        run(
            database_url,
            replace(adapter, items=[broken], version="v2", effective=date(2026, 12, 1)),
        )

    assert current_protein(db, adapter.source.slug) == [43.8]
    last = db.execute(
        "select r.status, r.error_summary from public.ingestion_runs r join public.sources s on s.id = r.source_id "
        "where s.slug = %s order by r.started_at desc limit 1",
        (adapter.source.slug,),
    ).fetchone()
    assert last is not None and last["status"] == "failed" and "ghost" in str(last["error_summary"])


def test_an_older_guide_cannot_replace_a_newer_one(
    database_url: str, db: Conn, adapter: FakeAdapter
) -> None:
    run(database_url, adapter)
    older = replace(adapter, items=[bowl(40.0)], version="v0", effective=date(2026, 1, 28))
    with pytest.raises(OlderThanCurrentError):
        run(database_url, older)
    assert current_protein(db, adapter.source.slug) == [43.8]


def test_two_runs_of_one_source_cannot_overlap(
    database_url: str, db: Conn, adapter: FakeAdapter
) -> None:
    run(database_url, adapter)  # registers the source
    source = db.execute(
        "select id from public.sources where slug = %s", (adapter.source.slug,)
    ).fetchone()
    assert source is not None
    db.execute(
        "insert into public.ingestion_runs (source_id, trigger) values (%s, 'manual')",
        (source["id"],),
    )
    with pytest.raises(RunAlreadyActiveError):
        run(database_url, adapter, force=True)


def test_a_crashed_run_does_not_lock_its_source_forever(
    database_url: str, db: Conn, adapter: FakeAdapter
) -> None:
    run(database_url, adapter)
    source = db.execute(
        "select id from public.sources where slug = %s", (adapter.source.slug,)
    ).fetchone()
    assert source is not None
    db.execute(
        "insert into public.ingestion_runs (source_id, trigger, started_at) values (%s, 'manual', now() - interval '3 hours')",
        (source["id"],),
    )
    assert run(database_url, adapter, force=True).status == "succeeded"
    abandoned = db.execute(
        "select error_summary from public.ingestion_runs where source_id = %s and status = 'failed'",
        (source["id"],),
    ).fetchone()
    assert abandoned is not None and "Abandoned" in str(abandoned["error_summary"])
